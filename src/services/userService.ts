import { db, storage, auth } from '../firebase';
import { doc, getDoc, setDoc, collection, query, where, getDocs } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { updateProfile } from 'firebase/auth';

export interface UserProfile {
    uid: string;
    username: string;
    photoURL: string | null;
    createdAt: number;
}

export const checkUsernameAvailability = async (username: string): Promise<boolean> => {
    const q = query(collection(db, "users"), where("username", "==", username));
    const querySnapshot = await getDocs(q);
    return querySnapshot.empty;
};

export const saveUserProfile = async (uid: string, username: string, photoBlob: Blob | null): Promise<void> => {
    let photoURL = null;

    // 1. Try Image Upload (might fail due to CORS)
    if (photoBlob) {
        try {
            const storageRef = ref(storage, `profile_photos/${uid}`);
            await uploadBytes(storageRef, photoBlob);
            photoURL = await getDownloadURL(storageRef);
        } catch (error) {
            console.warn("Image upload failed (likely CORS or permissions). Proceeding without photo.", error);
            // Continue without photo
        }
    }

    // 2. Try Firestore Save (might fail if offline)
    try {
        await setDoc(doc(db, "users", uid), {
            uid,
            username,
            photoURL,
            createdAt: Date.now()
        });
    } catch (error) {
        console.warn("Firestore save failed (offline or permissions). Proceeding with Auth update.", error);
    }

    // 3. Update Auth Profile (Critical for session)
    if (auth.currentUser) {
        await updateProfile(auth.currentUser, {
            displayName: username,
            photoURL: photoURL || auth.currentUser.photoURL
        });
    }

    // 4. Update Local Cache
    const newProfile: UserProfile = {
        uid,
        username,
        photoURL,
        createdAt: Date.now()
    };
    localStorage.setItem(`user_profile_${uid}`, JSON.stringify(newProfile));
};

export const getCachedUserProfile = (uid: string): UserProfile | null => {
    try {
        const cached = localStorage.getItem(`user_profile_${uid}`);
        if (cached) {
            return JSON.parse(cached);
        }
    } catch (e) {
        console.error("Error reading cached profile", e);
    }
    return null;
};

export const getUserProfile = async (uid: string): Promise<UserProfile | null> => {
    console.log("getUserProfile called for:", uid);

    // Check cache first (optional, but good for double safety if called elsewhere)
    const cached = getCachedUserProfile(uid);
    if (cached) {
        console.log("Returning cached profile");
        return cached;
    }

    try {
        const docRef = doc(db, "users", uid);
        const docSnap = await getDoc(docRef);
        console.log("getUserProfile result exists:", docSnap.exists());

        if (docSnap.exists()) {
            const profile = docSnap.data() as UserProfile;
            // Update cache
            localStorage.setItem(`user_profile_${uid}`, JSON.stringify(profile));
            return profile;
        } else {
            return null;
        }
    } catch (error) {
        console.error("getUserProfile error:", error);
        throw error;
    }
};

export interface GameSettings {
    timeLimit: number | null;
    aiDifficulty: string;
    autoSort: boolean;
    targetScore: number;
    soundEnabled: boolean;
}

export const saveUserSettings = async (uid: string, settings: GameSettings): Promise<void> => {
    try {
        // Save to Firestore
        await setDoc(doc(db, "user_settings", uid), {
            ...settings,
            updatedAt: Date.now()
        }, { merge: true });

        // Update local cache
        localStorage.setItem(`user_settings_${uid}`, JSON.stringify(settings));
    } catch (error) {
        console.error("Error saving user settings:", error);
        // Still save to localStorage as fallback
        localStorage.setItem(`user_settings_${uid}`, JSON.stringify(settings));
        throw error;
    }
};

export const getUserSettings = async (uid: string): Promise<GameSettings | null> => {
    // Check cache first
    try {
        const cached = localStorage.getItem(`user_settings_${uid}`);
        if (cached) {
            return JSON.parse(cached);
        }
    } catch (e) {
        console.error("Error reading cached settings", e);
    }

    try {
        const docRef = doc(db, "user_settings", uid);
        const docSnap = await getDoc(docRef);

        if (docSnap.exists()) {
            const settings = docSnap.data() as GameSettings;
            // Update cache
            localStorage.setItem(`user_settings_${uid}`, JSON.stringify(settings));
            return settings;
        } else {
            // Return default settings if none exist
            const defaultSettings: GameSettings = {
                timeLimit: null,
                aiDifficulty: 'Medium',
                autoSort: false,
                targetScore: 120,
                soundEnabled: true
            };
            return defaultSettings;
        }
    } catch (error) {
        console.error("Error loading user settings:", error);
        // Return default settings on error
        const defaultSettings: GameSettings = {
            timeLimit: null,
            aiDifficulty: 'Medium',
            autoSort: false,
            targetScore: 120,
            soundEnabled: true
        };
        return defaultSettings;
    }
};
