import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";
import { getDatabase } from "firebase/database";

const firebaseConfig = {
    apiKey: "AIzaSyARupyYkAKX3YE7SE7eebXbJzC6x5GxcxM",
    authDomain: "yard-domino-d4b68.firebaseapp.com",
    projectId: "yard-domino-d4b68",
    storageBucket: "yard-domino-d4b68.firebasestorage.app",
    messagingSenderId: "462847888742",
    appId: "1:462847888742:web:bb56d5bf0fb5bbbb270ca7",
    measurementId: "G-PG2B7YHKD5",
    databaseURL: "https://yard-domino-d4b68-default-rtdb.firebaseio.com"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
export const rtdb = getDatabase(app);
