// Planner mein tick karte hi share kiya hua progress apne aap update.
// Sirf us phone par chalta hai jahan user ne share chalu kiya tha.
import { mine, SHARE_KEY } from './sync.js';
const get = () => { try { return localStorage.getItem(SHARE_KEY); } catch (e) { return null; } };
const config = {
  apiKey: "AIzaSyBS4RRKirnxJnMV00WM54C1XAu2tcJbWfI",
  authDomain: "nda-group.firebaseapp.com",
  projectId: "nda-group",
  appId: "1:937062801608:web:c53b9e3abc0611b05fc5fd"
};
if (get()) try {
  const [A, B, C] = await Promise.all(['app', 'auth', 'firestore'].map(n => import(`https://www.gstatic.com/firebasejs/10.12.2/firebase-${n}.js`)));
  const app = A.getApps().length ? A.getApp() : A.initializeApp(config);
  const auth = B.getAuth(app), db = C.getFirestore(app);
  let timer, user = null;
  const push = async () => {
    if (!user || get() !== user.uid) return;
    // updateDoc: share band ho chuka ho to naya record nahi banta
    try { await C.updateDoc(C.doc(db, 'community', 'main', 'progress', user.uid), { ...mine(), updatedAt: C.serverTimestamp() }); }
    catch (e) { console.warn('Community sync:', e.code); }
  };
  const later = () => { clearTimeout(timer); timer = setTimeout(push, 3000); };
  const before = window.cloudSync; // purana Group sync chalta rahe
  window.cloudSync = () => { before?.(); later(); };
  B.onAuthStateChanged(auth, u => { user = u; if (u) later(); });
} catch (e) { console.warn('Community sync offline', e); }
