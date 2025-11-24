
import { User, Users, Globe, Settings, Zap } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ProfileModal } from './ProfileModal';
import { useState } from 'react';

interface HomeProps {
  user: any;
  onLogout: () => void;
  onStartGame: (mode: '1v1' | '2v2') => void;
  onPlayOnline: () => void;
  onOpenSettings: () => void;
}

export function Home({ user, onLogout, onStartGame, onPlayOnline, onOpenSettings }: HomeProps) {
  const navigate = useNavigate();
  const [showProfileModal, setShowProfileModal] = useState(false);

  const handlePlayOnline = () => {
    if (!user) {
      // Redirect to login with return path
      navigate('/login', { state: { returnTo: '/lobby' } });
      return;
    }
    onPlayOnline();
  };

  return (
    <div className="home-container">
      <header className="home-header">
        {user ? (
          <>
            <div
              className="user-pill clickable"
              onClick={() => setShowProfileModal(true)}
              style={{ cursor: 'pointer' }}
            >
              <div
                className="user-avatar-small"
                style={{
                  background: user.photoURL ? 'transparent' : undefined,
                  overflow: 'hidden'
                }}
              >
                {user.photoURL ? (
                  <img src={user.photoURL} alt={user.displayName || 'User'} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : (
                  user.displayName ? user.displayName.charAt(0).toUpperCase() : 'U'
                )}
              </div>
              <span style={{ fontWeight: 500 }}>{user.displayName || 'Player'}</span>
            </div>
            <button className="logout-btn" onClick={onLogout}>
              Logout
            </button>
          </>
        ) : (
          <>
            <div className="user-pill">
              <div className="user-avatar-small">G</div>
              <span style={{ fontWeight: 500 }}>Guest</span>
            </div>
            <button className="logout-btn signin-btn" onClick={() => navigate('/login')}>
              Sign In
            </button>
          </>
        )}
      </header>

      <div className="home-content">
        <div className="home-title-wrapper">
          <img src="/logo.png" alt="Yard Domino" style={{ width: '80px', height: '80px' }} />
          <h1 className="home-title">Yard domino</h1>
        </div>
        <p className="home-subtitle">Yard style dominoes • Play with friends</p>

        <div className="cards-grid">
          {/* 1 VS 1 Card */}
          <div className="game-card card-1v1" onClick={() => onStartGame('1v1')}>
            <div className="card-icon-wrapper">
              <User size={32} color="white" strokeWidth={2.5} />
            </div>
            <div>
              <h2 className="card-title">1 VS 1</h2>
              <p className="card-desc">Challenge the AI in a classic head-to-head match</p>
            </div>
            <div className="card-dots">
              <div className="dot-ui" />
              <div className="dot-ui" />
              <div className="dot-ui" />
            </div>
          </div>

          {/* 2 VS 2 Card */}
          <div className="game-card card-2v2" onClick={() => onStartGame('2v2')}>
            <div className="card-icon-wrapper">
              <Users size={32} color="white" strokeWidth={2.5} />
            </div>
            <div>
              <h2 className="card-title">2 VS 2</h2>
              <p className="card-desc">Team up and compete in doubles dominoes</p>
            </div>
            <div className="card-dots">
              <div className="dot-ui" />
              <div className="dot-ui" />
              <div className="dot-ui" />
            </div>
          </div>

          {/* Play Online Card */}
          <div
            className={`game-card card-online ${!user ? 'card-disabled' : ''}`}
            onClick={handlePlayOnline}
            style={!user ? { opacity: 0.6, cursor: 'not-allowed' } : {}}
          >
            <div className="live-badge">
              <Zap size={12} fill="white" /> LIVE
            </div>
            <div className="card-icon-wrapper">
              <Globe size={32} color="white" strokeWidth={2.5} />
            </div>
            <div>
              <h2 className="card-title">Play Online</h2>
              <p className="card-desc">
                {user
                  ? 'Connect with players worldwide in real-time matches'
                  : 'Sign in required to play online'
                }
              </p>
            </div>
            <div className="card-dots">
              <div className="dot-ui" />
              <div className="dot-ui" />
              <div className="dot-ui" />
            </div>
          </div>

          {/* Leaderboard Card */}
          <div className="game-card card-leaderboard" onClick={() => navigate('/leaderboard')}>
            <div className="card-icon-wrapper">
              <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"></path>
                <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"></path>
                <path d="M4 22h16"></path>
                <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"></path>
                <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"></path>
                <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"></path>
              </svg>
            </div>
            <div className="card-content">
              <h2 className="card-title">Leaderboard</h2>
              <p className="card-desc">View top players and your ranking</p>
            </div>
            <div style={{ opacity: 0.5 }}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="9 18 15 12 9 6"></polyline>
              </svg>
            </div>
          </div>

          {/* Settings Card */}
          <div className="game-card card-settings" onClick={onOpenSettings}>
            <div className="card-icon-wrapper">
              <Settings size={28} color="white" strokeWidth={2.5} />
            </div>
            <div className="card-content">
              <h2 className="card-title">Game Settings</h2>
              <p className="card-desc">Customize timer, difficulty, and scoring rules</p>
            </div>
            <div style={{ opacity: 0.5 }}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="9 18 15 12 9 6"></polyline>
              </svg>
            </div>
          </div>
        </div>
      </div>

      {/* Profile Modal */}
      {showProfileModal && user && (
        <ProfileModal user={user} onClose={() => setShowProfileModal(false)} />
      )}
    </div>
  );
}
