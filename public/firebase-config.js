/**
 * Firebase configuration hook for AceTrivia.
 *
 * Replace the placeholder strings below with the web app config from
 * Firebase Console -> Project Settings -> Your apps -> SDK setup and configuration.
 *
 * Until real credentials are provided, AceTrivia automatically runs in Local Mode
 * using the built-in Hello World champion dataset and browser localStorage.
 */

export const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "your-firebase-project-id.firebaseapp.com",
  projectId: "your-firebase-project-id",
  storageBucket: "your-firebase-project-id.firebasestorage.app",
  messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
  appId: "YOUR_APP_ID"
};

export function isFirebaseConfigured() {
  return (
    Boolean(firebaseConfig.apiKey) &&
    !firebaseConfig.apiKey.startsWith("YOUR_") &&
    Boolean(firebaseConfig.projectId) &&
    firebaseConfig.projectId !== "your-firebase-project-id"
  );
}

/**
 * Lazily initializes Firebase App & Cloud Firestore only when configured.
 * Returns { mode: "firebase", app, db } or { mode: "local", app: null, db: null }.
 */
export async function initFirebase() {
  if (!isFirebaseConfigured()) {
    return { mode: "local", app: null, db: null };
  }

  try {
    const [{ initializeApp }, { getFirestore }] = await Promise.all([
      import("https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js")
    ]);

    const app = initializeApp(firebaseConfig);
    const db = getFirestore(app);
    return { mode: "firebase", app, db };
  } catch (error) {
    console.warn("AceTrivia: Falling back to local mode:", error);
    return { mode: "local", app: null, db: null };
  }
}
