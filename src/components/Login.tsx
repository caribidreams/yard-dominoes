
import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate, useLocation } from 'react-router-dom';
import { Users, Globe, Trophy, User } from 'lucide-react';
import '../modal.css';

interface LoginProps {
    onContinueAsGuest?: () => void;
}

export const Login: React.FC<LoginProps> = ({ onContinueAsGuest }) => {
    const { signInWithGoogle, user } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const [error, setError] = useState<string | null>(null);
    const returnTo = (location.state as any)?.returnTo || '/';

    // Redirect if already signed in
    useEffect(() => {
        if (user) {
            navigate(returnTo);
        }
    }, [user, navigate, returnTo]);

    const handleGoogleLogin = async () => {
        try {
            setError(null);
            await signInWithGoogle();
            // Navigation will happen automatically via useEffect when user state updates
        } catch (err: any) {
            setError("Failed to sign in with Google. Please try again.");
            console.error(err);
        }
    };

    const handleGuestContinue = () => {
        if (onContinueAsGuest) {
            onContinueAsGuest();
        } else {
            navigate('/');
        }
    };

    return (
        <div className="login-container">
            <div className="floating-bg" style={{ top: '10%', left: '10%', animation: 'float 6s ease-in-out infinite' }} />
            <div className="floating-bg" style={{ bottom: '10%', right: '10%', animation: 'float 8s ease-in-out infinite 2s' }} />

            <div className="login-panel">
                {/* Game Icon */}
                <div className="login-icon-wrapper">
                    <img src="/logo.png" alt="Yard Domino" style={{ width: '120px', height: '120px' }} />
                </div>

                {/* Title */}
                <div className="login-title-wrapper">
                  <h1 className="login-title">Yard Dominoes</h1>
                </div>
                <p className="login-tagline">Caribbean Style. Enjoy with friends.</p>

                {/* Sign in section */}
                <div className="login-auth-section">
                    <p className="login-signin-text">Sign in to play</p>

                    {error && (
                        <div className="login-error">
                            {error}
                        </div>
                    )}

                    <button
                        className="login-google-btn"
                        onClick={handleGoogleLogin}
                    >
                        <img 
                            src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" 
                            alt="Google" 
                            className="login-google-icon"
                        />
                        <span>Sign in with Google</span>
                    </button>

                    <div className="login-separator">
                        <div className="login-separator-line"></div>
                        <span>or</span>
                        <div className="login-separator-line"></div>
                    </div>

                    <button
                        className="login-guest-btn"
                        onClick={handleGuestContinue}
                    >
                        <User size={20} color="white" strokeWidth={2.5} />
                        <span>Continue as Guest</span>
                    </button>
                </div>

                {/* Features */}
                <div className="login-features">
                    <div className="login-feature-item">
                        <div className="login-feature-icon" style={{ background: 'rgba(76, 175, 80, 0.2)' }}>
                            <Users size={20} color="white" strokeWidth={2.5} />
                        </div>
                        <span className="login-feature-label">Multiplayer</span>
                    </div>
                    <div className="login-feature-item">
                        <div className="login-feature-icon" style={{ background: 'rgba(156, 39, 176, 0.2)' }}>
                            <Globe size={20} color="white" strokeWidth={2.5} />
                        </div>
                        <span className="login-feature-label">Online</span>
                    </div>
                    <div className="login-feature-item">
                        <div className="login-feature-icon" style={{ background: 'rgba(255, 152, 0, 0.2)' }}>
                            <Trophy size={20} color="white" strokeWidth={2.5} />
                        </div>
                        <span className="login-feature-label">Ranked</span>
                    </div>
                </div>

                {/* Legal */}
                <p className="login-legal">
                    By signing in, you agree to our{' '}
                    <a href="#" className="login-link">Terms</a>
                    {' '}and{' '}
                    <a href="#" className="login-link">Privacy Policy</a>
                </p>
            </div>
        </div>
    );
};
