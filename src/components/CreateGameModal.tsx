import React, { useState } from 'react';
import { X, Clock, Target, Play, Users } from 'lucide-react';
import '../modal.css';

interface CreateGameModalProps {
    isOpen: boolean;
    onClose: () => void;
    onCreate: (settings: GameSettings) => void;
    isCreating: boolean;
}

export interface GameSettings {
    timeLimit: number | null; // seconds, null for no limit
    targetScore: number;
    gameMode: '1v1' | '2v2';
}

export const CreateGameModal: React.FC<CreateGameModalProps> = ({ isOpen, onClose, onCreate, isCreating }) => {
    const [timeLimit, setTimeLimit] = useState<number | null>(30);
    const [targetScore, setTargetScore] = useState<number>(120);
    const [gameMode, setGameMode] = useState<'1v1' | '2v2'>('1v1');

    if (!isOpen) return null;

    const handleCreate = () => {
        onCreate({
            timeLimit,
            targetScore,
            gameMode
        });
    };

    return (
        <div className="modal-overlay settings-modal-overlay" onClick={onClose}>
            <div className="settings-modal" onClick={e => e.stopPropagation()}>
                <div className="settings-modal-header">
                    <h2 className="settings-modal-title">Create Game</h2>
                    <button className="settings-close-btn" onClick={onClose}>
                        <X size={20} />
                    </button>
                </div>

                <div className="settings-content">
                    <div className="settings-section">
                        <div className="settings-label">
                            <Users size={20} />
                            <span>Game Mode</span>
                        </div>
                        <div className="settings-button-group">
                            {['1v1', '2v2'].map((mode) => (
                                <button
                                    key={mode}
                                    className={`settings-option-btn ${gameMode === mode ? 'active' : ''}`}
                                    onClick={() => setGameMode(mode as '1v1' | '2v2')}
                                >
                                    {mode}
                                </button>
                            ))}
                        </div>
                        <span className="settings-sublabel">
                            {gameMode === '1v1' ? 'Classic duel against one opponent.' : 'Team up with a bot against another team.'}
                        </span>
                    </div>

                    <div className="settings-section">
                        <div className="settings-label">
                            <Clock size={20} />
                            <span>Turn Timer</span>
                        </div>
                        <div className="settings-button-group">
                            {[15, 30, 60, null].map((option) => (
                                <button
                                    key={String(option)}
                                    className={`settings-option-btn ${timeLimit === option ? 'active' : ''}`}
                                    onClick={() => setTimeLimit(option)}
                                >
                                    {option ? `${option}s` : 'None'}
                                </button>
                            ))}
                        </div>
                        <span className="settings-sublabel">
                            Time allowed for each player to make a move.
                        </span>
                    </div>

                    <div className="settings-section">
                        <div className="settings-label">
                            <Target size={20} />
                            <span>Target Score</span>
                        </div>
                        <div className="settings-button-group">
                            {[50, 80, 120, 200].map((option) => (
                                <button
                                    key={option}
                                    className={`settings-option-btn ${targetScore === option ? 'active' : ''}`}
                                    onClick={() => setTargetScore(option)}
                                >
                                    {option}
                                </button>
                            ))}
                        </div>
                        <span className="settings-sublabel">
                            First player to reach this score wins the game.
                        </span>
                    </div>
                </div>

                <div className="settings-footer">
                    <button
                        className="settings-save-btn"
                        onClick={handleCreate}
                        disabled={isCreating}
                        style={{ width: '100%', justifyContent: 'center' }}
                    >
                        {isCreating ? 'Creating...' : (
                            <>
                                <Play size={20} fill="#1a1a1a" />
                                Start Game
                            </>
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
};
