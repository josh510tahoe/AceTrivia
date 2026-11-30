/**
 * Firebase client configuration for AceTrivia (Auth + Cloud Firestore).
 * Client web config values are public identifiers secured by Firestore Security Rules.
 */

import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  signInAnonymously,
  linkWithPopup,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  collection,
  query,
  orderBy,
  limit,
  runTransaction,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";

export const firebaseConfig = {
  apiKey: "AIzaSyDAg0Q6p8upifzOIIPWCzaK7oxbFiF3_kE",
  authDomain: "acetrivia.firebaseapp.com",
  projectId: "acetrivia",
  storageBucket: "acetrivia.firebasestorage.app",
  messagingSenderId: "100085794189",
  appId: "1:100085794189:web:eacbd4260a39a4dc0ae9c4",
  measurementId: "G-QZ02HZ5KRM"
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

export {
  signInWithPopup,
  signInWithRedirect,
  signInAnonymously,
  linkWithPopup,
  signOut,
  onAuthStateChanged,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  collection,
  query,
  orderBy,
  limit,
  runTransaction,
  serverTimestamp
};
