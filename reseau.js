// Relie le jeu à Firebase. Ces réglages ne sont pas des mots de passe : ce sont les règles de la base qui la protègent.
import {initializeApp} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import {initializeAuth, indexedDBLocalPersistence, signInAnonymously} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import {getDatabase, ref, onValue, set, get, remove, onDisconnect, serverTimestamp, goOnline, goOffline} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-database.js';
import {creerReseau} from './connexion.js';
const app = initializeApp({"apiKey": "AIzaSyAG3MOaRzWeQing-g_mBtIQU8V090RHjUg", "authDomain": "ludo-du-quartier.firebaseapp.com", "databaseURL": "https://ludo-du-quartier-default-rtdb.europe-west1.firebasedatabase.app", "projectId": "ludo-du-quartier", "appId": "1:157946697788:web:46ee75b7e69cb4fe64cb39"});
export default {...creerReseau(
  {ref, onValue, set, get, remove, onDisconnect, serverTimestamp, goOnline, goOffline, signInAnonymously},
  {auth: initializeAuth(app, {persistence: indexedDBLocalPersistence}), db: getDatabase(app)}),
  codes: false}; // sur le web, on invite avec un lien
