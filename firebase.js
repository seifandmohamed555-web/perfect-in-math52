/**
 * ============================================================
 *  Perfect in Math — Firebase Initialization (firebase.js)
 *  Single place to initialize Firebase and export services.
 * ============================================================
 */

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore, initializeFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { getStorage }     from "https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js";
import { getAuth }        from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

const firebaseConfig = {
  apiKey           : "AIzaSyBY2n0h2Aco9P1liq5Pf_PgsCTMOaJT6zE",
  authDomain       : "perfect-in-math-b63c2.firebaseapp.com",
  projectId        : "perfect-in-math-b63c2",
  storageBucket    : "perfect-in-math-b63c2.firebasestorage.app",
  messagingSenderId: "557435319346",
  appId            : "1:557435319346:web:f898e027971289fd3ab82b",
  measurementId    : "G-7SWWW136JL"
};

const app  = initializeApp(firebaseConfig);
const db   = initializeFirestore(app, {
  experimentalForceLongPolling: true, // Forces stable connection on slow networks
});
const storage = getStorage(app);
const auth = getAuth(app);


export { app, db, storage, auth };
