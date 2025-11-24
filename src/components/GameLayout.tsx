
import { RefreshCw, Lightbulb, ChevronLeft, X, Bot, Cpu, Zap } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Board } from './Board';
import { Hand } from './Hand';
import { Tile } from './Tile';
import type { GameState } from '../game/types';
import { recordGameResult } from '../game/leaderboard';
import { useAuth } from '../context/AuthContext';

interface GameLayoutProps {
    gameState: GameState;
    user: any;
    onPlayTile: (index: number) => void;
    onPass: () => void;
    onDraw: () => void;
    onReset: () => void;
    onLeave: () => void;
    pendingMove: { index: number } | null;
    onSelectSide: (side: 'left' | 'right') => void;
    validIndices: number[];
    timeLeft?: number | null;
    onNextRound: () => void;
}

export function GameLayout({
    gameState,
    user,
    onPlayTile,
    onPass,
    onDraw,
    onReset,
    onLeave,
    pendingMove,
    onSelectSide,
    validIndices,
    timeLeft,
    onNextRound
}: GameLayoutProps) {
    const { user: authUser } = useAuth();
    const hasRecorded = useRef(false);

    // Record game when it ends
    useEffect(() => {
        if (gameState.isGameOver && !hasRecorded.current && authUser) {
            hasRecorded.current = true;

            const is2v2 = gameState.players.length === 4;

            // Only record the human player (index 0) for AI games
            // Bots should not appear on leaderboard
            const winner = gameState.players.find(p => p.id === gameState.winner);
            let isWinner = false;

            if (is2v2) {
                const team1Score = gameState.players[0].score + gameState.players[2].score;
                // Player is always index 0, partner is index 2
                isWinner = team1Score >= gameState.targetScore;
            } else {
                isWinner = winner?.id === gameState.players[0].id;
            }

            // Only record stats for the human player
            // Note: photoURL will be fetched automatically in recordGameResult
            recordGameResult({
                gameType: 'ai',
                mode: is2v2 ? '2v2' : '1v1',
                players: [{
                    id: authUser.uid,
                    name: authUser.displayName || 'Player',
                    score: gameState.players[0].score,
                    isWinner
                }],
                targetScore: gameState.targetScore,
                completedAt: null
            }).catch(error => console.error('Failed to record game:', error));
        }
    }, [gameState.isGameOver, authUser, gameState.players, gameState.winner, gameState.targetScore]);


    const player = gameState.players[0];
    const isPlayerTurn = gameState.currentPlayerIndex === 0;
    const canDraw = gameState.deck.length > 0;
    const hasValidMoves = validIndices.length > 0;
    const is2v2 = gameState.players.length === 4;

    // Helper function to get robot icon for AI players
    const getRobotIcon = (playerName: string) => {
        if (is2v2) {
            if (playerName === 'Rival 1') {
                return <Bot size={24} color="white" />;
            } else if (playerName === 'Partner') {
                return <Cpu size={24} color="white" />;
            } else if (playerName === 'Rival 2') {
                return <Zap size={24} color="white" />;
            }
        }
        // Default for 1v1 Bot
        return <Bot size={24} color="white" />;
    };

    // Helper function to render opponent panel
    const renderOpponentPanel = (playerIndex: number, className: string = 'opponent-panel') => {
        const opponent = gameState.players[playerIndex];
        const isActive = gameState.currentPlayerIndex === playerIndex;
        const isTopPanel = className === 'player-panel-top';
        const isBot = opponent.isBot;
        const justPassed = gameState.lastPassedPlayer === playerIndex;

        return (
            <div className={`panel ${className} ${isTopPanel && is2v2 ? 'horizontal-layout' : ''} `}>
                <div className="panel-header">
                    <div className={`player-avatar-small ${isActive ? 'active-turn' : ''}`} style={{ background: isBot ? '#607d8b' : '#ff4081', overflow: 'hidden' }}>
                        {isBot ? getRobotIcon(opponent.name) : opponent.name.charAt(0)}
                    </div>
                    <div className="panel-title-group">
                        <h3>{opponent.name}</h3>
                        <span className="status-text">
                            {justPassed ? 'Passed' : isActive ? 'Thinking...' : 'Waiting'}
                        </span>
                    </div>
                    {/* Back button for mobile - hidden on desktop */}
                    <button className="btn-icon mobile-back-btn" onClick={onLeave} aria-label="Back">
                        <ChevronLeft size={20} />
                    </button>
                </div>
                {justPassed && (
                    <div className="pass-indicator">
                        <div className="pass-indicator-content">Passed</div>
                    </div>
                )}
                <div className="opponent-hand-display">
                    {opponent.hand.map((_, i) => (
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
                    onSelectSide={onSelectSide}
                />
            </div>
            <div className="board-footer">
                <span>Left end: {gameState.openEnds.left !== -1 ? gameState.openEnds.left : '-'}</span>
                <span>Right end: {gameState.openEnds.right !== -1 ? gameState.openEnds.right : '-'}</span>
            </div>
        </div>
    );

    // Helper function to render player panel (bottom)
    const renderPlayerPanel = () => {
        if (is2v2) {
            return (
                <div className="player-hand-wrapper-2v2">
                    <div className="player-info-inline">
                        <div className={`player-avatar-small ${isPlayerTurn ? 'active-turn' : ''}`} style={{ background: user?.photoURL ? 'transparent' : '#ffc107', color: '#333' }}>
                            {user?.photoURL ? (
                                <img src={user.photoURL} alt={user.displayName || 'Player'} />
                            ) : (
                                user?.displayName?.charAt(0).toUpperCase() || 'P'
                            )}
                        </div>
                        <div className="panel-title-group">
                            <h3>{user?.displayName || 'You'}</h3>
                            <span className="status-text">{isPlayerTurn ? 'Your turn' : 'Waiting'}</span>
                        </div>
                    </div>
                    <Hand
                        hand={player.hand}
                        onPlayTile={onPlayTile}
                        isCurrentPlayer={isPlayerTurn && !gameState.isRoundOver && !gameState.isGameOver}
                        validIndices={validIndices}
                    />
                    <div className="player-actions-inline">
                        {isPlayerTurn && !hasValidMoves && (
                            canDraw ? (
                                <button className="btn-action btn-draw" onClick={onDraw}>Draw</button>
                            ) : (
                                <button className="btn-action btn-pass" onClick={onPass}>
                                    <X size={16} /> Pass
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
                    <div className={`player-avatar-small ${isPlayerTurn ? 'active-turn' : ''}`} style={{ background: user?.photoURL ? 'transparent' : '#ffc107', color: '#333' }}>
                        {user?.photoURL ? (
                            <img src={user.photoURL} alt={user.displayName || 'Player'} />
                        ) : (
                            user?.displayName?.charAt(0).toUpperCase() || 'P'
                        )}
                    </div>
                    <div className="panel-title-group">
                        <h3>Your Turn</h3>
                        <span className="status-text">Select a tile to play</span>
                    </div>
                    <div className="player-actions">
                        {isPlayerTurn && !hasValidMoves && (
                            canDraw ? (
                                <button className="btn-action btn-draw" onClick={onDraw}>Draw</button>
                            ) : (
                                <button className="btn-action btn-pass" onClick={onPass}>
                                    <X size={16} /> Pass
                                </button>
                            )
                        )}
                    </div>
                </div>

                <div className="player-hand-wrapper">
                    <Hand
                        hand={player.hand}
                        onPlayTile={onPlayTile}
                        isCurrentPlayer={isPlayerTurn && !gameState.isRoundOver && !gameState.isGameOver}
                        validIndices={validIndices}
                    />
                </div>
                <div className="panel-footer-text">
                    Click a domino to select, then click "Play" to place it on the board
                </div>
            </div>
        );
    };

    return (
        <div className={is2v2 ? "game-layout-2v2" : "game-layout"}>
            {/* Floating Background Elements */}
            <div className="floating-bg" style={{ top: '10%', left: '10%' }} />
            <div className="floating-bg" style={{ bottom: '10%', right: '10%', animationDelay: '2s' }} />

            {/* Modals */}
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
                                        <div style={{ fontWeight: 'bold', marginBottom: '5px' }}>{p.name}</div>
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
                        <button className="btn" style={{ fontSize: '1.2rem', padding: '10px 30px' }} onClick={onNextRound}>Next Round</button>
                    </div>
                </div>
            )}

            {gameState.isGameOver && (
                <div className="modal-overlay">
                    <div className="glass-panel" style={{ padding: '40px', textAlign: 'center', maxWidth: '500px' }}>
                        {(() => {
                            const winner = gameState.players.find(p => p.id === gameState.winner);
                            const is2v2 = gameState.players.length === 4;

                            // Determine if player won
                            let playerWon = false;
                            if (is2v2) {
                                const team1Score = gameState.players[0].score + gameState.players[2].score;
                                // Player is always index 0, partner is index 2
                                playerWon = team1Score >= gameState.targetScore;
                            } else {
                                playerWon = winner?.id === gameState.players[0].id;
                            }

                            if (playerWon) {
                                // Victory celebration
                                if (is2v2) {
                                    const teamScore = gameState.players[0].score + gameState.players[2].score;
                                    return (
                                        <>
                                            <div style={{ fontSize: '4rem', marginBottom: '10px' }}>🎉</div>
                                            <h2 style={{ fontSize: '2.5rem', marginBottom: '10px', background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', fontWeight: 'bold' }}>
                                                Victory!
                                            </h2>
                                            <p style={{ fontSize: '1.5rem', marginBottom: '20px', color: '#fff' }}>
                                                Team Blue Wins!
                                            </p>
                                            <div style={{ background: 'rgba(255,255,255,0.1)', borderRadius: '12px', padding: '20px', marginBottom: '20px' }}>
                                                <div style={{ fontSize: '0.9rem', opacity: 0.7, marginBottom: '8px' }}>Final Score</div>
                                                <div style={{ fontSize: '2.5rem', fontWeight: 'bold', color: '#ffd700' }}>{teamScore}</div>
                                                <div style={{ fontSize: '0.85rem', opacity: 0.6, marginTop: '5px' }}>Target: {gameState.targetScore}</div>
                                            </div>
                                            <button className="btn" style={{ fontSize: '1.1rem', padding: '12px 40px' }} onClick={onLeave}>Play Again</button>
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
                                            <button className="btn" style={{ fontSize: '1.1rem', padding: '12px 40px' }} onClick={onLeave}>Play Again</button>
                                        </>
                                    );
                                }
                            } else {
                                // Loss - encouraging message
                                if (is2v2) {
                                    const team1Score = gameState.players[0].score + gameState.players[2].score;
                                    const team2Score = gameState.players[1].score + gameState.players[3].score;
                                    const winningScore = Math.max(team1Score, team2Score);
                                    const yourScore = team1Score;

                                    return (
                                        <>
                                            <div style={{ fontSize: '3rem', marginBottom: '10px' }}>💪</div>
                                            <h2 style={{ fontSize: '2rem', marginBottom: '10px', color: '#fff', fontWeight: 'bold' }}>
                                                Good Game!
                                            </h2>
                                            <p style={{ fontSize: '1.2rem', marginBottom: '20px', color: 'rgba(255,255,255,0.8)' }}>
                                                Team Green wins this round
                                            </p>
                                            <div style={{ background: 'rgba(255,255,255,0.1)', borderRadius: '12px', padding: '20px', marginBottom: '15px' }}>
                                                <div style={{ fontSize: '0.85rem', opacity: 0.7, marginBottom: '12px' }}>Final Scores</div>
                                                <div style={{ display: 'flex', justifyContent: 'space-around', marginBottom: '10px' }}>
                                                    <div>
                                                        <div style={{ fontSize: '0.8rem', opacity: 0.6, marginBottom: '5px' }}>Your Team</div>
                                                        <div style={{ fontSize: '1.8rem', fontWeight: 'bold', color: '#fff' }}>{yourScore}</div>
                                                    </div>
                                                    <div>
                                                        <div style={{ fontSize: '0.8rem', opacity: 0.6, marginBottom: '5px' }}>Opponents</div>
                                                        <div style={{ fontSize: '1.8rem', fontWeight: 'bold', color: '#ffd700' }}>{winningScore}</div>
                                                    </div>
                                                </div>
                                                <div style={{ fontSize: '0.75rem', opacity: 0.5, marginTop: '10px' }}>Target: {gameState.targetScore}</div>
                                            </div>
                                            <p style={{ fontSize: '0.95rem', marginBottom: '20px', color: 'rgba(255,255,255,0.7)', fontStyle: 'italic' }}>
                                                "Every game is a learning opportunity. Try again!"
                                            </p>
                                            <button className="btn" style={{ fontSize: '1.1rem', padding: '12px 40px' }} onClick={onLeave}>Play Again</button>
                                        </>
                                    );
                                } else {
                                    const yourScore = gameState.players[0].score;
                                    const opponentScore = winner?.score || 0;

                                    return (
                                        <>
                                            <div style={{ fontSize: '3rem', marginBottom: '10px' }}>💪</div>
                                            <h2 style={{ fontSize: '2rem', marginBottom: '10px', color: '#fff', fontWeight: 'bold' }}>
                                                Good Game!
                                            </h2>
                                            <p style={{ fontSize: '1.2rem', marginBottom: '20px', color: 'rgba(255,255,255,0.8)' }}>
                                                {winner?.name} wins this round
                                            </p>
                                            <div style={{ background: 'rgba(255,255,255,0.1)', borderRadius: '12px', padding: '20px', marginBottom: '15px' }}>
                                                <div style={{ fontSize: '0.85rem', opacity: 0.7, marginBottom: '12px' }}>Final Scores</div>
                                                <div style={{ display: 'flex', justifyContent: 'space-around', marginBottom: '10px' }}>
                                                    <div>
                                                        <div style={{ fontSize: '0.8rem', opacity: 0.6, marginBottom: '5px' }}>You</div>
                                                        <div style={{ fontSize: '1.8rem', fontWeight: 'bold', color: '#fff' }}>{yourScore}</div>
                                                    </div>
                                                    <div>
                                                        <div style={{ fontSize: '0.8rem', opacity: 0.6, marginBottom: '5px' }}>Opponent</div>
                                                        <div style={{ fontSize: '1.8rem', fontWeight: 'bold', color: '#ffd700' }}>{opponentScore}</div>
                                                    </div>
                                                </div>
                                                <div style={{ fontSize: '0.75rem', opacity: 0.5, marginTop: '10px' }}>Target: {gameState.targetScore}</div>
                                            </div>
                                            <p style={{ fontSize: '0.95rem', marginBottom: '20px', color: 'rgba(255,255,255,0.7)', fontStyle: 'italic' }}>
                                                "Every game is a learning opportunity. Try again!"
                                            </p>
                                            <button className="btn" style={{ fontSize: '1.1rem', padding: '12px 40px' }} onClick={onLeave}>Play Again</button>
                                        </>
                                    );
                                }
                            }
                        })()}
                    </div>
                </div>
            )}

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
                    <div className={`turn - indicator ${isPlayerTurn ? 'active' : ''} `} />
                </div>

                {timeLeft !== undefined && timeLeft !== null && (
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
                                <span>{idx === 0 ? 'You' : p.name}</span>
                                <span className="score-value">{p.score}</span>
                            </div>
                        ))
                    )}
                </div>

                <div className="info-card target-card">
                    <div className="card-label">TARGET SCORE</div>
                    <div className="target-value">{gameState.targetScore}</div>
                </div>

                <div className="sidebar-actions">
                    <button className="btn-text" onClick={onReset}>
                        <RefreshCw size={16} /> Reset Game
                    </button>
                    <button className="btn-text">
                        <Lightbulb size={16} /> Show Hints
                    </button>
                </div>
            </aside>

            {is2v2 ? (
                <>
                    {/* 2v2 Layout */}
                    <main className="game-main-2v2">
                        {renderOpponentPanel(2, 'player-panel-top')}
                        {renderOpponentPanel(1, 'player-panel-left')}
                        {renderBoardPanel()}
                        {renderOpponentPanel(3, 'player-panel-right')}
                        {renderPlayerPanel()}
                        {/* Mobile rival hand count indicators - hidden on desktop */}
                        <div className="rival-hand-count-left mobile-only">
                            <div className="rival-hand-count-badge">
                                {gameState.players[1]?.hand.length || 0}
                            </div>
                            <div className="rival-hand-count-name">
                                {gameState.players[1]?.name || 'Rival'}
                            </div>
                        </div>
                        <div className="rival-hand-count-right mobile-only">
                            <div className="rival-hand-count-badge">
                                {gameState.players[3]?.hand.length || 0}
                            </div>
                            <div className="rival-hand-count-name">
                                {gameState.players[3]?.name || 'Rival'}
                            </div>
                        </div>
                    </main>
                </>
            ) : (
                <>
                    {/* 1v1 Layout */}
                    <main className="game-main">
                        {renderOpponentPanel(1, 'opponent-panel')}
                        {renderBoardPanel()}
                        {renderPlayerPanel()}
                    </main>
                </>
            )}
        </div>
    );
}

