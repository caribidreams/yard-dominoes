import { db } from '../firebase';
import { collection, doc, setDoc, updateDoc, increment, serverTimestamp, query, orderBy, limit, getDocs, where, deleteDoc, getDoc } from 'firebase/firestore';

export interface PlayerStats {
    displayName: string;
    photoURL: string;
    aiWins: number;
    aiGames: number;
    onlineWins: number;
    onlineGames: number;
    totalScore: number;
    lastUpdated: any;
}

export interface GameRecord {
    gameType: 'ai' | 'online';
    mode: '1v1' | '2v2';
    players: {
        id: string;
        name: string;
        score: number;
        isWinner: boolean;
    }[];
    targetScore: number;
    completedAt: any;
    duration?: number;
}

/**
 * Record a completed game and update player stats
 */
export async function recordGameResult(gameData: GameRecord): Promise<void> {
    try {
        // Create game record
        const gameRecordRef = doc(collection(db, 'gameRecords'));
        await setDoc(gameRecordRef, {
            ...gameData,
            completedAt: serverTimestamp()
        });

        // Import getUserProfile to fetch current photos
        const { getUserProfile } = await import('../services/userService');

        // Update stats for each player
        for (const player of gameData.players) {
            if (player.id) {
                // Try to get current photoURL from user profile
                let photoURL: string | undefined = undefined;
                try {
                    const profile = await getUserProfile(player.id);
                    if (profile?.photoURL) {
                        photoURL = profile.photoURL;
                    }
                } catch (error) {
                    console.warn(`Could not fetch profile for ${player.id}:`, error);
                }

                await updatePlayerStats(
                    player.id,
                    player.name,
                    gameData.gameType,
                    player.isWinner,
                    player.score,
                    photoURL // Pass current photoURL
                );
            }
        }
    } catch (error) {
        console.error('Error recording game result:', error);
        throw error;
    }
}

/**
 * Update player statistics
 */
export async function updatePlayerStats(
    userId: string,
    displayName: string,
    gameType: 'ai' | 'online',
    isWinner: boolean,
    score: number,
    photoURL?: string
): Promise<void> {
    try {
        const statsRef = doc(db, 'playerStats', userId);

        // Check if stats document exists
        const statsDoc = await getDoc(statsRef);

        if (statsDoc.exists()) {
            // Update existing stats
            const updates: any = {
                lastUpdated: serverTimestamp(),
                totalScore: increment(score)
            };

            // Update displayName if provided
            if (displayName) {
                updates.displayName = displayName;
            }

            // Update photoURL if provided (always update to get latest photo)
            if (photoURL !== undefined) {
                updates.photoURL = photoURL;
            }

            if (gameType === 'ai') {
                updates.aiGames = increment(1);
                if (isWinner) {
                    updates.aiWins = increment(1);
                }
            } else {
                updates.onlineGames = increment(1);
                if (isWinner) {
                    updates.onlineWins = increment(1);
                }
            }

            await updateDoc(statsRef, updates);
        } else {
            // Create new stats document
            const newStats: PlayerStats = {
                displayName,
                photoURL: photoURL || '',
                aiWins: gameType === 'ai' && isWinner ? 1 : 0,
                aiGames: gameType === 'ai' ? 1 : 0,
                onlineWins: gameType === 'online' && isWinner ? 1 : 0,
                onlineGames: gameType === 'online' ? 1 : 0,
                totalScore: score,
                lastUpdated: serverTimestamp()
            };

            await setDoc(statsRef, newStats);
        }
    } catch (error) {
        console.error('Error updating player stats:', error);
        throw error;
    }
}

/**
 * Get leaderboard data
 */
export async function getLeaderboard(
    gameType: 'ai' | 'online',
    limitCount: number = 10
): Promise<(PlayerStats & { id: string; winRate: number })[]> {
    try {
        const statsCollection = collection(db, 'playerStats');
        const orderByField = gameType === 'ai' ? 'aiWins' : 'onlineWins';

        const q = query(
            statsCollection,
            orderBy(orderByField, 'desc'),
            limit(limitCount)
        );

        const snapshot = await getDocs(q);

        return snapshot.docs.map(doc => {
            const data = doc.data() as PlayerStats;
            const games = gameType === 'ai' ? data.aiGames : data.onlineGames;
            const wins = gameType === 'ai' ? data.aiWins : data.onlineWins;
            const winRate = games > 0 ? (wins / games) * 100 : 0;

            return {
                id: doc.id,
                ...data,
                winRate
            };
        });
    } catch (error) {
        console.error('Error fetching leaderboard:', error);
        return [];
    }
}

/**
 * Clean up incomplete games older than 24 hours
 */
export async function cleanupIncompleteGames(): Promise<void> {
    try {
        const oneDayAgo = Date.now() - (24 * 60 * 60 * 1000);
        const gamesCollection = collection(db, 'gameRecords');

        // Query for old incomplete games
        // Note: This is a simplified version. In production, you'd want to mark games as incomplete
        // and query based on that status
        const q = query(
            gamesCollection,
            where('completedAt', '<', new Date(oneDayAgo)),
            limit(100)
        );

        const snapshot = await getDocs(q);

        // Delete old games
        const deletePromises = snapshot.docs.map(doc => deleteDoc(doc.ref));
        await Promise.all(deletePromises);

        console.log(`Cleaned up ${snapshot.size} old game records`);
    } catch (error) {
        console.error('Error cleaning up incomplete games:', error);
    }
}
