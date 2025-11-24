import React, { useState, useEffect } from 'react';
import { Trophy, Medal, Award, ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { getLeaderboard, type PlayerStats } from '../game/leaderboard';
import { useAuth } from '../context/AuthContext';
import { getUserProfile } from '../services/userService';

export const Leaderboard: React.FC = () => {
    const navigate = useNavigate();
    const { user } = useAuth();
    const [activeTab, setActiveTab] = useState<'ai' | 'online'>('ai');
    const [leaderboardData, setLeaderboardData] = useState<(PlayerStats & { id: string; winRate: number })[]>([]);
    const [loading, setLoading] = useState(true);
    const [userPhotos, setUserPhotos] = useState<Record<string, string | null>>({});

    useEffect(() => {
        loadLeaderboard();
    }, [activeTab]);

    const loadLeaderboard = async () => {
        setLoading(true);
        try {
            const data = await getLeaderboard(activeTab, 10);
            // Exclude bot entries and invalid UIDs
            const filtered = data.filter(p => {
                const name = p.displayName?.toLowerCase() || '';
                const isValidUID = p.id && 
                                   p.id.length >= 20 && 
                                   !p.id.startsWith('player-') &&
                                   /^[a-zA-Z0-9]+$/.test(p.id);
                
                return isValidUID && 
                       !(name.includes('bot') || name.trim() === '');
            });
            setLeaderboardData(filtered);

            // Fetch current profile photos for all players
            const photoPromises = filtered.map(async (player) => {
                try {
                    // Try to get from Firestore users collection
                    const profile = await getUserProfile(player.id);
                    if (profile?.photoURL) {
                        return { uid: player.id, photoURL: profile.photoURL };
                    }
                    
                    // Fallback: Check if it's the current user, use auth photo
                    if (player.id === user?.uid && user?.photoURL) {
                        return { uid: player.id, photoURL: user.photoURL };
                    }
                    
                    // Fallback: Use stored photoURL from playerStats
                    return { uid: player.id, photoURL: player.photoURL || null };
                } catch (error) {
                    console.warn(`Failed to fetch profile for ${player.id}:`, error);
                    // Fallback to stored photoURL
                    return { uid: player.id, photoURL: player.photoURL || null };
                }
            });

            const photos = await Promise.all(photoPromises);
            const photoMap: Record<string, string | null> = {};
            photos.forEach(({ uid, photoURL }) => {
                photoMap[uid] = photoURL;
            });
            setUserPhotos(photoMap);
        } catch (error) {
            console.error('Error loading leaderboard:', error);
        } finally {
            setLoading(false);
        }
    };

    const getRankIcon = (rank: number) => {
        if (rank === 1) return <Trophy size={24} color="#ffd700" fill="#ffd700" />;
        if (rank === 2) return <Medal size={22} color="#c0c0c0" fill="#c0c0c0" />;
        if (rank === 3) return <Medal size={22} color="#cd7f32" fill="#cd7f32" />;
        return <Award size={18} color="rgba(255,255,255,0.5)" />;
    };

    const getRankGradient = (rank: number) => {
        if (rank === 1) return 'linear-gradient(135deg, rgba(255, 215, 0, 0.25), rgba(255, 193, 7, 0.15))';
        if (rank === 2) return 'linear-gradient(135deg, rgba(192, 192, 192, 0.25), rgba(169, 169, 169, 0.15))';
        if (rank === 3) return 'linear-gradient(135deg, rgba(205, 127, 50, 0.25), rgba(184, 115, 51, 0.15))';
        return 'rgba(255, 255, 255, 0.03)';
    };

    return (
        <div className="game-container" style={{
            background: 'linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%)',
            minHeight: '100vh'
        }}>
            <div style={{ padding: '24px 16px', maxWidth: '750px', margin: '0 auto', height: '100vh', display: 'flex', flexDirection: 'column' }}>
                {/* Back Button */}
                <div style={{ marginBottom: '20px' }}>
                    <button
                        className="btn-secondary"
                        onClick={() => navigate('/')}
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '8px 16px',
                            fontSize: '0.85rem'
                        }}
                    >
                        <ArrowLeft size={16} />
                        Back to Home
                    </button>
                </div>

                {/* Title */}
                <div style={{
                    textAlign: 'center',
                    marginBottom: '24px',
                    background: 'linear-gradient(135deg, rgba(255, 255, 255, 0.08), rgba(255, 255, 255, 0.02))',
                    backdropFilter: 'blur(20px)',
                    borderRadius: '16px',
                    padding: '24px 20px',
                    border: '1px solid rgba(255, 255, 255, 0.1)',
                    boxShadow: '0 4px 16px rgba(0, 0, 0, 0.3)',
                    flexShrink: 0
                }}>
                    <div style={{ fontSize: '2.5rem', marginBottom: '8px', filter: 'drop-shadow(0 2px 4px rgba(255, 215, 0, 0.3))' }}>🏆</div>
                    <h1 style={{
                        fontSize: '2rem',
                        fontWeight: '800',
                        marginBottom: '6px',
                        background: 'linear-gradient(135deg, #ffd700 0%, #ffed4e 50%, #ffd700 100%)',
                        WebkitBackgroundClip: 'text',
                        WebkitTextFillColor: 'transparent',
                        letterSpacing: '0.5px'
                    }}>
                        Leaderboard
                    </h1>
                    <p style={{
                        fontSize: '0.9rem',
                        color: 'rgba(255, 255, 255, 0.7)',
                        fontWeight: '500'
                    }}>
                        Top players competing for glory
                    </p>
                </div>

                {/* Tabs */}
                <div style={{
                    display: 'flex',
                    gap: '8px',
                    marginBottom: '20px',
                    background: 'linear-gradient(135deg, rgba(255, 255, 255, 0.05), rgba(255, 255, 255, 0.02))',
                    padding: '6px',
                    borderRadius: '14px',
                    backdropFilter: 'blur(10px)',
                    border: '1px solid rgba(255, 255, 255, 0.1)',
                    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.2)',
                    flexShrink: 0
                }}>
                    <button
                        onClick={() => setActiveTab('ai')}
                        style={{
                            flex: 1,
                            padding: '12px 16px',
                            borderRadius: '10px',
                            border: 'none',
                            background: activeTab === 'ai'
                                ? 'linear-gradient(135deg, rgba(102, 126, 234, 0.5), rgba(118, 75, 162, 0.4))'
                                : 'transparent',
                            color: 'white',
                            fontWeight: activeTab === 'ai' ? '700' : '600',
                            fontSize: '0.9rem',
                            cursor: 'pointer',
                            transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                            boxShadow: activeTab === 'ai'
                                ? '0 2px 12px rgba(102, 126, 234, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.1)'
                                : 'none',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '6px'
                        }}
                    >
                        <span style={{ fontSize: '1rem' }}>🤖</span>
                        AI Champions
                    </button>
                    <button
                        onClick={() => setActiveTab('online')}
                        style={{
                            flex: 1,
                            padding: '12px 16px',
                            borderRadius: '10px',
                            border: 'none',
                            background: activeTab === 'online'
                                ? 'linear-gradient(135deg, rgba(76, 175, 80, 0.5), rgba(56, 142, 60, 0.4))'
                                : 'transparent',
                            color: 'white',
                            fontWeight: activeTab === 'online' ? '700' : '600',
                            fontSize: '0.9rem',
                            cursor: 'pointer',
                            transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                            boxShadow: activeTab === 'online'
                                ? '0 2px 12px rgba(76, 175, 80, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.1)'
                                : 'none',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '6px'
                        }}
                    >
                        <span style={{ fontSize: '1rem' }}>🌐</span>
                        Online Champions
                    </button>
                </div>

                {/* Leaderboard List - Scrollable */}
                <div style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', paddingRight: '4px' }}>
                    {loading ? (
                        <div style={{ textAlign: 'center', padding: '40px 20px', opacity: 0.6 }}>
                            <div style={{ fontSize: '1.5rem', marginBottom: '8px' }}>⏳</div>
                            <p style={{ fontSize: '0.9rem' }}>Loading leaderboard...</p>
                        </div>
                    ) : leaderboardData.length === 0 ? (
                        <div style={{
                            textAlign: 'center', padding: '40px 20px', opacity: 0.6
                        }}>
                            <div style={{ fontSize: '1.5rem', marginBottom: '8px' }}>🎮</div>
                            <p style={{ fontSize: '0.9rem' }}>No games played yet. Be the first!</p>
                        </div>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', paddingBottom: '20px' }}>
                            {leaderboardData.map((player, index) => {
                                const rank = index + 1;
                                const isCurrentUser = player.id === user?.uid;
                                const wins = activeTab === 'ai' ? player.aiWins : player.onlineWins;
                                const games = activeTab === 'ai' ? player.aiGames : player.onlineGames;

                                return (
                                    <div
                                        key={player.id}
                                        style={{
                                            padding: '16px',
                                            background: getRankGradient(rank),
                                            backdropFilter: 'blur(20px)',
                                            WebkitBackdropFilter: 'blur(20px)',
                                            border: isCurrentUser
                                                ? '2px solid rgba(255, 215, 0, 0.6)'
                                                : '1px solid rgba(255, 255, 255, 0.1)',
                                            borderRadius: '14px',
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '14px',
                                            transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                                            position: 'relative',
                                            overflow: 'visible',
                                            boxShadow: isCurrentUser
                                                ? '0 4px 16px rgba(255, 215, 0, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.1)'
                                                : '0 2px 8px rgba(0, 0, 0, 0.2), inset 0 1px 0 rgba(255, 255, 255, 0.05)',
                                            cursor: 'pointer'
                                        }}
                                        onMouseEnter={(e) => {
                                            e.currentTarget.style.transform = 'translateY(-2px) scale(1.005)';
                                            e.currentTarget.style.boxShadow = isCurrentUser
                                                ? '0 6px 24px rgba(255, 215, 0, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.15)'
                                                : '0 6px 20px rgba(0, 0, 0, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.1)';
                                        }}
                                        onMouseLeave={(e) => {
                                            e.currentTarget.style.transform = 'translateY(0) scale(1)';
                                            e.currentTarget.style.boxShadow = isCurrentUser
                                                ? '0 4px 16px rgba(255, 215, 0, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.1)'
                                                : '0 2px 8px rgba(0, 0, 0, 0.2), inset 0 1px 0 rgba(255, 255, 255, 0.05)';
                                        }}
                                    >
                                        {/* Rank Badge */}
                                        <div style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            minWidth: '50px',
                                            gap: '6px'
                                        }}>
                                            {getRankIcon(rank)}
                                            <div style={{
                                                fontSize: rank <= 3 ? '1.3rem' : '1.1rem',
                                                fontWeight: '800',
                                                color: rank <= 3 ? '#ffd700' : 'rgba(255, 255, 255, 0.8)',
                                                textShadow: rank <= 3 ? '0 2px 6px rgba(255, 215, 0, 0.5)' : 'none'
                                            }}>
                                                #{rank}
                                            </div>
                                        </div>

                                        {/* Player Photo */}
                                        <div style={{
                                            width: '45px',
                                            height: '45px',
                                            borderRadius: '50%',
                                            background: (userPhotos[player.id] || player.photoURL)
                                                ? 'transparent'
                                                : 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            fontSize: '1.3rem',
                                            fontWeight: 'bold',
                                            overflow: 'hidden',
                                            border: rank <= 3 ? '2px solid rgba(255, 215, 0, 0.5)' : '2px solid rgba(255, 255, 255, 0.2)',
                                            boxShadow: rank <= 3
                                                ? '0 2px 8px rgba(255, 215, 0, 0.4)'
                                                : '0 2px 6px rgba(0, 0, 0, 0.3)',
                                            flexShrink: 0
                                        }}>
                                            {(userPhotos[player.id] || player.photoURL) ? (
                                                <img
                                                    src={userPhotos[player.id] || player.photoURL}
                                                    alt={player.displayName}
                                                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                                    onError={(e) => {
                                                        // Fallback if image fails to load
                                                        e.currentTarget.style.display = 'none';
                                                    }}
                                                />
                                            ) : (
                                                player.displayName?.charAt(0).toUpperCase() || '?'
                                            )}
                                        </div>

                                        {/* Player Info */}
                                        <div style={{ flex: 1, minWidth: 0 }}>
                                            <div style={{
                                                fontSize: '1rem',
                                                fontWeight: '700',
                                                marginBottom: '4px',
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '8px',
                                                overflow: 'hidden',
                                                textOverflow: 'ellipsis',
                                                whiteSpace: 'nowrap'
                                            }}>
                                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                    {player.displayName || 'Unknown Player'}
                                                </span>
                                                {isCurrentUser && (
                                                    <span style={{
                                                        fontSize: '0.65rem',
                                                        background: 'linear-gradient(135deg, rgba(255, 215, 0, 0.4), rgba(255, 193, 7, 0.3))',
                                                        padding: '3px 8px',
                                                        borderRadius: '6px',
                                                        border: '1px solid rgba(255, 215, 0, 0.6)',
                                                        fontWeight: '800',
                                                        letterSpacing: '0.5px',
                                                        boxShadow: '0 1px 4px rgba(255, 215, 0, 0.3)',
                                                        flexShrink: 0
                                                    }}>
                                                        YOU
                                                    </span>
                                                )}
                                            </div>
                                            <div style={{
                                                fontSize: '0.75rem',
                                                color: 'rgba(255, 255, 255, 0.6)',
                                                fontWeight: '500'
                                            }}>
                                                {games} game{games !== 1 ? 's' : ''} • {player.winRate.toFixed(0)}% win rate
                                            </div>
                                        </div>

                                        {/* Wins */}
                                        <div style={{
                                            textAlign: 'right',
                                            background: 'linear-gradient(135deg, rgba(255, 255, 255, 0.08), rgba(255, 255, 255, 0.02))',
                                            padding: '10px 16px',
                                            borderRadius: '10px',
                                            border: '1px solid rgba(255, 255, 255, 0.1)',
                                            minWidth: '70px',
                                            flexShrink: 0
                                        }}>
                                            <div style={{
                                                fontSize: '1.6rem',
                                                fontWeight: '800',
                                                background: 'linear-gradient(135deg, #ffd700 0%, #ffed4e 100%)',
                                                WebkitBackgroundClip: 'text',
                                                WebkitTextFillColor: 'transparent',
                                                lineHeight: 1
                                            }}>
                                                {wins}
                                            </div>
                                            <div style={{
                                                fontSize: '0.65rem',
                                                color: 'rgba(255, 255, 255, 0.5)',
                                                marginTop: '3px',
                                                textTransform: 'uppercase',
                                                letterSpacing: '0.5px',
                                                fontWeight: '600'
                                            }}>
                                                wins
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div >
            </div >
        </div >
    );
};
