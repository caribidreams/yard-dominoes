import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { subscribeToGame, updateGameState, updatePresence, type OnlineGame as OnlineGameType, updateSlotConfig, startGame } from '../services/gameService';
import { Board } from './Board';
import { Hand } from './Hand';
import { Tile } from './Tile';
import { ChevronLeft, X, Clock, Users, Play, Bot, Cpu, Zap } from 'lucide-react';
import { isValidMove, getPlacement, playDomino, drawTile, passTurn, startNextRound } from '../game/logic';
import type { GameState } from '../game/types';
import { soundManager } from '../utils/sound';
import { recordGameResult } from '../game/leaderboard';
import '../modal.css';

interface OnlineGameProps {
    gameId: string;
    onLeave: () => void;
}

export const OnlineGame: React.FC<OnlineGameProps> = ({ gameId, onLeave }) => {
    const { user } = useAuth();
    const [gameData, setGameData] = useState<OnlineGameType | null>(null);
    const [pendingMove, setPendingMove] = useState<{ index: number } | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [opponentDisconnected, setOpponentDisconnected] = useState(false);
    const [optimisticState, setOptimisticState] = useState<GameState | null>(null);
    const [timeLeft, setTimeLeft] = useState<number | null>(null);
    const [isDrawing, setIsDrawing] = useState(false);
    const [isPassing, setIsPassing] = useState(false);
    const hasRecorded = React.useRef(false);

    // Subscribe to game updates
    useEffect(() => {
        const unsubscribe = subscribeToGame(gameId, (data) => {
            if (data) {
                setGameData(data);

                // Clear optimistic state when we receive a real update from Firestore
                // Only clear if the board length matches or exceeds (meaning it's a real update, not an old one)
                setOptimisticState((prevOptimistic) => {
                    if (prevOptimistic && data.gameState) {
                        // If the Firestore update has the same or more moves, clear optimistic
                        if (data.gameState.board.length >= prevOptimistic.board.length) {
                            console.log('Clearing optimistic state - Firestore update received');
                            return null;
                        }
                        // Otherwise keep optimistic (it's newer)
                        return prevOptimistic;
                    }
                    return null;
                });
            } else {
                console.warn('Game not found or deleted');
                // Game deleted or not found
                onLeave();
            }
        });
        return unsubscribe;
    }, [gameId, onLeave]);

    // Heartbeat: Update presence every 5 seconds
    useEffect(() => {
        if (!user) return;

        // Determine if user is host based on current gameData
        // We use a ref-like pattern by reading gameData inside the interval
        const isHost = user.uid === gameData?.hostId;

        // Update immediately
        updatePresence(gameId, isHost).catch(console.error);

        // Then update every 5 seconds
        const interval = setInterval(() => {
            updatePresence(gameId, isHost).catch(console.error);
        }, 5000);

        return () => clearInterval(interval);
    }, [gameId, user]);

    // Detect opponent disconnect (>15 seconds inactive)
    useEffect(() => {
        if (!gameData || !user || gameData.status !== 'playing') return;

        const isHost = user.uid === gameData.hostId;
        const opponentLastSeen = isHost ? gameData.guestLastSeen : gameData.hostLastSeen;

        if (!opponentLastSeen) return;

        const checkInterval = setInterval(() => {
            const timeSinceLastSeen = Date.now() - opponentLastSeen;
            if (timeSinceLastSeen > 15000) { // 15 seconds
                setOpponentDisconnected(true);
            } else {
                setOpponentDisconnected(false);
            }
        }, 2000); // Check every 2 seconds

        return () => clearInterval(checkInterval);
    }, [gameData, user]);

    // Timer Logic
    useEffect(() => {
        const currentGameState = optimisticState || gameData?.gameState;
        if (!currentGameState || !gameData?.settings?.timeLimit || currentGameState.isGameOver || currentGameState.isRoundOver) {
            setTimeLeft(null);
            return;
        }


        // Actually, for timer display, we only care if it's *my* turn.
        // But we need to know my index correctly.
        // In 2v2, if I am guest, I might be index 1, 2, or 3 depending on slot config?
        // Wait, joinOnlineGame assigns guest to the first open slot.
        // So guest index is dynamic. We need to find it.

        let realMyIndex = -1;
        if (user?.uid === gameData.hostId) {
            realMyIndex = 0;
        } else if (user?.uid === gameData.guestId) {
            // Find guest slot
            realMyIndex = gameData.slotConfig?.findIndex(s => s === 'guest') ?? -1;
        }

        const isMyTurn = currentGameState.currentPlayerIndex === realMyIndex;

        if (isMyTurn) {
            setTimeLeft(gameData.settings.timeLimit);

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
        } else {
            setTimeLeft(null);
        }
    }, [optimisticState, gameData?.gameState?.currentPlayerIndex, gameData?.settings?.timeLimit, user?.uid, gameData?.hostId, gameData?.guestId, gameData?.slotConfig]);

    // Bot Logic (Host Driven)
    useEffect(() => {
        const currentGameState = optimisticState || gameData?.gameState;
        if (!gameData || !currentGameState || !user || gameData.status !== 'playing') return;

        const isHost = user.uid === gameData.hostId;
        if (!isHost) return; // Only host runs bots

        const currentPlayerIndex = currentGameState.currentPlayerIndex;
        const currentSlotType = gameData.slotConfig?.[currentPlayerIndex];

        if (currentSlotType === 'bot') {
            console.log(`Bot ${currentPlayerIndex} (${gameData.slotConfig?.[currentPlayerIndex]}) turn detected, scheduling move...`);
            const timer = setTimeout(() => {
                handleBotMove(currentPlayerIndex);
            }, 1500);
            return () => clearTimeout(timer);
        }
    }, [optimisticState, gameData?.gameState?.currentPlayerIndex, gameData?.status, user?.uid, gameData?.hostId, gameData?.slotConfig]);

    // Record online game results
    useEffect(() => {
        const currentGameState = optimisticState || gameData?.gameState;
        if (currentGameState?.isGameOver && !hasRecorded.current && user && gameData) {
            hasRecorded.current = true;

            const is2v2 = currentGameState.players.length === 4;

            // Only record human players - filter out bots
            // Bots have isBot property or bot slot types
            const humanPlayers = currentGameState.players
                .map((p, index) => {
                    const slotType = gameData.slotConfig?.[index];
                    const isBot = slotType === 'bot' || p.isBot;

                    if (isBot) return null; // Skip bots

                    // Determine if this player won
                    let isWinner = false;
                    if (is2v2) {
                        const team1Score = currentGameState.players[0].score + currentGameState.players[2].score;
                        const team2Score = currentGameState.players[1].score + currentGameState.players[3].score;
                        if (index === 0 || index === 2) {
                            isWinner = team1Score >= currentGameState.targetScore;
                        } else {
                            isWinner = team2Score >= currentGameState.targetScore;
                        }
                    } else {
                        isWinner = p.id === currentGameState.winner;
                    }

                    return {
                        id: p.id || `player-${index}`,
                        name: p.name || `Player ${index + 1}`,
                        score: p.score,
                        isWinner
                    };
                })
                .filter(p => p !== null); // Remove nulls (bots)

            // Only record if there are human players
            if (humanPlayers.length > 0) {
                recordGameResult({
                    gameType: 'online',
                    mode: is2v2 ? '2v2' : '1v1',
                    players: humanPlayers,
                    targetScore: currentGameState.targetScore,
                    completedAt: null
                }).catch(error => console.error('Failed to record online game:', error));
            }
        }
    }, [optimisticState?.isGameOver, gameData?.gameState?.isGameOver, user, gameData, optimisticState]);

    const handleBotMove = (botIndex: number) => {
        const currentGameState = optimisticState || gameData?.gameState;
        if (!currentGameState) return;

        console.log(`Bot ${botIndex} is thinking...`);
        const botHand = currentGameState.players[botIndex].hand;
        const validIndices = botHand.map((d, i) => isValidMove(d, currentGameState.openEnds) ? i : -1).filter(i => i !== -1);

        if (validIndices.length > 0) {
            // Play random valid move
            const randomIndex = validIndices[Math.floor(Math.random() * validIndices.length)];
            const domino = botHand[randomIndex];
            const placement = getPlacement(domino, currentGameState.openEnds);
            let side: 'left' | 'right' = 'left';
            if (placement === 'right') side = 'right';
            if (placement === 'both') side = 'left'; // Default to left for auto-play

            // Execute move directly (as host)
            executeMoveLogic(botIndex, randomIndex, side);
        } else {
            // Pass or Draw
            if (currentGameState.deck.length > 0) {
                handleBotDraw(botIndex);
            } else {
                handleBotPass();
            }
        }
    };

    const executeMoveLogic = async (playerIndex: number, dominoIndex: number, side: 'left' | 'right') => {
        const currentGameState = optimisticState || gameData?.gameState;
        if (!currentGameState) return;

        try {
            const newState = playDomino(currentGameState, playerIndex, dominoIndex, side);
            setOptimisticState(newState); // Update UI locally

            // Update Firestore/RTDB
            await updateGameState(gameId!, newState);

            if (newState.isRoundOver || newState.isGameOver) {
                soundManager.playWin();
            } else {
                soundManager.playPlace();
            }
        } catch (e) {
            console.error("Bot move failed:", e);
        }
    };

    const handleBotDraw = async (playerIndex: number) => {
        const currentGameState = optimisticState || gameData?.gameState;
        if (!currentGameState) return;

        try {
            const newState = drawTile(currentGameState, playerIndex);
            setOptimisticState(newState);
            await updateGameState(gameId!, newState);
            soundManager.playClick();
        } catch (e) {
            console.error("Bot draw failed:", e);
        }
    };

    const handleBotPass = async () => {
        const currentGameState = optimisticState || gameData?.gameState;
        if (!currentGameState) return;

        try {
            const newState = passTurn(currentGameState);
            setOptimisticState(newState);
            await updateGameState(gameId!, newState);
            soundManager.playClick();
        } catch (e) {
            console.error("Bot pass failed:", e);
        }
    };

    const handleTimeout = () => {
        const currentGameState = optimisticState || gameData?.gameState;
        if (!currentGameState || !gameData) return;

        let myPlayerIndex = 0;
        if (user?.uid === gameData.hostId) {
            myPlayerIndex = 0;
        } else if (user?.uid === gameData.guestId) {
            const guestSlotIndex = gameData.slotConfig?.indexOf('guest');
            myPlayerIndex = (guestSlotIndex !== -1 && guestSlotIndex !== undefined) ? guestSlotIndex : 1;
        }
        const myHand = currentGameState.players[myPlayerIndex].hand;
        const validIndices = myHand.map((d, i) => isValidMove(d, currentGameState.openEnds) ? i : -1).filter(i => i !== -1);

        if (validIndices.length > 0) {
            // Play random valid move
            const randomIndex = validIndices[Math.floor(Math.random() * validIndices.length)];
            const domino = myHand[randomIndex];
            const placement = getPlacement(domino, currentGameState.openEnds);
            let side: 'left' | 'right' = 'left';
            if (placement === 'right') side = 'right';
            if (placement === 'both') side = 'left'; // Default to left for auto-play

            executeMove(randomIndex, side);
        } else {
            // Pass or Draw
            if (currentGameState.deck.length > 0) {
                handleDraw();
            } else {
                handlePass();
            }
        }
    };

    const handleStartGame = async () => {
        if (!gameData || !user || user.uid !== gameData.hostId) return;
        try {
            await startGame(gameId!, gameData);
        } catch (e) {
            console.error("Failed to start game:", e);
        }
    };


    const handleSlotAction = async (index: number, action: 'add_bot' | 'remove_bot' | 'move_guest') => {
        if (!gameData || !user || user.uid !== gameData.hostId) return;

        const newConfig = [...(gameData.slotConfig || ['host', 'open', 'open', 'open'])];

        if (action === 'add_bot') {
            newConfig[index] = 'bot';
        } else if (action === 'remove_bot') {
            newConfig[index] = 'open';
        } else if (action === 'move_guest') {
            // Find current guest slot
            const currentGuestIndex = newConfig.findIndex(s => s === 'guest');
            if (currentGuestIndex !== -1) {
                newConfig[currentGuestIndex] = 'open';
                newConfig[index] = 'guest';
            }
        }

        try {
            await updateSlotConfig(gameId!, newConfig);
        } catch (e) {
            console.error("Failed to update slot config:", e);
        }
    };

    const renderSlot = (index: number) => {
        if (!gameData || !user) return null;

        const slots = gameData.slotConfig || ['host', 'open', 'open', 'open'];
        const slot = slots[index];
        const isHost = user.uid === gameData.hostId;

        let slotName = 'Open Slot';
        let slotStatus = 'Waiting...';
        let slotIcon = <Users size={32} />;

        if (index === 0) {
            slotName = gameData.hostName;
            slotStatus = 'Host';
            slotIcon = <Users size={32} className="text-yellow-400" />;
        } else if (slot === 'guest') {
            slotName = gameData.guestName || 'Guest';
            slotStatus = 'Ready';
            slotIcon = <Users size={32} className="text-green-400" />;
        } else if (slot === 'bot') {
            slotName = `Bot ${index}`;
            slotStatus = 'AI Player';
            slotIcon = <Users size={32} className="text-blue-400" />;
        }

        return (
            <div key={index} className={`player-slot ${slot}`}>
                <div className="slot-icon">{slotIcon}</div>
                <div className="slot-info">
                    <div className="slot-name">{slotName}</div>
                    <div className="slot-status">{slotStatus}</div>
                </div>
                {isHost && index !== 0 && (
                    <div className="slot-actions">
                        {slot === 'open' && (
                            <button onClick={() => handleSlotAction(index, 'add_bot')} className="btn-sm">
                                Add Bot
                            </button>
                        )}
                        {slot === 'bot' && (
                            <button onClick={() => handleSlotAction(index, 'remove_bot')} className="btn-sm btn-danger">
                                Remove
                            </button>
                        )}
                        {slot === 'open' && gameData.guestId && !slots.includes('guest') && (
                            <button onClick={() => handleSlotAction(index, 'move_guest')} className="btn-sm">
                                Move Guest Here
                            </button>
                        )}
                        {slot === 'open' && gameData.guestId && slots.includes('guest') && (
                            <button onClick={() => handleSlotAction(index, 'move_guest')} className="btn-sm">
                                Swap Guest
                            </button>
                        )}
                    </div>
                )}
            </div>
        );
    };

    if (!gameData || !user) return <div className="loading">Loading Game...</div>;

    // Waiting Room UI
    // Waiting Room UI
    if (gameData.status === 'waiting') {
        const isHost = user.uid === gameData.hostId;
        const slots = gameData.slotConfig || ['host', 'open', 'open', 'open'];
        const gameMode = gameData.settings?.gameMode || '1v1';

        return (
            <div className="game-container waiting-room">
                <div className="waiting-header">
                    <h2>Waiting for Players</h2>
                    <div className="game-code-display">
                        <span>Game Code:</span>
                        <span className="code">{gameData.id}</span>
                    </div>
                </div>

                <div className="slots-container">
                    {gameMode === '2v2' ? (
                        <>
                            <div className="team-group">
                                <h3 className="team-title">Team 1</h3>
                                <div className="team-slots">
                                    {renderSlot(0)}
                                    {renderSlot(2)}
                                </div>
                            </div>
                            <div className="team-group">
                                <h3 className="team-title">Team 2</h3>
                                <div className="team-slots">
                                    {renderSlot(1)}
                                    {renderSlot(3)}
                                </div>
                            </div>
                        </>
                    ) : (
                        // 1v1 Layout
                        <>
                            {renderSlot(0)}
                            {renderSlot(1)}
                        </>
                    )}
                </div>

                {isHost && (
                    <div className="waiting-footer">
                        <button
                            className="btn-primary start-game-btn"
                            onClick={handleStartGame}
                            disabled={slots.some((s, i) => (gameMode === '1v1' ? i < 2 : true) && s === 'open')}
                        >
                            <Play size={20} /> Start Game
                        </button>
                    </div>
                )}

                {!isHost && (
                    <div className="waiting-message">
                        Waiting for host to start the game...
                    </div>
                )}
            </div>
        );
    }

    // Game Logic - Use optimistic state if available, otherwise use gameData
    const gameState = optimisticState || gameData.gameState;

    if (!gameState) {
        return <div className="loading">Syncing Game State...</div>;
    }

    // Determine if we are Player 0 (Host) or Player 1 (Guest)
    // Dynamic calculation based on slot config
    let myPlayerIndex = 0;
    if (user?.uid === gameData.hostId) {
        myPlayerIndex = 0;
    } else if (user?.uid === gameData.guestId) {
        const guestSlotIndex = gameData.slotConfig?.indexOf('guest');
        myPlayerIndex = (guestSlotIndex !== -1 && guestSlotIndex !== undefined) ? guestSlotIndex : 1;
    }
    const isMyTurn = gameState.currentPlayerIndex === myPlayerIndex;
    const myHand = gameState.players[myPlayerIndex].hand;
    const canDraw = gameState.deck.length > 0;
    const hasValidMoves = myHand.some(d => isValidMove(d, gameState.openEnds));
    const validIndices = myHand.map((d, i) => isValidMove(d, gameState.openEnds) ? i : -1).filter(i => i !== -1);

    const handlePlayTile = (index: number) => {
        if (!isMyTurn) return;

        const domino = myHand[index];
        if (!isValidMove(domino, gameState.openEnds)) {
            soundManager.playError();
            setError("Invalid move!");
            setTimeout(() => setError(null), 2000);
            return;
        }

        const placement = getPlacement(domino, gameState.openEnds);

        // First move logic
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

    const handleSelectSide = (side: 'left' | 'right') => {
        if (pendingMove) {
            executeMove(pendingMove.index, side);
        }
    };

    const executeMove = async (index: number, side: 'left' | 'right') => {
        // Use the latest gameState (optimistic or real) to avoid stale closures
        const currentGameState = optimisticState || gameData?.gameState;
        if (!currentGameState) {
            console.error('No game state available');
            setError('Game state not loaded');
            return;
        }

        let currentMyPlayerIndex = 0;
        if (user.uid === gameData.hostId) {
            currentMyPlayerIndex = 0;
        } else if (user.uid === gameData.guestId) {
            const guestSlotIndex = gameData.slotConfig?.indexOf('guest');
            currentMyPlayerIndex = (guestSlotIndex !== -1 && guestSlotIndex !== undefined) ? guestSlotIndex : 1;
        }
        const currentIsMyTurn = currentGameState.currentPlayerIndex === currentMyPlayerIndex;

        if (!currentIsMyTurn) {
            console.warn('Attempted move when not my turn. Current player:', currentGameState.currentPlayerIndex, 'My index:', currentMyPlayerIndex);
            setError("It's not your turn!");
            setTimeout(() => setError(null), 2000);
            return;
        }

        setPendingMove(null);
        soundManager.playPlace();

        try {
            // Calculate new state using the current game state
            const newState = playDomino(currentGameState, currentMyPlayerIndex, index, side);
            console.log('Executing move:', {
                index,
                side,
                oldBoardLength: currentGameState.board.length,
                newBoardLength: newState.board.length,
                oldCurrentPlayer: currentGameState.currentPlayerIndex,
                newCurrentPlayer: newState.currentPlayerIndex,
                oldLogLength: currentGameState.log.length,
                newLogLength: newState.log.length
            });

            // Optimistic update - update UI immediately
            setOptimisticState(newState);
            console.log('Optimistic state updated - UI should reflect move immediately');

            // Update Firestore in the background (don't await, but handle errors)
            updateGameState(gameId, newState)
                .then(() => {
                    console.log('Game state updated successfully in Firestore');
                })
                .catch((error: any) => {
                    console.error('Error updating game state in Firestore:', error);
                    // Revert optimistic update on error
                    setOptimisticState(null);
                    setError(error.message || 'Failed to save move. Please try again.');
                    setTimeout(() => setError(null), 3000);
                });

            if (newState.isRoundOver || newState.isGameOver) {
                soundManager.playWin();
            }
        } catch (error: any) {
            console.error('Error executing move:', error);
            console.error('Error details:', error.code, error.message);
            setOptimisticState(null);
            setError(error.message || 'Failed to make move. Please try again.');
            setTimeout(() => setError(null), 3000);
        }
    };

    const handleDraw = async () => {
        if (isDrawing) return;
        setIsDrawing(true);
        
        const currentGameState = optimisticState || gameData?.gameState;
        if (!currentGameState) {
            setIsDrawing(false);
            return;
        }

        let currentMyPlayerIndex = 0;
        if (user.uid === gameData.hostId) {
            currentMyPlayerIndex = 0;
        } else if (user.uid === gameData.guestId) {
            const guestSlotIndex = gameData.slotConfig?.indexOf('guest');
            currentMyPlayerIndex = (guestSlotIndex !== -1 && guestSlotIndex !== undefined) ? guestSlotIndex : 1;
        }
        const currentIsMyTurn = currentGameState.currentPlayerIndex === currentMyPlayerIndex;

        if (!currentIsMyTurn || currentGameState.deck.length === 0) {
            setIsDrawing(false);
            return;
        }

        soundManager.playClick();
        const newState = drawTile(currentGameState, currentMyPlayerIndex);
        console.log('Drawing tile, new state:', { deckLength: newState.deck.length, currentPlayer: newState.currentPlayerIndex });

        // Optimistic update
        setOptimisticState(newState);
        updateGameState(gameId, newState)
            .catch((error: any) => {
                console.error('Error updating draw in Firestore:', error);
                setOptimisticState(null);
                setError('Failed to draw tile. Please try again.');
                setTimeout(() => setError(null), 3000);
            })
            .finally(() => {
                setIsDrawing(false);
            });
    };

    const handlePass = async () => {
        if (isPassing) return;
        setIsPassing(true);
        
        const currentGameState = optimisticState || gameData?.gameState;
        if (!currentGameState) {
            setIsPassing(false);
            return;
        }

        let currentMyPlayerIndex = 0;
        if (user.uid === gameData.hostId) {
            currentMyPlayerIndex = 0;
        } else if (user.uid === gameData.guestId) {
            const guestSlotIndex = gameData.slotConfig?.indexOf('guest');
            currentMyPlayerIndex = (guestSlotIndex !== -1 && guestSlotIndex !== undefined) ? guestSlotIndex : 1;
        }
        const currentIsMyTurn = currentGameState.currentPlayerIndex === currentMyPlayerIndex;

        if (!currentIsMyTurn) {
            setIsPassing(false);
            return;
        }

        soundManager.playClick();
        const newState = passTurn(currentGameState);
        console.log('Passing turn, new state:', { currentPlayer: newState.currentPlayerIndex, logLength: newState.log.length });

        // Optimistic update
        setOptimisticState(newState);
        updateGameState(gameId, newState)
            .catch((error: any) => {
                console.error('Error updating pass in Firestore:', error);
                setOptimisticState(null);
                setError('Failed to pass. Please try again.');
                setTimeout(() => setError(null), 3000);
            })
            .finally(() => {
                setIsPassing(false);
            });
    };

    const handleNextRound = async () => {
        const currentGameState = optimisticState || gameData?.gameState;
        if (!currentGameState) return;

        soundManager.playShuffle();
        const newState = startNextRound(currentGameState);
        console.log('Starting next round, new state:', { currentPlayer: newState.currentPlayerIndex, boardLength: newState.board.length });

        // Optimistic update
        setOptimisticState(newState);
        updateGameState(gameId, newState)
            .catch((error: any) => {
                console.error('Error updating next round in Firestore:', error);
                setOptimisticState(null);
                setError('Failed to start next round. Please try again.');
                setTimeout(() => setError(null), 3000);
            });
    };

    // Helper function to get robot icon for AI players
    const getRobotIcon = (playerName: string) => {
        if (playerName.includes('Bot') || playerName.includes('Rival')) {
            if (playerName.includes('1')) return <Bot size={24} color="white" />;
            if (playerName.includes('Partner')) return <Cpu size={24} color="white" />;
            if (playerName.includes('2')) return <Zap size={24} color="white" />;
            return <Bot size={24} color="white" />;
        }
        return <Bot size={24} color="white" />;
    };

    // Helper function to render any player panel
    const renderPlayerPanelGeneric = (playerIndex: number, position: 'top' | 'left' | 'right') => {
        const player = gameState.players[playerIndex];
        const isActive = gameState.currentPlayerIndex === playerIndex;
        const isPassed = gameState.lastPassedPlayer === playerIndex;
        const is2v2 = gameState.players.length === 4;

        // Determine panel class based on position
        // For 1v1, top position should use 'opponent-panel', not 'player-panel-top'
        let panelClass = 'opponent-panel';
        if (is2v2) {
            if (position === 'left') panelClass = 'player-panel-left';
            if (position === 'right') panelClass = 'player-panel-right';
            if (position === 'top') panelClass = 'player-panel-top';
        }
        // For 1v1, always use 'opponent-panel' regardless of position

        const isBot = gameData.slotConfig?.[playerIndex] === 'bot';
        const isTopPanel = position === 'top' && is2v2;

        return (
            <div className={`panel ${panelClass} ${isTopPanel ? 'horizontal-layout' : ''}`} key={playerIndex}>
                <div className="panel-header">
                    <div className={`player-avatar-small ${isActive ? 'active-turn' : ''}`} style={{ background: isBot ? '#607d8b' : (isActive ? '#4caf50' : '#ff4081') }}>
                        {isBot ? getRobotIcon(player.name) : player.name.charAt(0)}
                    </div>
                    <div className="panel-title-group">
                        <h3>{player.name}</h3>
                        <span className="status-text">
                            {isPassed ? 'Passed' : isActive ? 'Thinking...' : 'Waiting'}
                        </span>
                    </div>
                    {/* Back button for mobile - hidden on desktop */}
                    <button className="btn-icon mobile-back-btn" onClick={onLeave} aria-label="Back">
                        <ChevronLeft size={20} />
                    </button>
                </div>
                {isPassed && (
                    <div className="pass-indicator">
                        <div className="pass-indicator-content">Passed</div>
                    </div>
                )}
                <div className="opponent-hand-display">
                    {player.hand.map((_, i) => (
                        <div key={i} className="opponent-tile-back-large" />
                    ))}
                </div>
            </div>
        );
    };

    // Helper function to render board panel
    const renderBoardPanel = () => (
        <div className="panel board-panel">
            <div className="panel-header-simple">
                <h3>Game Board</h3>
                <span className="move-badge">Move: {gameState.log.length}</span>
            </div>
            <div className="board-container">
                <Board
                    board={gameState.board}
                    pendingMove={pendingMove}
                    onSelectSide={handleSelectSide}
                />
            </div>
            <div className="board-footer">
                <span>Left end: {gameState.openEnds.left !== -1 ? gameState.openEnds.left : '-'}</span>
                <span>Right end: {gameState.openEnds.right !== -1 ? gameState.openEnds.right : '-'}</span>
            </div>
        </div>
    );

    // Helper function to render player panel (Bottom - Me)
    const renderPlayerPanel = () => {
        const is2v2 = gameState.players.length === 4;

        if (is2v2) {
            return (
                <div className="player-hand-wrapper-2v2">
                    <div className="player-info-inline">
                        <div className={`player-avatar-small ${isMyTurn ? 'active-turn' : ''}`} style={{ background: user?.photoURL ? 'transparent' : '#ffc107', color: '#333' }}>
                            {user?.photoURL ? (
                                <img src={user.photoURL} alt={user.displayName || 'Player'} />
                            ) : (
                                user?.displayName ? user.displayName.charAt(0).toUpperCase() : 'Y'
                            )}
                        </div>
                        <div className="panel-title-group">
                            <h3>{user?.displayName || 'You'}</h3>
                            <span className="status-text">{isMyTurn ? 'Your turn' : 'Waiting'}</span>
                        </div>
                    </div>
                    <Hand
                        hand={myHand}
                        onPlayTile={handlePlayTile}
                        isCurrentPlayer={isMyTurn && !gameState.isRoundOver && !gameState.isGameOver}
                        validIndices={validIndices}
                    />
                    <div className="player-actions-inline">
                        {isMyTurn && !hasValidMoves && (
                            canDraw ? (
                                <button className="btn-action btn-draw" onClick={handleDraw} disabled={isDrawing}>
                                    {isDrawing ? 'Drawing...' : 'Draw'}
                                </button>
                            ) : (
                                <button className="btn-action btn-pass" onClick={handlePass} disabled={isPassing}>
                                    <X size={16} /> {isPassing ? 'Passing...' : 'Pass'}
                                </button>
                            )
                        )}
                    </div>
                </div>
            );
        }

        return (
            <div className="panel player-panel player-panel-bottom">
                <div className="panel-header">
                    <div className={`player-avatar-small ${isMyTurn ? 'active-turn' : ''}`} style={{ background: user?.photoURL ? 'transparent' : '#ffc107', color: '#333' }}>
                        {user?.photoURL ? (
                            <img src={user.photoURL} alt={user.displayName || 'Player'} />
                        ) : (
                            user?.displayName ? user.displayName.charAt(0).toUpperCase() : 'Y'
                        )}
                    </div>
                    <div className="panel-title-group">
                        <h3>Your Turn</h3>
                        <span className="status-text">Select a tile to play</span>
                    </div>
                    <div className="player-actions">
                        {isMyTurn && !hasValidMoves && (
                            canDraw ? (
                                <button className="btn-action btn-draw" onClick={handleDraw} disabled={isDrawing}>
                                    {isDrawing ? 'Drawing...' : 'Draw'}
                                </button>
                            ) : (
                                <button className="btn-action btn-pass" onClick={handlePass} disabled={isPassing}>
                                    <X size={16} /> {isPassing ? 'Passing...' : 'Pass'}
                                </button>
                            )
                        )}
                    </div>
                </div>

                <div className="player-hand-wrapper">
                    {timeLeft !== null && (
                        <div className={`timer-display ${timeLeft <= 5 ? 'timer-warning' : ''}`}>
                            <Clock size={16} />
                            <span>{timeLeft}s</span>
                        </div>
                    )}
                    <Hand
                        hand={myHand}
                        onPlayTile={handlePlayTile}
                        isCurrentPlayer={isMyTurn && !gameState.isRoundOver && !gameState.isGameOver}
                        validIndices={validIndices}
                    />
                </div>
                <div className="panel-footer-text">
                    Click a domino to select, then click "Play" to place it on the board
                </div>
            </div>
        );
    };

    // Determine layout based on player count
    const playerCount = gameState.players.length;
    const is2v2 = playerCount === 4;

    return (
        <div className={`game-layout ${is2v2 ? 'game-layout-2v2' : ''}`}>
            <div className="floating-bg" style={{ top: '10%', left: '10%' }} />
            <div className="floating-bg" style={{ bottom: '10%', right: '10%', animationDelay: '2s' }} />

            {/* Sidebar - Game Info */}
            <aside className="game-sidebar">
                <div className="sidebar-header">
                    <div>
                        <h2 className="sidebar-title">Game Info</h2>
                        <p className="sidebar-subtitle">Yard Dominoes</p>
                    </div>
                    <button className="btn-icon" onClick={onLeave}>
                        <ChevronLeft size={20} />
                    </button>
                </div>

                <div className="info-card turn-card">
                    <div className="card-label">CURRENT TURN</div>
                    <div className="turn-value">
                        {gameState.players[gameState.currentPlayerIndex]?.name || 'Unknown'}
                    </div>
                    <div className={`turn-indicator ${isMyTurn ? 'active' : ''}`} />
                </div>

                {timeLeft !== null && (
                    <div className="info-card" style={{ background: timeLeft <= 5 ? 'rgba(255, 82, 82, 0.3)' : undefined }}>
                        <div className="card-label">TIME</div>
                        <div className="turn-value">{timeLeft}s</div>
                    </div>
                )}

                <div className="info-card deck-card">
                    <div className="card-label">DECK REMAINING</div>
                    <div className="deck-value">{gameState.deck.length}</div>
                </div>

                <div className="info-card scores-card">
                    <div className="card-label">SCORES</div>
                    {is2v2 ? (
                        <>
                            <div className="score-row">
                                <span>Team Blue</span>
                                <span className="score-value">{gameState.players[0].score + gameState.players[2].score}</span>
                            </div>
                            <div className="score-row">
                                <span>Team Green</span>
                                <span className="score-value">{gameState.players[1].score + gameState.players[3].score}</span>
                            </div>
                        </>
                    ) : (
                        gameState.players.map((p, idx) => (
                            <div key={p.id} className="score-row">
                                <span>{idx === myPlayerIndex ? 'You' : p.name}</span>
                                <span className="score-value">{p.score}</span>
                            </div>
                        ))
                    )}
                </div>

                <div className="info-card target-card">
                    <div className="card-label">TARGET SCORE</div>
                    <div className="target-value">{gameState.targetScore}</div>
                </div>

                {error && (
                    <div className="info-card" style={{ background: 'rgba(255, 82, 82, 0.2)', borderColor: 'rgba(255, 82, 82, 0.4)' }}>
                        <div className="card-label" style={{ color: '#ff5252' }}>ERROR</div>
                        <div className="turn-value" style={{ fontSize: '0.9rem', color: '#ff5252' }}>{error}</div>
                    </div>
                )}

                {opponentDisconnected && !gameState.isGameOver && (
                    <div className="info-card" style={{ background: 'rgba(255, 183, 0, 0.2)', borderColor: 'rgba(255, 183, 0, 0.4)' }}>
                        <div className="card-label" style={{ color: 'var(--color-warning)' }}>⚠️ OPPONENT DISCONNECTED</div>
                        <div className="turn-value" style={{ fontSize: '0.9rem' }}>Waiting for reconnection...</div>
                    </div>
                )}
            </aside>

            {/* Main Game Area */}
            {is2v2 ? (
                <>
                    {/* 2v2 Layout */}
                    <main className="game-main-2v2">
                        {renderPlayerPanelGeneric((myPlayerIndex + 2) % 4, 'top')}
                        {renderPlayerPanelGeneric((myPlayerIndex + 1) % 4, 'left')}
                        {renderBoardPanel()}
                        {renderPlayerPanelGeneric((myPlayerIndex + 3) % 4, 'right')}
                        {renderPlayerPanel()}
                        {/* Mobile rival hand count indicators - hidden on desktop */}
                        <div className="rival-hand-count-left mobile-only">
                            <div className="rival-hand-count-badge">
                                {gameState.players[(myPlayerIndex + 1) % 4]?.hand.length || 0}
                            </div>
                            <div className="rival-hand-count-name">
                                {gameState.players[(myPlayerIndex + 1) % 4]?.name || 'Rival'}
                            </div>
                        </div>
                        <div className="rival-hand-count-right mobile-only">
                            <div className="rival-hand-count-badge">
                                {gameState.players[(myPlayerIndex + 3) % 4]?.hand.length || 0}
                            </div>
                            <div className="rival-hand-count-name">
                                {gameState.players[(myPlayerIndex + 3) % 4]?.name || 'Rival'}
                            </div>
                        </div>
                    </main>
                </>
            ) : (
                <main className="game-main">
                    {/* 1v1 Layout */}
                    {renderPlayerPanelGeneric((myPlayerIndex + 1) % 2, 'top')}
                    {renderBoardPanel()}
                    {renderPlayerPanel()}
                </main>
            )}

            {/* Round Over Modal */}
            {gameState.isRoundOver && !gameState.isGameOver && (
                <div className="modal-overlay">
                    <div className="glass-panel" style={{ padding: 30, textAlign: 'center', maxWidth: '800px', width: '90%' }}>
                        <h2 style={{ fontSize: '2rem', marginBottom: '1rem' }}>Round Over!</h2>
                        <p style={{ fontSize: '1.2rem', marginBottom: '2rem' }}>
                            Winner: <span style={{ color: 'var(--color-accent)', fontWeight: 'bold' }}>
                                {gameState.players.find(p => p.id === gameState.roundWinner)?.name}
                            </span>
                        </p>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '20px', marginBottom: '2rem' }}>
                            {gameState.players.map(p => {
                                const pipCount = p.hand.reduce((sum, d) => sum + d[0] + d[1], 0);
                                return (
                                    <div key={p.id} style={{ background: 'rgba(0,0,0,0.2)', padding: '10px', borderRadius: '8px' }}>
                                        <div style={{ fontWeight: 'bold', marginBottom: '5px' }}>{p.id === gameState.players[myPlayerIndex].id ? 'You' : p.name}</div>
                                        <div style={{ fontSize: '0.9rem', opacity: 0.8, marginBottom: '10px' }}>Pips: {pipCount}</div>
                                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', justifyContent: 'center' }}>
                                            {p.hand.length > 0 ? p.hand.map((d, i) => (
                                                <div key={i} style={{ transform: 'scale(0.6)', transformOrigin: 'top left', width: '36px', height: '72px', marginBottom: '-30px', marginRight: '-15px' }}>
                                                    <Tile domino={d} disabled />
                                                </div>
                                            )) : <div style={{ fontStyle: 'italic', opacity: 0.5 }}>Empty</div>}
                                        </div>
                                        {p.hand.length > 0 && <div style={{ height: '40px' }} />}
                                    </div>
                                );
                            })}
                        </div>
                        {/* Only Host can start next round to avoid race conditions */}
                        {
                            myPlayerIndex === 0 ? (
                                <button className="btn" style={{ fontSize: '1.2rem', padding: '10px 30px' }} onClick={handleNextRound}>Next Round</button>
                            ) : (
                                <div className="waiting-message">Waiting for host to start next round...</div>
                            )
                        }
                    </div>
                </div>
            )}

            {/* Game Over Modal */}
            {gameState.isGameOver && (
                <div className="modal-overlay">
                    <div className="glass-panel" style={{ padding: '40px', textAlign: 'center', maxWidth: '500px' }}>
                        {(() => {
                            const winner = gameState.players.find(p => p.id === gameState.winner);
                            const is2v2 = gameState.players.length === 4;

                            // Determine if current user won using myPlayerIndex for reliable detection
                            let playerWon = false;

                            if (is2v2) {
                                const team1Score = gameState.players[0].score + gameState.players[2].score;
                                const team2Score = gameState.players[1].score + gameState.players[3].score;
                                // Check if user is on winning team
                                if (myPlayerIndex === 0 || myPlayerIndex === 2) {
                                    playerWon = team1Score >= gameState.targetScore;
                                } else {
                                    playerWon = team2Score >= gameState.targetScore;
                                }
                            } else {
                                // For 1v1, check if the winner's ID matches the current player's ID
                                playerWon = gameState.players[myPlayerIndex].id === gameState.winner;
                            }

                            if (playerWon) {
                                // Victory celebration
                                if (is2v2) {
                                    const team1Score = gameState.players[0].score + gameState.players[2].score;
                                    const team2Score = gameState.players[1].score + gameState.players[3].score;
                                    const winningTeam = team1Score >= gameState.targetScore ? 'Team Blue' : 'Team Green';
                                    const winningScore = Math.max(team1Score, team2Score);
                                    const losingScore = Math.min(team1Score, team2Score);
                                    
                                    // Find teammate (human players only)
                                    const teammateIndex = myPlayerIndex === 0 ? 2 : (myPlayerIndex === 2 ? 0 : (myPlayerIndex === 1 ? 3 : 1));
                                    const teammate = gameState.players[teammateIndex];
                                    const isTeammateHuman = !teammate.isBot && gameData.slotConfig?.[teammateIndex] !== 'bot';
                                    
                                    return (
                                        <>
                                            <div style={{ fontSize: '4rem', marginBottom: '10px' }}>🎉</div>
                                            <h2 style={{ fontSize: '2.5rem', marginBottom: '10px', background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', fontWeight: 'bold' }}>
                                                Team Victory!
                                            </h2>
                                            <p style={{ fontSize: '1.5rem', marginBottom: '10px', color: '#fff' }}>
                                                {winningTeam} Wins!
                                            </p>
                                            {isTeammateHuman && (
                                                <p style={{ fontSize: '1rem', marginBottom: '20px', color: 'rgba(255,255,255,0.8)' }}>
                                                    Great teamwork with {teammate.name}!
                                                </p>
                                            )}
                                            <div style={{ background: 'rgba(255,255,255,0.1)', borderRadius: '12px', padding: '20px', marginBottom: '20px' }}>
                                                <div style={{ fontSize: '0.9rem', opacity: 0.7, marginBottom: '12px' }}>Final Scores</div>
                                                <div style={{ display: 'flex', justifyContent: 'space-around', marginBottom: '10px' }}>
                                                    <div>
                                                        <div style={{ fontSize: '0.8rem', opacity: 0.6, marginBottom: '5px' }}>Your Team</div>
                                                        <div style={{ fontSize: '2.5rem', fontWeight: 'bold', color: '#ffd700' }}>{winningScore}</div>
                                                    </div>
                                                    <div>
                                                        <div style={{ fontSize: '0.8rem', opacity: 0.6, marginBottom: '5px' }}>Opponents</div>
                                                        <div style={{ fontSize: '1.8rem', fontWeight: 'bold', color: 'rgba(255,255,255,0.6)' }}>{losingScore}</div>
                                                    </div>
                                                </div>
                                                <div style={{ fontSize: '0.85rem', opacity: 0.6, marginTop: '10px' }}>Target: {gameState.targetScore}</div>
                                            </div>
                                            <button className="btn" style={{ fontSize: '1.1rem', padding: '12px 40px' }} onClick={onLeave}>Return to Lobby</button>
                                        </>
                                    );
                                } else {
                                    return (
                                        <>
                                            <div style={{ fontSize: '4rem', marginBottom: '10px' }}>🎉</div>
                                            <h2 style={{ fontSize: '2.5rem', marginBottom: '10px', background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', fontWeight: 'bold' }}>
                                                Victory!
                                            </h2>
                                            <p style={{ fontSize: '1.5rem', marginBottom: '20px', color: '#fff' }}>
                                                You Win!
                                            </p>
                                            <div style={{ background: 'rgba(255,255,255,0.1)', borderRadius: '12px', padding: '20px', marginBottom: '20px' }}>
                                                <div style={{ fontSize: '0.9rem', opacity: 0.7, marginBottom: '8px' }}>Final Score</div>
                                                <div style={{ fontSize: '2.5rem', fontWeight: 'bold', color: '#ffd700' }}>{winner?.score || 0}</div>
                                                <div style={{ fontSize: '0.85rem', opacity: 0.6, marginTop: '5px' }}>Target: {gameState.targetScore}</div>
                                            </div>
                                            <button className="btn" style={{ fontSize: '1.1rem', padding: '12px 40px' }} onClick={onLeave}>Return to Lobby</button>
                                        </>
                                    );
                                }
                            } else {
                                // Loss - encouraging message
                                if (is2v2) {
                                    const team1Score = gameState.players[0].score + gameState.players[2].score;
                                    const team2Score = gameState.players[1].score + gameState.players[3].score;
                                    const winningTeam = team1Score >= gameState.targetScore ? 'Team Blue' : 'Team Green';
                                    const winningScore = Math.max(team1Score, team2Score);
                                    const yourScore = (myPlayerIndex === 0 || myPlayerIndex === 2) ? team1Score : team2Score;
                                    
                                    // Find teammate (human players only)
                                    const teammateIndex = myPlayerIndex === 0 ? 2 : (myPlayerIndex === 2 ? 0 : (myPlayerIndex === 1 ? 3 : 1));
                                    const teammate = gameState.players[teammateIndex];
                                    const isTeammateHuman = !teammate.isBot && gameData.slotConfig?.[teammateIndex] !== 'bot';

                                    return (
                                        <>
                                            <div style={{ fontSize: '3rem', marginBottom: '10px' }}>💪</div>
                                            <h2 style={{ fontSize: '2rem', marginBottom: '10px', color: '#fff', fontWeight: 'bold' }}>
                                                Good Game!
                                            </h2>
                                            <p style={{ fontSize: '1.2rem', marginBottom: '10px', color: 'rgba(255,255,255,0.8)' }}>
                                                {winningTeam} wins!
                                            </p>
                                            {isTeammateHuman && (
                                                <p style={{ fontSize: '1rem', marginBottom: '20px', color: 'rgba(255,255,255,0.7)' }}>
                                                    You and {teammate.name} fought well together!
                                                </p>
                                            )}
                                            <div style={{ background: 'rgba(255,255,255,0.1)', borderRadius: '12px', padding: '20px', marginBottom: '15px' }}>
                                                <div style={{ fontSize: '0.85rem', opacity: 0.7, marginBottom: '12px' }}>Final Scores</div>
                                                <div style={{ display: 'flex', justifyContent: 'space-around', marginBottom: '10px' }}>
                                                    <div>
                                                        <div style={{ fontSize: '0.8rem', opacity: 0.6, marginBottom: '5px' }}>Your Team</div>
                                                        <div style={{ fontSize: '1.8rem', fontWeight: 'bold', color: '#fff' }}>{yourScore}</div>
                                                    </div>
                                                    <div>
                                                        <div style={{ fontSize: '0.8rem', opacity: 0.6, marginBottom: '5px' }}>Winners</div>
                                                        <div style={{ fontSize: '1.8rem', fontWeight: 'bold', color: '#ffd700' }}>{winningScore}</div>
                                                    </div>
                                                </div>
                                                <div style={{ fontSize: '0.75rem', opacity: 0.5, marginTop: '10px' }}>Target: {gameState.targetScore}</div>
                                            </div>
                                            <p style={{ fontSize: '0.95rem', marginBottom: '20px', color: 'rgba(255,255,255,0.7)', fontStyle: 'italic' }}>
                                                "Every game is a learning opportunity. Try again!"
                                            </p>
                                            <button className="btn" style={{ fontSize: '1.1rem', padding: '12px 40px' }} onClick={onLeave}>Return to Lobby</button>
                                        </>
                                    );
                                } else {
                                    // 1v1 Loss - Show different message for loser
                                    const yourScore = gameState.players[myPlayerIndex].score;
                                    const opponentIndex = myPlayerIndex === 0 ? 1 : 0;
                                    const opponentScore = gameState.players[opponentIndex].score;
                                    const opponentName = gameState.players[opponentIndex].name;

                                    return (
                                        <>
                                            <div style={{ fontSize: '3rem', marginBottom: '10px' }}>💪</div>
                                            <h2 style={{ fontSize: '2rem', marginBottom: '10px', color: '#fff', fontWeight: 'bold' }}>
                                                Good Game!
                                            </h2>
                                            <p style={{ fontSize: '1.2rem', marginBottom: '20px', color: 'rgba(255,255,255,0.8)' }}>
                                                {opponentName} wins!
                                            </p>
                                            <div style={{ background: 'rgba(255,255,255,0.1)', borderRadius: '12px', padding: '20px', marginBottom: '15px' }}>
                                                <div style={{ fontSize: '0.85rem', opacity: 0.7, marginBottom: '12px' }}>Final Scores</div>
                                                <div style={{ display: 'flex', justifyContent: 'space-around', marginBottom: '10px' }}>
                                                    <div>
                                                        <div style={{ fontSize: '0.8rem', opacity: 0.6, marginBottom: '5px' }}>You</div>
                                                        <div style={{ fontSize: '1.8rem', fontWeight: 'bold', color: '#fff' }}>{yourScore}</div>
                                                    </div>
                                                    <div>
                                                        <div style={{ fontSize: '0.8rem', opacity: 0.6, marginBottom: '5px' }}>Winner</div>
                                                        <div style={{ fontSize: '1.8rem', fontWeight: 'bold', color: '#ffd700' }}>{opponentScore}</div>
                                                    </div>
                                                </div>
                                                <div style={{ fontSize: '0.75rem', opacity: 0.5, marginTop: '10px' }}>Target: {gameState.targetScore}</div>
                                            </div>
                                            <p style={{ fontSize: '0.95rem', marginBottom: '20px', color: 'rgba(255,255,255,0.7)', fontStyle: 'italic' }}>
                                                "Every game is a learning opportunity. Try again!"
                                            </p>
                                            <button className="btn" style={{ fontSize: '1.1rem', padding: '12px 40px' }} onClick={onLeave}>Return to Lobby</button>
                                        </>
                                    );
                                }
                            }
                        })()}
                    </div>
                </div>
            )}
        </div>
    );
};
