import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { checkUsernameAvailability, saveUserProfile } from '../services/userService';
import { ImageCropper, getCroppedImg } from './ImageCropper';
import type { Area } from 'react-easy-crop';
import '../modal.css';

interface ProfileSetupProps {
    onComplete: () => void;
}

export const ProfileSetup: React.FC<ProfileSetupProps> = ({ onComplete }) => {
    const { user } = useAuth();
    const [username, setUsername] = useState(user?.displayName || '');
    const [isChecking, setIsChecking] = useState(false);
    const [isAvailable, setIsAvailable] = useState<boolean | null>(null);
    const [error, setError] = useState<string | null>(null);

    const [imageSrc, setImageSrc] = useState<string | null>(null);
    const [croppedBlob, setCroppedBlob] = useState<Blob | null>(null);
    const [previewUrl, setPreviewUrl] = useState<string | null>(user?.photoURL || null);
    const [showCropper, setShowCropper] = useState(false);
    const [isSaving, setIsSaving] = useState(false);

    // Debounce check username
    useEffect(() => {
        const timer = setTimeout(async () => {
            if (username.length >= 3 && username !== user?.displayName) {
                setIsChecking(true);
                const available = await checkUsernameAvailability(username);
                setIsAvailable(available);
                setIsChecking(false);
            } else if (username === user?.displayName) {
                setIsAvailable(true); // Current username is valid
            } else {
                setIsAvailable(null);
            }
        }, 500);

        return () => clearTimeout(timer);
    }, [username, user]);

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files.length > 0) {
            const file = e.target.files[0];
            const reader = new FileReader();
            reader.addEventListener('load', () => {
                setImageSrc(reader.result as string);
                setShowCropper(true);
            });
            reader.readAsDataURL(file);
        }
    };

    const handleCropComplete = async (croppedAreaPixels: Area) => {
        if (imageSrc) {
            const blob = await getCroppedImg(imageSrc, croppedAreaPixels);
            setCroppedBlob(blob);
            if (blob) {
                setPreviewUrl(URL.createObjectURL(blob));
            }
            setShowCropper(false);
        }
    };

    const handleSave = async () => {
        if (!user) return;
        if (!username || username.length < 3) {
            setError("Username must be at least 3 characters");
            return;
        }
        if (!isAvailable) {
            setError("Username is not available");
            return;
        }

        setIsSaving(true);
        try {
            await saveUserProfile(user.uid, username, croppedBlob);
            onComplete();
        } catch (err) {
            console.error(err);
            setError("Failed to save profile");
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="game-container" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <div className="floating-bg" style={{ top: '10%', left: '10%' }} />

            <div className="glass-panel" style={{ padding: '3rem', maxWidth: '500px', width: '90%', textAlign: 'center' }}>
                <h2 style={{ fontSize: '2rem', marginBottom: '2rem', color: 'white' }}>Setup Profile</h2>

                {/* Photo Upload */}
                <div style={{ marginBottom: '2rem' }}>
                    <div
                        style={{
                            width: '120px',
                            height: '120px',
                            borderRadius: '50%',
                            background: 'rgba(255,255,255,0.1)',
                            margin: '0 auto 1rem',
                            overflow: 'hidden',
                            border: '2px solid rgba(255,255,255,0.3)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                            position: 'relative'
                        }}
                        onClick={() => document.getElementById('fileInput')?.click()}
                    >
                        {previewUrl ? (
                            <img src={previewUrl} alt="Profile" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        ) : (
                            <span style={{ fontSize: '3rem', opacity: 0.5 }}>+</span>
                        )}
                    </div>
                    <input
                        id="fileInput"
                        type="file"
                        accept="image/*"
                        onChange={handleFileChange}
                        style={{ display: 'none' }}
                    />
                    <button className="btn" style={{ fontSize: '0.8rem', padding: '5px 10px' }} onClick={() => document.getElementById('fileInput')?.click()}>
                        Change Photo
                    </button>
                </div>

                {/* Username Input */}
                <div style={{ marginBottom: '2rem', textAlign: 'left' }}>
                    <label style={{ display: 'block', marginBottom: '5px', color: 'white', opacity: 0.8 }}>Username</label>
                    <div style={{ position: 'relative' }}>
                        <input
                            type="text"
                            value={username}
                            onChange={(e) => setUsername(e.target.value.replace(/\s/g, ''))}
                            style={{
                                width: '100%',
                                padding: '10px',
                                borderRadius: '8px',
                                border: 'none',
                                background: 'rgba(255,255,255,0.1)',
                                color: 'white',
                                fontSize: '1rem'
                            }}
                            placeholder="Enter username"
                        />
                        {isChecking && <span style={{ position: 'absolute', right: 10, top: 10, color: 'white', opacity: 0.5 }}>Checking...</span>}
                        {!isChecking && isAvailable === true && <span style={{ position: 'absolute', right: 10, top: 10, color: '#4caf50' }}>✓</span>}
                        {!isChecking && isAvailable === false && <span style={{ position: 'absolute', right: 10, top: 10, color: '#ff5252' }}>Taken</span>}
                    </div>
                </div>

                {error && <div style={{ color: '#ff5252', marginBottom: '1rem' }}>{error}</div>}

                <button
                    className="btn"
                    onClick={handleSave}
                    disabled={isSaving || !isAvailable}
                    style={{ width: '100%', opacity: (isSaving || !isAvailable) ? 0.5 : 1 }}
                >
                    {isSaving ? 'Saving...' : 'Save Profile'}
                </button>
            </div>

            {showCropper && imageSrc && (
                <ImageCropper
                    imageSrc={imageSrc}
                    onCropComplete={handleCropComplete}
                    onCancel={() => setShowCropper(false)}
                />
            )}
        </div>
    );
};
