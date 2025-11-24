import { useState } from 'react';
import { X, User, Camera, Upload } from 'lucide-react';
import { updateProfile } from 'firebase/auth';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { storage } from '../firebase';

interface ProfileModalProps {
    user: any;
    onClose: () => void;
}

export function ProfileModal({ user, onClose }: ProfileModalProps) {
    const [displayName, setDisplayName] = useState(user?.displayName || '');
    const [photoURL, setPhotoURL] = useState(user?.photoURL || '');
    const [uploadingPhoto, setUploadingPhoto] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [successMessage, setSuccessMessage] = useState<string | null>(null);

    const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        // Validate file type
        if (!file.type.startsWith('image/')) {
            setError('Please select a valid image file');
            setTimeout(() => setError(null), 3000);
            return;
        }

        // Validate file size (max 5MB)
        if (file.size > 5 * 1024 * 1024) {
            setError('Image size must be less than 5MB');
            setTimeout(() => setError(null), 3000);
            return;
        }

        setUploadingPhoto(true);
        setError(null);

        try {
            // Create a unique filename
            const timestamp = Date.now();
            const filename = `profile-photos/${user.uid}/${timestamp}_${file.name}`;
            const storageRef = ref(storage, filename);

            // Upload the file
            await uploadBytes(storageRef, file);

            // Get the download URL
            const downloadURL = await getDownloadURL(storageRef);

            // Update the preview
            setPhotoURL(downloadURL);
        } catch (err: any) {
            console.error('Error uploading photo:', err);
            setError(err.message || 'Failed to upload photo');
        } finally {
            setUploadingPhoto(false);
        }
    };

    const handleSave = async () => {
        if (!user) return;

        setIsSaving(true);
        setError(null);
        setSuccessMessage(null);

        try {
            await updateProfile(user, {
                displayName: displayName.trim() || null,
                photoURL: photoURL.trim() || null,
            });

            setSuccessMessage('Profile updated successfully!');
            setTimeout(() => {
                onClose();
            }, 1500);
        } catch (err: any) {
            console.error('Error updating profile:', err);
            setError(err.message || 'Failed to update profile');
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="glass-panel profile-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '550px', width: '90%', padding: '40px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '30px' }}>
                    <h2 style={{ fontSize: '1.8rem', margin: 0 }}>Edit Profile</h2>
                    <button className="btn-icon" onClick={onClose}>
                        <X size={20} />
                    </button>
                </div>

                {/* Profile Photo */}
                <div style={{ textAlign: 'center', marginBottom: '30px' }}>
                    <div className="profile-avatar-large" style={{
                        width: '120px',
                        height: '120px',
                        margin: '0 auto 15px',
                        background: photoURL ? 'transparent' : 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                        borderRadius: '50%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '3rem',
                        fontWeight: 'bold',
                        overflow: 'hidden',
                        position: 'relative',
                        border: '4px solid rgba(255,255,255,0.1)'
                    }}>
                        {photoURL ? (
                            <img src={photoURL} alt="Profile" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        ) : (
                            <span>{displayName ? displayName.charAt(0).toUpperCase() : <User size={48} />}</span>
                        )}
                        {uploadingPhoto && (
                            <div style={{
                                position: 'absolute',
                                top: 0,
                                left: 0,
                                right: 0,
                                bottom: 0,
                                background: 'rgba(0,0,0,0.7)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                color: 'white',
                                fontSize: '0.9rem'
                            }}>
                                Uploading...
                            </div>
                        )}
                    </div>

                    {/* Photo Upload Button */}
                    <label
                        htmlFor="photo-upload"
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '8px',
                            background: 'rgba(255,255,255,0.1)',
                            border: '1px solid rgba(255,255,255,0.2)',
                            padding: '10px 20px',
                            borderRadius: '8px',
                            cursor: uploadingPhoto ? 'not-allowed' : 'pointer',
                            transition: 'all 0.3s ease',
                            opacity: uploadingPhoto ? 0.5 : 1
                        }}
                        onMouseEnter={(e) => {
                            if (!uploadingPhoto) {
                                e.currentTarget.style.background = 'rgba(255,255,255,0.15)';
                            }
                        }}
                        onMouseLeave={(e) => {
                            e.currentTarget.style.background = 'rgba(255,255,255,0.1)';
                        }}
                    >
                        {uploadingPhoto ? <Upload size={16} /> : <Camera size={16} />}
                        {uploadingPhoto ? 'Uploading...' : 'Change Photo'}
                    </label>
                    <input
                        id="photo-upload"
                        type="file"
                        accept="image/*"
                        onChange={handlePhotoUpload}
                        disabled={uploadingPhoto}
                        style={{ display: 'none' }}
                    />
                    <div style={{ fontSize: '0.75rem', opacity: 0.6, marginTop: '8px' }}>
                        Max size: 5MB
                    </div>
                </div>

                {/* Form Fields */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                    <div className="profile-field">
                        <label style={{ display: 'block', fontSize: '0.9rem', marginBottom: '8px', opacity: 0.8 }}>
                            <User size={16} style={{ display: 'inline', marginRight: '5px' }} />
                            Username
                        </label>
                        <input
                            type="text"
                            value={displayName}
                            onChange={(e) => setDisplayName(e.target.value)}
                            placeholder="Enter your username"
                            style={{
                                width: '100%',
                                padding: '12px',
                                background: 'rgba(255,255,255,0.05)',
                                border: '1px solid rgba(255,255,255,0.1)',
                                borderRadius: '8px',
                                color: 'white',
                                fontSize: '1rem',
                                outline: 'none',
                                boxSizing: 'border-box'
                            }}
                        />
                    </div>

                    <div className="profile-field">
                        <label style={{ display: 'block', fontSize: '0.9rem', marginBottom: '8px', opacity: 0.8 }}>
                            Email (Read-only)
                        </label>
                        <input
                            type="email"
                            value={user?.email || ''}
                            disabled
                            style={{
                                width: '100%',
                                padding: '12px',
                                background: 'rgba(255,255,255,0.02)',
                                border: '1px solid rgba(255,255,255,0.05)',
                                borderRadius: '8px',
                                color: 'rgba(255,255,255,0.5)',
                                fontSize: '1rem',
                                cursor: 'not-allowed',
                                boxSizing: 'border-box'
                            }}
                        />
                    </div>
                </div>

                {/* Error/Success Messages */}
                {error && (
                    <div style={{
                        marginTop: '20px',
                        padding: '12px',
                        background: 'rgba(255,82,82,0.2)',
                        border: '1px solid rgba(255,82,82,0.4)',
                        borderRadius: '8px',
                        color: '#ff5252',
                        fontSize: '0.9rem'
                    }}>
                        {error}
                    </div>
                )}

                {successMessage && (
                    <div style={{
                        marginTop: '20px',
                        padding: '12px',
                        background: 'rgba(76,175,80,0.2)',
                        border: '1px solid rgba(76,175,80,0.4)',
                        borderRadius: '8px',
                        color: '#4caf50',
                        fontSize: '0.9rem'
                    }}>
                        {successMessage}
                    </div>
                )}

                {/* Action Buttons */}
                <div style={{ display: 'flex', gap: '10px', marginTop: '30px' }}>
                    <button
                        className="btn-secondary"
                        onClick={onClose}
                        disabled={isSaving || uploadingPhoto}
                        style={{ flex: 1 }}
                    >
                        Cancel
                    </button>
                    <button
                        className="btn"
                        onClick={handleSave}
                        disabled={isSaving || uploadingPhoto || !displayName.trim()}
                        style={{ flex: 1 }}
                    >
                        {isSaving ? 'Saving...' : 'Save Changes'}
                    </button>
                </div>
            </div>
        </div>
    );
}
