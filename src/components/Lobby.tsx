import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { createOnlineGame, joinOnlineGame, subscribeToActiveGames, deleteGame, type OnlineGame } from '../services/gameService';
import { Users, Globe, Sparkles, Zap, ChevronRight, ArrowLeft, Dice6, Copy, Link2, Play, CheckCircle, Trash2, Clock, Target } from 'lucide-react';
import { CreateGameModal, type GameSettings } from './CreateGameModal';
import '../modal.css';

interface LobbyProps {
    onGameStart: (gameId: string, isHost: boolean) => void;
    onBack: () => void;
}

export const Lobby: React.FC<LobbyProps> = ({ onGameStart, onBack }) => {
    const { user } = useAuth();
    const [joinCode, setJoinCode] = useState('');
    const [isCreating, setIsCreating] = useState(false);
    const [isJoining, setIsJoining] = useState(false);
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [createdGameId, setCreatedGameId] = useState<string | null>(null);
    const [copySuccess, setCopySuccess] = useState<string | null>(null);
    const [activeGames, setActiveGames] = useState<OnlineGame[]>([]);

    // Subscribe to active games with real-time updates
    useEffect(() => {
        console.log('=== SETTING UP ACTIVE GAMES SUBSCRIPTION ===');
        const unsubscribe = subscribeToActiveGames((games) => {
            console.log('=== ACTIVE GAMES CALLBACK RECEIVED ===');
            console.log('Total games received:', games.length);
            console.log('All games:', games.map(g => ({ id: g.id, status: g.status, hostName: g.hostName })));

            const waitingCount = games.filter(g => g.status === 'waiting').length;
            const playingCount = games.filter(g => g.status === 'playing').length;

            console.log('Waiting games count:', waitingCount);
            console.log('Playing games count:', playingCount);

            if (games.length > 0 && waitingCount === 0) {
                console.warn('WARNING: Received games but none have status "waiting"!');
                console.warn('Game statuses:', games.map(g => g.status));
            }

            // Update state to trigger re-render
            setActiveGames([...games]); // Create new array to ensure React detects the change
        });

        // Cleanup subscription on unmount
        return () => {
            console.log('Cleaning up active games subscription');
            unsubscribe();
        };
    }, []);

    const handleCopyCode = async () => {
        if (!createdGameId) return;
        try {
            await navigator.clipboard.writeText(createdGameId);
            setCopySuccess('Code copied!');
            setTimeout(() => setCopySuccess(null), 2000);
        } catch (err) {
            console.error('Failed to copy:', err);
        }
    };

    const handleCopyLink = async () => {
        if (!createdGameId) return;
        const inviteLink = `${window.location.origin}${window.location.pathname}?join=${createdGameId}`;
        try {
            await navigator.clipboard.writeText(inviteLink);
            setCopySuccess('Link copied!');
            setTimeout(() => setCopySuccess(null), 2000);
        } catch (err) {
            console.error('Failed to copy:', err);
        }
    };

    const handleCreateGameClick = () => {
        if (!user) return;
        setIsCreateModalOpen(true);
    };

    const handleConfirmCreateGame = async (settings: GameSettings) => {
        if (!user) {
            console.error("User is null in Lobby");
            return;
        }
        setIsCreating(true);
        setError(null);
        try {
            const gameId = await createOnlineGame(user.uid, user.displayName || 'Host', settings);
            console.log('Game created with ID:', gameId);
            setCreatedGameId(gameId);
            setIsCreateModalOpen(false);
            // The subscription should automatically pick up the new game
        } catch (err) {
            console.error("Error creating game:", err);
            setError("Failed to create game");
        } finally {
            setIsCreating(false);
        }
    };

    const handleJoinCreatedGame = () => {
        if (createdGameId) {
            onGameStart(createdGameId, true);
        }
    };

    const handleJoinGame = async () => {
        if (!user || !joinCode) return;
        setIsJoining(true);
        setError(null);
        try {
            const gameId = joinCode.toUpperCase();
            // Check if user is the host of this game
            const game = activeGames.find(g => g.id === gameId);
            const isHost = game && game.hostId === user.uid;

            await joinOnlineGame(gameId, user.uid, user.displayName || (isHost ? 'Host' : 'Guest'));
            onGameStart(gameId, isHost || false);
        } catch (err: any) {
            console.error(err);
            setError(err.message || "Failed to join game");
            setIsJoining(false);
        }
    };

    const handleJoinActiveGame = async (gameId: string) => {
        if (!user) return;

        // Check if user is the host of this game
        const game = activeGames.find(g => g.id === gameId);
        const isHost = game && game.hostId === user.uid;

        if (isHost) {
            // Host re-entering their own game
            setIsJoining(true);
            setError(null);
            try {
                await joinOnlineGame(gameId, user.uid, user.displayName || 'Host');
                onGameStart(gameId, true); // true = isHost
            } catch (err: any) {
                console.error(err);
                setError(err.message || "Failed to re-enter game");
                setIsJoining(false);
            }
        } else {
            // Guest joining
            setIsJoining(true);
            setError(null);
            try {
                await joinOnlineGame(gameId, user.uid, user.displayName || 'Guest');
                onGameStart(gameId, false); // false = isHost
            } catch (err: any) {
                console.error(err);
                setError(err.message || "Failed to join game");
                setIsJoining(false);
            }
        }
    };

    const handleDeleteGame = async (gameId: string, e: React.MouseEvent) => {
        e.stopPropagation(); // Prevent triggering the join action
        if (!user) return;

        if (!confirm('Are you sure you want to delete this game?')) {
            return;
        }

        try {
            await deleteGame(gameId, user.uid);
            // The subscription will automatically update the list
        } catch (err: any) {
            console.error(err);
            setError(err.message || "Failed to delete game");
        }
    };

    // Categorize games - include all waiting games (including user's own games)
    const activeGamesList = activeGames.filter(g => {
        const isWaiting = g.status === 'waiting';
        if (!isWaiting && g.status) {
            console.log('Game filtered out - status:', g.status, 'gameId:', g.id);
        }
        return isWaiting;
    });
    const inProgressGames = activeGames.filter(g => g.status === 'playing');

    // Debug: Log filtered games
    console.log('=== FILTERED GAMES ===');
    console.log('Total activeGames:', activeGames.length);
    console.log('activeGamesList (waiting):', activeGamesList.length);
    console.log('inProgressGames (playing):', inProgressGames.length);
    console.log('Active games details:', activeGamesList.map(g => ({ id: g.id, hostName: g.hostName, status: g.status, statusType: typeof g.status })));

    const getPlayerCount = (game: OnlineGame) => {
        return game.guestId ? 2 : 1;
    };

    const getGameIcon = (game: OnlineGame) => {
        if (game.status === 'waiting') {
            return <Users size={20} color="white" strokeWidth={2.5} />;
        } else if (game.status === 'playing') {
            return <Zap size={20} color="white" strokeWidth={2.5} />;
        }
        return <Users size={20} color="white" strokeWidth={2.5} />;
    };

    return (
        <div className="lobby-container">
            <div className="floating-bg" style={{ top: '10%', left: '10%', animation: 'float 6s ease-in-out infinite' }} />
            <div className="floating-bg" style={{ bottom: '10%', right: '10%', animation: 'float 8s ease-in-out infinite 2s' }} />

            <div className="lobby-panel">
                {/* Header */}
                <div className="lobby-header">
                    <button
                        className="lobby-back-button-top"
                        onClick={() => {
                            if (createdGameId) {
                                setCreatedGameId(null);
                            } else {
                                onBack();
                            }
                        }}
                    >
                        <ArrowLeft size={18} color="white" strokeWidth={2.5} />
                    </button>
                    <div className="lobby-title-section">
                        <div className="lobby-icon">
                            <Dice6 size={48} color="white" strokeWidth={2.5} />
                        </div>
                        <div>
                            <h1 className="lobby-title">Online Lobby</h1>
                            <p className="lobby-subtitle">Connect with players worldwide</p>
                        </div>
                    </div>
                </div>

                {!createdGameId ? (
                    <div className="lobby-content">
                        {/* Host a Game Section */}
                        <div className="lobby-card">
                            <div className="card-icon-wrapper">
                                <Users size={32} color="white" strokeWidth={2.5} />
                            </div>
                            <div className="lobby-card-content">
                                <h3 className="lobby-card-title">Host a Game</h3>
                                <p className="lobby-card-desc">Create a new game room</p>
                            </div>
                            <button
                                className="lobby-primary-btn"
                                onClick={handleCreateGameClick}
                                disabled={isCreating}
                            >
                                <Sparkles size={18} color="#1a1a1a" strokeWidth={2.5} />
                                <span>Create New Game</span>
                            </button>
                        </div>

                        {/* Separator */}
                        <div className="lobby-separator">
                            <div className="lobby-separator-line" />
                            <span>OR</span>
                            <div className="lobby-separator-line" />
                        </div>

                        {/* Join a Game Section */}
                        <div className="lobby-card">
                            <div className="card-icon-wrapper">
                                <Globe size={32} color="white" strokeWidth={2.5} />
                            </div>
                            <div className="lobby-card-content">
                                <h3 className="lobby-card-title">Join a Game</h3>
                                <p className="lobby-card-desc">Enter game code to join</p>
                            </div>
                            <input
                                type="text"
                                className="lobby-code-input"
                                value={joinCode}
                                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                                placeholder="GAME CODE"
                                maxLength={6}
                                inputMode="text"
                                autoCapitalize="characters"
                                autoCorrect="off"
                                autoComplete="off"
                                spellCheck="false"
                            />
                            <p className="lobby-helper-text">Enter the 6-character game code</p>
                            <button
                                className={`lobby-secondary-btn ${joinCode ? 'lobby-join-btn-active' : ''}`}
                                onClick={handleJoinGame}
                                disabled={!joinCode || isJoining}
                            >
                                <Zap size={18} color="white" strokeWidth={2.5} />
                                <span>{isJoining ? 'Joining...' : 'Join Game'}</span>
                            </button>
                        </div>

                        {/* Active Games Section */}
                        {activeGamesList.length > 0 ? (
                            <div className="lobby-card">
                                <div className="lobby-section-header">
                                    <h3 className="lobby-card-title">Active Games</h3>
                                    <span className="lobby-online-count">{activeGamesList.length} online</span>
                                </div>
                                <div className="lobby-games-list">
                                    {activeGamesList.map((game) => {
                                        const isMyGame = user && game.hostId === user.uid;
                                        return (
                                            <div
                                                key={game.id}
                                                className="lobby-game-item"
                                                onClick={() => handleJoinActiveGame(game.id)}
                                            >
                                                <div className="lobby-game-icon">
                                                    {getGameIcon(game)}
                                                </div>
                                                <div className="lobby-game-info">
                                                    <div className="lobby-game-name">
                                                        {game.id}
                                                    </div>
                                                    <div className="lobby-game-meta">
                                                        <span>/ {getPlayerCount(game)} players</span>
                                                        {game.settings && (
                                                            <>
                                                                <span className="meta-separator">•</span>
                                                                <span title="Game Mode">{game.settings.gameMode || '1v1'}</span>
                                                                <span className="meta-separator">•</span>
                                                                <span title="Target Score"><Target size={12} /> {game.settings.targetScore}</span>
                                                                {game.settings.timeLimit && (
                                                                    <>
                                                                        <span className="meta-separator">•</span>
                                                                        <span title="Turn Timer"><Clock size={12} /> {game.settings.timeLimit}s</span>
                                                                    </>
                                                                )}
                                                            </>
                                                        )}
                                                    </div>
                                                </div>
                                                {isMyGame && (
                                                    <button
                                                        className="lobby-delete-btn"
                                                        onClick={(e) => handleDeleteGame(game.id, e)}
                                                        title="Delete game"
                                                    >
                                                        <Trash2 size={16} color="white" strokeWidth={2.5} />
                                                    </button>
                                                )}
                                                <ChevronRight size={20} color="white" strokeWidth={2.5} className="lobby-game-arrow" />
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        ) : (
                            <div className="lobby-card" style={{ opacity: 0.6 }}>
                                <div className="lobby-section-header">
                                    <h3 className="lobby-card-title">Active Games</h3>
                                    <span className="lobby-online-count">0 online</span>
                                </div>
                                <p className="lobby-helper-text" style={{ textAlign: 'center', marginTop: '1rem' }}>
                                    No active games. Create one to get started!
                                </p>
                            </div>
                        )}

                        {/* In Progress Games (if any) */}
                        {inProgressGames.length > 0 && (
                            <div className="lobby-card">
                                <div className="lobby-section-header">
                                    <h3 className="lobby-card-title">In Progress</h3>
                                    <span className="lobby-online-count">{inProgressGames.length} games</span>
                                </div>
                                <div className="lobby-games-list">
                                    {inProgressGames.map((game) => {
                                        const isMyGame = user && (game.hostId === user.uid || game.guestId === user.uid);
                                        const isHost = user && game.hostId === user.uid;
                                        return (
                                            <div
                                                key={game.id}
                                                className="lobby-game-item lobby-game-item-in-progress"
                                                onClick={() => isMyGame && handleJoinActiveGame(game.id)}
                                            >
                                                <div className="lobby-game-icon">
                                                    {getGameIcon(game)}
                                                </div>
                                                <div className="lobby-game-info">
                                                    <div className="lobby-game-name">
                                                        {game.id}
                                                    </div>
                                                    <div className="lobby-game-meta">Playing now</div>
                                                </div>
                                                {isHost && (
                                                    <button
                                                        className="lobby-delete-btn"
                                                        onClick={(e) => handleDeleteGame(game.id, e)}
                                                        title="Delete game"
                                                    >
                                                        <Trash2 size={16} color="white" strokeWidth={2.5} />
                                                    </button>
                                                )}
                                                {isMyGame && (
                                                    <ChevronRight size={20} color="white" strokeWidth={2.5} className="lobby-game-arrow" />
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </div>
                ) : (
                    /* Game Created - Show Code and Copy Options */
                    <div className="lobby-content">
                        <div className="lobby-card">
                            <div style={{ marginBottom: '1.5rem' }}>
                                <p className="lobby-helper-text" style={{ marginBottom: '1rem' }}>Game Created! Share this code:</p>
                                <div
                                    className="lobby-game-code-large"
                                    onClick={handleCopyCode}
                                >
                                    {createdGameId}
                                </div>
                                {copySuccess && (
                                    <div className="lobby-success-message">
                                        <CheckCircle size={16} color="var(--color-accent)" strokeWidth={2.5} />
                                        <span>{copySuccess}</span>
                                    </div>
                                )}
                            </div>

                            <div className="lobby-button-group">
                                <button
                                    className="lobby-secondary-btn"
                                    onClick={handleCopyCode}
                                >
                                    <Copy size={18} color="white" strokeWidth={2.5} />
                                    <span>Copy Code</span>
                                </button>
                                <button
                                    className="lobby-secondary-btn"
                                    onClick={handleCopyLink}
                                >
                                    <Link2 size={18} color="white" strokeWidth={2.5} />
                                    <span>Copy Link</span>
                                </button>
                            </div>

                            <button
                                className="lobby-primary-btn"
                                onClick={handleJoinCreatedGame}
                            >
                                <Play size={18} color="#1a1a1a" strokeWidth={2.5} fill="#1a1a1a" />
                                <span>Start Waiting Room</span>
                            </button>
                        </div>
                    </div>
                )}

                {error && (
                    <div className="lobby-error">
                        ⚠️ {error}
                    </div>
                )}
            </div>

            <CreateGameModal
                isOpen={isCreateModalOpen}
                onClose={() => setIsCreateModalOpen(false)}
                onCreate={handleConfirmCreateGame}
                isCreating={isCreating}
            />
        </div>
    );
};
