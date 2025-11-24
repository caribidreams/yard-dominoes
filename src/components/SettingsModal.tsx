import React, { useState } from 'react';
import { Clock, Lightbulb, Target, Sparkles, X, Lock, Volume2, VolumeX } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { saveUserSettings } from '../services/userService';

interface SettingsModalProps {
    isOpen: boolean;
    onClose: () => void;
    settings: {
        timeLimit: number | null;
        aiDifficulty: string;
        autoSort: boolean;
        targetScore: number;
        soundEnabled: boolean;
    };
    onUpdateSettings: (newSettings: any) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ isOpen, onClose, settings, onUpdateSettings }) => {
    const { user } = useAuth();
    const [isSaving, setIsSaving] = useState(false);
    const [localSettings, setLocalSettings] = useState(settings);

    // Update local settings when props change
    React.useEffect(() => {
        setLocalSettings(settings);
    }, [settings]);

    if (!isOpen) return null;

    const handleSave = async () => {
        setIsSaving(true);
        try {
            // Update parent component
            onUpdateSettings(localSettings);
            
            // Save to cloud if user is logged in
            if (user) {
                await saveUserSettings(user.uid, localSettings);
            }
            
            onClose();
        } catch (error) {
            console.error("Error saving settings:", error);
            // Still close modal even if cloud save fails (localStorage fallback is handled)
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="modal-overlay settings-modal-overlay">
            <div className="settings-modal glass-panel-enhanced">
                <div className="settings-modal-header">
                    <h2 className="settings-modal-title">Game Settings</h2>
                    <button className="settings-close-btn" onClick={onClose}>
                        <X size={24} />
                    </button>
                </div>

                <div className="settings-content">
                    {/* Turn Timer */}
                    <div className="settings-section">
                        <div className="settings-label">
                            <Clock size={20} />
                            <span>Turn Timer</span>
                        </div>
                        <div className="settings-button-group">
                            {[null, 10, 15, 30].map((time) => (
                                <button
                                    key={time || 'off'}
                                    className={`settings-option-btn ${localSettings.timeLimit === time ? 'active' : ''}`}
                                    onClick={() => setLocalSettings({ ...localSettings, timeLimit: time })}
                                >
                                    {time ? `${time}s` : 'OFF'}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* AI Difficulty */}
                    <div className="settings-section">
                        <div className="settings-label">
                            <Lightbulb size={20} />
                            <span>AI Difficulty</span>
                        </div>
                        <select
                            className="settings-select"
                            value={localSettings.aiDifficulty}
                            onChange={(e) => setLocalSettings({ ...localSettings, aiDifficulty: e.target.value })}
                        >
                            <option value="Easy">Easy</option>
                            <option value="Medium">Medium</option>
                            <option value="Hard">Hard</option>
                            <option value="Grand Master">Grand Master</option>
                        </select>
                    </div>

                    {/* Score Goal */}
                    <div className="settings-section">
                        <div className="settings-label">
                            <Target size={20} />
                            <span>Score Goal</span>
                        </div>
                        <div className="settings-button-group">
                            {[50, 80, 120, 200].map((score) => (
                                <button
                                    key={score}
                                    className={`settings-option-btn ${localSettings.targetScore === score ? 'active' : ''}`}
                                    onClick={() => setLocalSettings({ ...localSettings, targetScore: score })}
                                >
                                    {score}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Auto Sort */}
                    <div className="settings-section settings-section-toggle">
                        <div className="settings-label">
                            <Sparkles size={20} />
                            <div>
                                <span>Auto Sort Hand</span>
                                <span className="settings-sublabel">Automatically sort tiles</span>
                            </div>
                        </div>
                        <button
                            className={`settings-toggle ${localSettings.autoSort ? 'active' : ''}`}
                            onClick={() => setLocalSettings({ ...localSettings, autoSort: !localSettings.autoSort })}
                        >
                            <div className="settings-toggle-slider" />
                        </button>
                    </div>

                    {/* Sound Toggle */}
                    <div className="settings-section settings-section-toggle">
                        <div className="settings-label">
                            {localSettings.soundEnabled ? (
                                <Volume2 size={20} />
                            ) : (
                                <VolumeX size={20} />
                            )}
                            <div>
                                <span>Sound Effects</span>
                                <span className="settings-sublabel">Enable game sounds</span>
                            </div>
                        </div>
                        <button
                            className={`settings-toggle ${localSettings.soundEnabled ? 'active' : ''}`}
                            onClick={() => setLocalSettings({ ...localSettings, soundEnabled: !localSettings.soundEnabled })}
                        >
                            <div className="settings-toggle-slider" />
                        </button>
                    </div>
                </div>

                <div className="settings-footer">
                    <button 
                        className="settings-save-btn" 
                        onClick={handleSave}
                        disabled={isSaving}
                    >
                        <Lock size={18} />
                        <span>{isSaving ? 'SAVING...' : 'SAVE & CLOSE'}</span>
                    </button>
                </div>
            </div>
        </div>
    );
};
