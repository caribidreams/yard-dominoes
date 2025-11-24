
import { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useNavigate, useLocation, useParams } from 'react-router-dom';
import { initializeGame, playDomino, isValidMove, getPlacement, drawTile, startNextRound, passTurn, sortHand, getBestMove } from './game/logic';
import type { GameState } from './game/types';

import { SettingsModal } from './components/SettingsModal';
import { Login } from './components/Login';
import { ProfileSetup } from './components/ProfileSetup';
import { Home } from './components/Home';
import { GameLayout } from './components/GameLayout';
import { AuthProvider, useAuth } from './context/AuthContext';
import { getUserProfile, getCachedUserProfile, getUserSettings, type GameSettings } from './services/userService';
import { soundManager } from './utils/sound';
import './index.css';
import './components/TileStyles.css';
import './modal.css';
import { Lobby } from './components/Lobby';
import { OnlineGame } from './components/OnlineGame';
import { Leaderboard } from './components/Leaderboard';

function Game() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [pendingMove, setPendingMove] = useState<{ index: number } | null>(null);

  // Get mode from location state, default to 1v1 if missing (or redirect)
  const gameMode = location.state?.mode as '1v1' | '2v2' || '1v1';

  const [settings, setSettings] = useState<GameSettings>({
    timeLimit: null as number | null,
    aiDifficulty: 'Medium',
    autoSort: false,
    targetScore: 120,
    soundEnabled: true
  });
  const [settingsLoaded, setSettingsLoaded] = useState(false);

  // Load settings from cloud when user is available
  useEffect(() => {
    const loadSettings = async () => {
      if (user && !settingsLoaded) {
        try {
          const savedSettings = await getUserSettings(user.uid);
          if (savedSettings) {
            // Ensure soundEnabled exists (for backward compatibility)
            const settingsWithSound = {
              ...savedSettings,
              soundEnabled: savedSettings.soundEnabled ?? true
            };
            setSettings(settingsWithSound);
          }
          setSettingsLoaded(true);
        } catch (error) {
          console.error("Error loading settings:", error);
          setSettingsLoaded(true);
        }
      } else if (!user) {
        // If no user, just mark as loaded with defaults
        setSettingsLoaded(true);
      }
    };
    loadSettings();
  }, [user, settingsLoaded]);

  useEffect(() => {
    // Initialize game on mount, but wait for settings to load first
    if (settingsLoaded) {
      startGame(gameMode);
    }
  }, [settingsLoaded]);

  // Update sound manager when settings change
  useEffect(() => {
    soundManager.setEnabled(settings.soundEnabled);
  }, [settings.soundEnabled]);

  const handleDraw = () => {
    if (!gameState) return;
    if (gameState.currentPlayerIndex !== 0) return;

    soundManager.playClick();
    let newState = drawTile(gameState, 0);

    if (settings.autoSort) {
      newState.players[0].hand = sortHand(newState.players[0].hand);
    }

    setGameState(newState);
  };

  const startGame = (mode: '1v1' | '2v2') => {
    soundManager.playClick();
    const players = mode === '1v1'
      ? ['You', 'Bot']
      : ['You', 'Rival 1', 'Partner', 'Rival 2'];

    let newGame = initializeGame(mode, players, settings.targetScore);

    if (settings.autoSort) {
      newGame.players[0].hand = sortHand(newGame.players[0].hand);
    }

    setGameState(newGame);
    soundManager.playShuffle();
  };

  const handlePlayTile = (index: number) => {
    if (!gameState) return;
    if (gameState.currentPlayerIndex !== 0) return;

    const player = gameState.players[0];
    const domino = player.hand[index];

    if (!isValidMove(domino, gameState.openEnds)) {
      soundManager.playError();
      return;
    }

    const placement = getPlacement(domino, gameState.openEnds);

    if (gameState.board.length === 0) {
      executeMove(index, 'left');
      return;
    }

    if (placement === 'both') {
      soundManager.playClick();
      setPendingMove({ index });
      return;
    }

    let side: 'left' | 'right' = 'left';
    if (placement === 'right') side = 'right';

    executeMove(index, side);
  };

  const handlePass = () => {
    if (!gameState) return;
    if (gameState.currentPlayerIndex !== 0) return;

    soundManager.playClick();
    const newState = passTurn(gameState);
    setGameState(newState);

    if (!newState.isRoundOver && !newState.isGameOver) {
      triggerBotTurn();
    }
  };

  const handleNextRound = () => {
    if (!gameState) return;
    soundManager.playShuffle();
    const newState = startNextRound(gameState);

    if (settings.autoSort) {
      newState.players[0].hand = sortHand(newState.players[0].hand);
    }

    // Clear pass indicator when starting new round
    const clearedState = { ...newState, lastPassedPlayer: undefined };
    setGameState(clearedState);

    if (clearedState.currentPlayerIndex !== 0) {
      triggerBotTurn();
    }
  };

  const executeMove = (index: number, side: 'left' | 'right') => {
    if (!gameState) return;
    setPendingMove(null);
    soundManager.playPlace();

    const newState = playDomino(gameState, 0, index, side);
    setGameState(newState);

    if (newState.isRoundOver || newState.isGameOver) {
      soundManager.playWin();
    }

    if (!newState.isGameOver && !newState.isRoundOver && newState.currentPlayerIndex !== 0) {
      triggerBotTurn();
    }
  };

  const triggerBotTurn = () => {
    // 2 second delay for 2v2, 1 second for 1v1
    const delay = gameMode === '2v2' ? 2000 : 1000;

    setTimeout(() => {
      setGameState(prevState => {
        if (!prevState) return null;
        if (prevState.isRoundOver || prevState.isGameOver) return prevState;

        let state = { ...prevState };
        const botIndex = state.currentPlayerIndex;

        if (botIndex === 0) return state;

        let moveIndex = -1;
        let side: 'left' | 'right' = 'left';
        let canPlay = false;

        while (!canPlay) {
          const botHand = state.players[botIndex].hand;
          const bestMove = getBestMove(state, botHand, settings.aiDifficulty);

          if (bestMove) {
            moveIndex = bestMove.index;
            side = bestMove.side;
            canPlay = true;
          }

          if (!canPlay) {
            if (state.deck.length > 0) {
              state = drawTile(state, botIndex);
            } else {
              break;
            }
          }
        }

        if (canPlay && moveIndex !== -1) {
          soundManager.playPlace();
          const newState = playDomino(state, botIndex, moveIndex, side);
          return newState;
        } else {
          console.log(`Player ${botIndex} passes`);
          // Mark that this bot passed for UI indicator
          const passState = passTurn(state);
          return { ...passState, lastPassedPlayer: botIndex };
        }
      });
    }, delay);
  };

  useEffect(() => {
    if (gameState && !gameState.isGameOver && !gameState.isRoundOver && gameState.currentPlayerIndex !== 0) {
      triggerBotTurn();
    }
  }, [gameState?.currentPlayerIndex, gameState?.isRoundOver, gameState?.isGameOver]);

  // Clear pass indicator after 2 seconds
  useEffect(() => {
    if (gameState?.lastPassedPlayer !== undefined) {
      const timer = setTimeout(() => {
        setGameState(prev => prev ? { ...prev, lastPassedPlayer: undefined } : null);
      }, 2000);
      return () => clearTimeout(timer);
    }
  }, [gameState?.lastPassedPlayer]);

  useEffect(() => {
    if (!gameState || !settings.timeLimit || gameState.isGameOver || gameState.isRoundOver) {
      setTimeLeft(null);
      return;
    }

    setTimeLeft(settings.timeLimit);

    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          clearInterval(timer);
          handleTimeout();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [gameState?.currentPlayerIndex, gameState?.isRoundOver, gameState?.isGameOver, settings.timeLimit]);

  const handleTimeout = () => {
    if (!gameState) return;

    if (gameState.currentPlayerIndex === 0) {
      const player = gameState.players[0];
      const validMoveIndex = player.hand.findIndex(d => isValidMove(d, gameState.openEnds));

      if (validMoveIndex !== -1) {
        const domino = player.hand[validMoveIndex];
        const placement = getPlacement(domino, gameState.openEnds);
        let side: 'left' | 'right' = 'left';
        if (placement === 'right') side = 'right';
        if (placement === 'both') side = 'left';

        executeMove(validMoveIndex, side);
      } else {
        if (gameMode === '2v2') {
          handlePass();
        } else {
          let currentState = { ...gameState };
          let drawn = false;
          let foundMove = false;

          while (currentState.deck.length > 0) {
            currentState = drawTile(currentState, 0);
            if (settings.autoSort) {
              currentState.players[0].hand = sortHand(currentState.players[0].hand);
            }
            drawn = true;
            const p = currentState.players[0];
            const validMoveIndex = p.hand.findIndex(d => isValidMove(d, currentState.openEnds));

            if (validMoveIndex !== -1) {
              const newTile = p.hand[validMoveIndex];
              soundManager.playClick();
              const placement = getPlacement(newTile, currentState.openEnds);
              let side: 'left' | 'right' = 'left';
              if (placement === 'right') side = 'right';
              if (placement === 'both') side = 'left';

              soundManager.playPlace();
              const finalState = playDomino(currentState, 0, validMoveIndex, side);
              setGameState(finalState);

              if (finalState.isRoundOver || finalState.isGameOver) {
                soundManager.playWin();
              }

              if (!finalState.isGameOver && !finalState.isRoundOver && finalState.currentPlayerIndex !== 0) {
                triggerBotTurn();
              }
              foundMove = true;
              break;
            }
          }

          if (!foundMove) {
            if (drawn) soundManager.playClick();
            soundManager.playClick();
            const finalState = passTurn(currentState);
            setGameState(finalState);

            if (!finalState.isRoundOver && !finalState.isGameOver) {
              triggerBotTurn();
            }
          }
        }
      }
    }
  };

  if (!gameState) return <div>Loading Game...</div>;

  return (
    <GameLayout
      gameState={gameState}
      user={user}
      onPlayTile={handlePlayTile}
      onPass={handlePass}
      onDraw={handleDraw}
      onReset={() => startGame(gameMode)}
      onLeave={() => navigate('/')}
      pendingMove={pendingMove}
      onSelectSide={(side) => pendingMove && executeMove(pendingMove.index, side)}
      validIndices={gameState.players[0].hand.map((d, i) => isValidMove(d, gameState.openEnds) ? i : -1).filter(i => i !== -1)}
      timeLeft={timeLeft}
      onNextRound={handleNextRound}
    />
  );
}

function OnlineGameWrapper() {
  const { gameId } = useParams();
  const navigate = useNavigate();

  if (!gameId) return <Navigate to="/" />;

  return (
    <OnlineGame
      gameId={gameId}
      onLeave={() => navigate('/')}
    />
  );
}

function HomeWrapper() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settings, setSettings] = useState<GameSettings>({
    timeLimit: null as number | null,
    aiDifficulty: 'Medium',
    autoSort: false,
    targetScore: 120,
    soundEnabled: true
  });
  const [settingsLoaded, setSettingsLoaded] = useState(false);

  // Load settings from cloud when user is available
  useEffect(() => {
    const loadSettings = async () => {
      if (user && !settingsLoaded) {
        try {
          const savedSettings = await getUserSettings(user.uid);
          if (savedSettings) {
            // Ensure soundEnabled exists (for backward compatibility)
            const settingsWithSound = {
              ...savedSettings,
              soundEnabled: savedSettings.soundEnabled ?? true
            };
            setSettings(settingsWithSound);
          }
          setSettingsLoaded(true);
        } catch (error) {
          console.error("Error loading settings:", error);
          setSettingsLoaded(true);
        }
      } else if (!user) {
        // For guests, just mark as loaded with defaults
        setSettingsLoaded(true);
      }
    };
    loadSettings();
  }, [user, settingsLoaded]);

  // Update sound manager when settings change
  useEffect(() => {
    soundManager.setEnabled(settings.soundEnabled);
  }, [settings.soundEnabled]);

  const handleLogout = async () => {
    await logout();
    // After logout, user will be null and we'll show guest mode
  };

  return (
    <>
      <Home
        user={user}
        onLogout={handleLogout}
        onStartGame={(mode) => navigate('/game/local', { state: { mode } })}
        onPlayOnline={() => navigate('/lobby')}
        onOpenSettings={() => setIsSettingsOpen(true)}
      />
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={settings}
        onUpdateSettings={(newSettings) => {
          setSettings(newSettings);
          // Settings are saved to cloud in the modal's handleSave (only if user is signed in)
        }}
      />
    </>
  );
}

function LoginWrapper() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const returnTo = (location.state as any)?.returnTo || '/';

  // If already signed in, redirect to intended destination
  useEffect(() => {
    if (user) {
      navigate(returnTo);
    }
  }, [user, navigate, returnTo]);

  const handleContinueAsGuest = () => {
    navigate('/');
  };

  return <Login onContinueAsGuest={handleContinueAsGuest} />;
}

function LobbyWrapper() {
  const { user } = useAuth();
  const navigate = useNavigate();

  // Require authentication for online games - redirect to login
  useEffect(() => {
    if (!user) {
      navigate('/login', { state: { returnTo: '/lobby' } });
    }
  }, [user, navigate]);

  if (!user) {
    return null;
  }

  return (
    <Lobby
      onGameStart={(gameId) => navigate(`/game/online/${gameId}`)}
      onBack={() => navigate('/')}
    />
  );
}

function AppContent() {
  const { user, loading } = useAuth();
  const [isProfileComplete, setIsProfileComplete] = useState<boolean | null>(null);

  useEffect(() => {
    const checkProfile = async () => {
      if (user) {
        try {
          const timeoutPromise = new Promise((_, reject) =>
            setTimeout(() => reject(new Error("Profile check timed out")), 10000)
          );

          const profile = await Promise.race([
            getUserProfile(user.uid),
            timeoutPromise
          ]) as any;

          if (profile && profile.username) {
            setIsProfileComplete(true);
          } else {
            setIsProfileComplete(false);
          }
        } catch (err) {
          if (user.displayName) {
            setIsProfileComplete(true);
          } else {
            setIsProfileComplete(false);
          }
        }
      }
    };

    if (!loading && user) {
      const cached = getCachedUserProfile(user.uid);
      if (cached) {
        setIsProfileComplete(true);
        return;
      }
      checkProfile();
    }
  }, [user, loading]);

  if (loading) {
    return (
      <div className="game-container" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div className="glass-panel" style={{ padding: '2rem' }}>
          <div style={{ color: 'white', fontSize: '1.2rem' }}>Loading...</div>
        </div>
      </div>
    );
  }

  // Don't show login page here - it's handled by the LoginWrapper route
  // Allow guest mode to access home page

  // If user is signed in, check profile
  if (user) {
    if (isProfileComplete === null) {
      return (
        <div className="game-container" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div className="glass-panel" style={{ padding: '2rem' }}>
            <div style={{ color: 'white', fontSize: '1.2rem' }}>Checking Profile...</div>
          </div>
        </div>
      );
    }

    if (isProfileComplete === false) {
      return <ProfileSetup onComplete={() => setIsProfileComplete(true)} />;
    }
  }

  return (
    <Routes>
      <Route path="/" element={<HomeWrapper />} />
      <Route path="/login" element={<LoginWrapper />} />
      <Route path="/lobby" element={<LobbyWrapper />} />
      <Route path="/leaderboard" element={<Leaderboard />} />
      <Route path="/game/local" element={<Game />} />
      <Route path="/game/online/:gameId" element={<OnlineGameWrapper />} />
      <Route path="*" element={<Navigate to="/" />} />
    </Routes>
  );
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
