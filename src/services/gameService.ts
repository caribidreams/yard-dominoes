import { db, rtdb } from '../firebase';
import {
    doc,
    setDoc,
    updateDoc,
    deleteDoc,
    onSnapshot,
    getDoc,
    collection,
    query,
    where,
    getDocs,
    orderBy,
    limit,
    enableNetwork,
    disableNetwork
} from 'firebase/firestore';
import {
    ref,
    set,
    onValue,
    update,
    get,
    off
} from 'firebase/database';
import type { GameState } from '../game/types';
import { initializeGame } from '../game/logic';

export interface OnlineGame {
    id: string;
    hostId: string;
    hostName: string;
    guestId: string | null;
    guestName: string | null;
    status: 'waiting' | 'playing' | 'finished';
    createdAt: number;
    gameState: GameState | null;
    hostLastSeen?: number;
    guestLastSeen?: number;
    settings: {
        timeLimit: number | null;
        targetScore: number;
        gameMode: '1v1' | '2v2';
    };
    slotConfig: ('host' | 'guest' | 'bot' | 'open')[];
}

// Generate a random 6-character code
const generateGameId = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // No I, O, 0, 1 to avoid confusion
    let result = '';
    for (let i = 0; i < 6; i++) {
        result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
};

export const forceReconnect = async () => {
    console.log("Forcing Firestore reconnect...");
    try {
        await disableNetwork(db);
        console.log("Network disabled.");
        await new Promise(resolve => setTimeout(resolve, 1000));
        await enableNetwork(db);
        console.log("Network enabled.");
        return "Reconnect sequence completed";
    } catch (e: any) {
        console.error("Reconnect failed:", e);
        return `Reconnect failed: ${e.message}`;
    }
};

// Update player presence (heartbeat)
export const updatePresence = async (gameId: string, isHost: boolean): Promise<void> => {
    // Update in RTDB for active game presence
    const gameRef = ref(rtdb, `games/${gameId}`);
    const timestamp = Date.now();

    try {
        await update(gameRef, {
            [isHost ? 'hostLastSeen' : 'guestLastSeen']: timestamp
        });
    } catch (e) {
        console.error("Error updating presence in RTDB:", e);
    }
};

export const createOnlineGame = async (hostId: string, hostName: string, settings: { timeLimit: number | null, targetScore: number, gameMode: '1v1' | '2v2' }): Promise<string> => {
    console.log("createOnlineGame service called", { hostId, hostName, settings });
    const gameId = generateGameId();
    console.log("Generated Game ID:", gameId);

    const now = Date.now();

    // Initialize slot config based on game mode
    let slotConfig: ('host' | 'guest' | 'bot' | 'open')[];
    if (settings.gameMode === '1v1') {
        slotConfig = ['host', 'open', 'open', 'open']; // Only 2 slots used effectively, but keep 4 for consistency
    } else {
        slotConfig = ['host', 'open', 'open', 'open']; // Default 2v2 setup
    }

    const newGame: OnlineGame = {
        id: gameId,
        hostId,
        hostName,
        guestId: null,
        guestName: null,
        status: 'waiting',
        createdAt: now,
        gameState: null, // Game state initialized when guest joins
        hostLastSeen: now,
        settings,
        slotConfig
    };

    console.log("Attempting to write to Firestore and RTDB...", newGame);
    try {
        // 1. Write to Firestore (for Lobby listing)
        const gameRef = doc(db, 'games', gameId);
        await setDoc(gameRef, newGame);
        console.log("Firestore write successful (Lobby)");

        // 2. Write to RTDB (for Game State)
        const rtdbRef = ref(rtdb, `games/${gameId}`);
        await set(rtdbRef, newGame);
        console.log("RTDB write successful (Game State)");

        return gameId;
    } catch (e) {
        console.error("Game creation failed:", e);
        throw e;
    }
};

export const updateSlotConfig = async (gameId: string, newConfig: ('host' | 'guest' | 'bot' | 'open')[]) => {
    const gameRef = ref(rtdb, `games/${gameId}`);
    try {
        await update(gameRef, { slotConfig: newConfig });
    } catch (e) {
        console.error("Error updating slot config:", e);
        throw e;
    }
};

export const startGame = async (gameId: string, gameData: OnlineGame) => {
    // Initialize game state based on slot config
    const targetScore = gameData.settings?.targetScore || 100;
    const gameMode = gameData.settings?.gameMode || '1v1';

    // Construct player names array based on slot config
    const playerNames: string[] = [];

    // Slot 0 is always Host
    playerNames.push(gameData.hostName);

    // Slot 1
    if (gameData.slotConfig[1] === 'guest') playerNames.push(gameData.guestName || 'Guest');
    else if (gameData.slotConfig[1] === 'bot') playerNames.push('Bot 1');
    else playerNames.push('Player 2'); // Should not happen if started

    // Slot 2
    if (gameMode === '2v2') {
        if (gameData.slotConfig[2] === 'guest') playerNames.push(gameData.guestName || 'Guest');
        else if (gameData.slotConfig[2] === 'bot') playerNames.push('Bot 2');
        else playerNames.push('Player 3');
    }

    // Slot 3
    if (gameMode === '2v2') {
        if (gameData.slotConfig[3] === 'guest') playerNames.push(gameData.guestName || 'Guest');
        else if (gameData.slotConfig[3] === 'bot') playerNames.push('Bot 3');
        else playerNames.push('Player 4');
    }

    const initialGameState = initializeGame(gameMode, playerNames, targetScore);
    const serializedState = serializeGameState(initialGameState);

    // Update RTDB
    const rtdbRef = ref(rtdb, `games/${gameId}`);
    await update(rtdbRef, {
        status: 'playing',
        gameState: serializedState
    });

    // Update Firestore
    const gameDocRef = doc(db, 'games', gameId);
    await updateDoc(gameDocRef, {
        status: 'playing'
    });
};

export const runDiagnostics = async (log: (msg: string) => void) => {
    log("--- Starting Diagnostics ---");
    log(`Time: ${new Date().toISOString()}`);
    log(`Navigator.onLine: ${navigator.onLine}`);

    // 1. Test RTDB
    log("Step 1: Testing Realtime Database...");
    try {
        const start = Date.now();
        const testRef = ref(rtdb, '.info/connected');
        const snapshot = await get(testRef);
        log(`RTDB Connection: ${snapshot.val()} (${Date.now() - start}ms)`);
    } catch (e: any) {
        log(`RTDB Test: FAILED - ${e.message}`);
    }

    // 2. Test Firestore Read
    log("Step 2: Testing Firestore Read...");
    try {
        const start = Date.now();
        const testRef = doc(db, 'connection_test', 'ping');
        await getDoc(testRef);
        log(`Firestore Read: OK (${Date.now() - start}ms)`);
    } catch (e: any) {
        log(`Firestore Read: FAILED - ${e.message}`);
    }

    log("--- Diagnostics Complete ---");
};

export const testConnection = async (): Promise<string> => {
    return "Please use 'Run Diagnostics' button";
};

// Helper to convert Tuple [1, 2] -> Object {l:1, r:2} for Firestore/RTDB
const serializeDomino = (d: [number, number]): { l: number, r: number } => ({ l: d[0], r: d[1] });
const deserializeDomino = (d: { l: number, r: number }): [number, number] => [d.l, d.r];

// Recursively remove undefined values from an object
const removeUndefined = (obj: any): any => {
    if (obj === null || typeof obj !== 'object') {
        return obj;
    }

    if (Array.isArray(obj)) {
        return obj.map(removeUndefined);
    }

    const cleaned: any = {};
    for (const [key, value] of Object.entries(obj)) {
        if (value !== undefined) {
            cleaned[key] = removeUndefined(value);
        }
    }
    return cleaned;
};

const serializeGameState = (state: GameState): any => {
    const serialized = {
        ...state,
        players: state.players.map(p => ({
            ...p,
            hand: p.hand.map(serializeDomino)
        })),
        board: state.board.map(serializeDomino),
        deck: state.deck.map(serializeDomino)
    };

    // Remove undefined values recursively
    return removeUndefined(serialized);
};

const deserializeGameState = (data: any): GameState => {
    if (!data) return null as any;

    return {
        ...data,
        players: (data.players || []).map((p: any) => ({
            ...p,
            hand: (p.hand || []).map(deserializeDomino)
        })),
        board: (data.board || []).map(deserializeDomino),
        deck: (data.deck || []).map(deserializeDomino)
    };
};

export const joinOnlineGame = async (gameId: string, guestId: string, guestName: string): Promise<void> => {
    // Check if game exists in Firestore (Lobby)
    const gameDocRef = doc(db, 'games', gameId);
    const gameSnap = await getDoc(gameDocRef);

    if (!gameSnap.exists()) {
        throw new Error("Game not found");
    }

    const gameData = gameSnap.data() as OnlineGame;

    // Allow host to re-enter their own game
    if (gameData.hostId === guestId) {
        await updatePresence(gameId, true);
        return;
    }

    // Allow previously joined guest to rejoin in-progress games
    // Check if user was previously a guest (matches guestId)
    // For 2v2 games, we might need to check RTDB gameState for multiple guests,
    // but for now checking guestId is sufficient for the primary guest
    const isPreviouslyJoinedGuest = gameData.guestId === guestId;
    
    if (gameData.status !== 'waiting') {
        if (isPreviouslyJoinedGuest) {
            // Previously joined guest can rejoin - just update presence
            await updatePresence(gameId, false);
            return;
        } else {
            throw new Error("Game is already in progress or finished");
        }
    }

    // Find first open slot
    const slotConfig = gameData.slotConfig || ['host', 'open', 'open', 'open'];
    const openSlotIndex = slotConfig.findIndex(slot => slot === 'open');

    if (openSlotIndex === -1) {
        throw new Error("Game is full");
    }

    // Update slot config
    const newSlotConfig = [...slotConfig];
    newSlotConfig[openSlotIndex] = 'guest';

    const now = Date.now();

    // 1. Update RTDB (Game State - Source of Truth for Gameplay)
    const rtdbRef = ref(rtdb, `games/${gameId}`);
    await update(rtdbRef, {
        guestId,
        guestName,
        guestLastSeen: now,
        slotConfig: newSlotConfig
    });

    // 2. Update Firestore (Lobby Status)
    await updateDoc(gameDocRef, {
        guestId,
        guestName,
        guestLastSeen: now,
        slotConfig: newSlotConfig
    });
};

export const subscribeToGame = (gameId: string, callback: (game: OnlineGame | null) => void) => {
    console.log('Setting up RTDB game subscription for:', gameId);
    const gameRef = ref(rtdb, `games/${gameId}`);

    const unsubscribe = onValue(gameRef, (snapshot) => {
        const data = snapshot.val();

        if (data) {
            // console.log('RTDB update received');
            const game: OnlineGame = {
                ...data,
                gameState: data.gameState ? deserializeGameState(data.gameState) : null
            };
            callback(game);
        } else {
            console.warn('Game not found in RTDB');
            callback(null);
        }
    }, (error) => {
        console.error('RTDB subscription error:', error);
    });

    return () => off(gameRef, 'value', unsubscribe);
};

export const updateGameState = async (gameId: string, newState: GameState) => {
    const gameRef = ref(rtdb, `games/${gameId}`);

    // Serialize and clean the game state
    const serializedState = serializeGameState(newState);

    try {
        const updates: any = {
            gameState: serializedState
        };

        // Update status to finished if game is over
        if (newState.isGameOver) {
            updates.status = 'finished';

            // Also update Firestore so it leaves the active list
            const fsRef = doc(db, 'games', gameId);
            updateDoc(fsRef, { status: 'finished' }).catch(console.error);
        }

        await update(gameRef, updates);
        // console.log('Game state updated in RTDB');
    } catch (error: any) {
        console.error('Error updating game state in RTDB:', error);
        throw error;
    }
};

// Get active games (waiting for players) - Still uses Firestore for Querying
export const getActiveGames = async (limitCount: number = 20): Promise<OnlineGame[]> => {
    try {
        const q = query(
            collection(db, 'games'),
            where('status', '==', 'waiting'),
            orderBy('createdAt', 'desc'),
            limit(limitCount)
        );
        const querySnapshot = await getDocs(q);
        return querySnapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data()
        } as OnlineGame));
    } catch (error) {
        console.error("Error fetching active games:", error);
        return [];
    }
};

// Get games in progress - Still uses Firestore for Querying
export const getGamesInProgress = async (limitCount: number = 20): Promise<OnlineGame[]> => {
    try {
        const q = query(
            collection(db, 'games'),
            where('status', '==', 'playing'),
            orderBy('createdAt', 'desc'),
            limit(limitCount)
        );
        const querySnapshot = await getDocs(q);
        return querySnapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data()
        } as OnlineGame));
    } catch (error) {
        console.error("Error fetching games in progress:", error);
        return [];
    }
};

// Subscribe to active games list - Still uses Firestore
export const subscribeToActiveGames = (callback: (games: OnlineGame[]) => void) => {
    const waitingQuery = query(
        collection(db, 'games'),
        where('status', '==', 'waiting')
    );

    const playingQuery = query(
        collection(db, 'games'),
        where('status', '==', 'playing')
    );

    let waitingGames: OnlineGame[] = [];
    let playingGames: OnlineGame[] = [];

    const updateCallback = () => {
        const allGames = [...waitingGames, ...playingGames]
            .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
            .slice(0, 20);
        callback(allGames);
    };

    const unsubscribeWaiting = onSnapshot(waitingQuery, (snapshot) => {
        waitingGames = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as OnlineGame));
        updateCallback();
    });

    const unsubscribePlaying = onSnapshot(playingQuery, (snapshot) => {
        playingGames = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as OnlineGame));
        updateCallback();
    });

    return () => {
        unsubscribeWaiting();
        unsubscribePlaying();
    };
};

// Delete a game (only by the host)
export const deleteGame = async (gameId: string, userId: string): Promise<void> => {
    // Delete from Firestore
    const gameRef = doc(db, 'games', gameId);
    const gameSnap = await getDoc(gameRef);

    if (gameSnap.exists()) {
        const gameData = gameSnap.data() as OnlineGame;
        if (gameData.hostId === userId) {
            await deleteDoc(gameRef);
        }
    }

    // Delete from RTDB
    const rtdbRef = ref(rtdb, `games/${gameId}`);
    const snapshot = await get(rtdbRef);
    if (snapshot.exists()) {
        const data = snapshot.val();
        if (data.hostId === userId) {
            await set(rtdbRef, null); // Delete node
        }
    }
};
