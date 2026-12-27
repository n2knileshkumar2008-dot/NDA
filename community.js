const config = {
  apiKey: "AIzaSyBS4RRKirnxJnMV00WM54C1XAu2tcJbWfI",
  authDomain: "nda-group.firebaseapp.com",
  projectId: "nda-group",
  appId: "1:937062801608:web:c53b9e3abc0611b05fc5fd"
};
import { syncChat } from './chat.js';
import { syncProgress } from './progress.js';
import { syncStudy, tabOpened } from './study.js';

const app = document.getElementById('app');
const tabs = document.getElementById('tabs');
function show(tab) {
  document.body.dataset.tab = tab;
  tabs.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.t === tab));
  const list = document.getElementById('list');
  tabOpened(tab);
  if (tab === 'chat' && list) list.scrollTop = list.scrollHeight;
}
function badge(tab, n) {
  const b = tabs.querySelector(`[data-t="${tab}"] i`);
  if (b) b.textContent = n;
}
tabs.addEventListener('click', e => { const t = e.target.closest('[data-t]')?.dataset.t; if (t) show(t); });
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const card = html => `<div class="card">${html}</div>`;
const person = (p, extra = '') => card(`<div class="row">${/^https:\/\//.test(p.avatarUrl) ? `<img src="${esc(p.avatarUrl)}" alt="" referrerpolicy="no-referrer">` : ''}<b>${esc(p.displayName)}</b></div>${extra}`);

let F, auth, db, user, isAdmin = false, member, request, members = [], pending = [];
let subs = [], listSub = null, loaded = {};

const ref = (...p) => F.doc(db, 'community', 'main', ...p);
const col = name => F.collection(db, 'community', 'main', name);
const fail = e => { app.innerHTML = card(`Dikkat aayi: ${esc(e.code || e.message)}<br><button data-a="reload">Dobara try karein</button><button class="alt" data-a="logout">Logout</button>`); };

function reset() {
  subs.forEach(u => u()); subs = [];
  if (listSub) listSub(); listSub = null;
  isAdmin = false; member = request = undefined; members = []; pending = []; loaded = {};
}

function draw() {
  const logout = '<button class="alt" data-a="logout">Logout</button>';
  const inside = user && loaded.member && loaded.request && (isAdmin || member?.status === 'approved');
  tabs.hidden = !inside;
  document.body.classList.toggle('in', !!inside);
  if (inside) {
    badge('members', isAdmin && pending.length || '');
    if (!document.body.dataset.tab) show('chat');
  }
  syncStudy(inside ? { F, db, user, isAdmin, members, badge } : null);
  syncProgress(inside ? { F, db, user, members } : null);
  syncChat(inside ? { F, db, user, isAdmin, members } : null);
  if (!user) { app.innerHTML = card('<b>Study together.</b><p class="mu">Private NDA study community. Join karne ke liye admin ki approval chahiye.</p><button data-a="login">Google se login karein</button><p class="mu">WhatsApp ke andar login na ho to link Chrome mein kholein.</p>'); return; }
  if (!loaded.member || !loaded.request) { app.innerHTML = card('Load ho raha hai…'); return; }
  const approved = member?.status === 'approved';
  if (!isAdmin && !approved) {
    let text;
    if (member?.status === 'removed') text = 'Aapko community se hata diya gaya hai.';
    else if (request?.status === 'pending') text = '⏳ Request bhej di gayi hai. Admin ki approval ka intezaar karein.';
    else if (request?.status === 'rejected') text = 'Aapki request manzoor nahi hui.<br><button data-a="join">Dobara request bhejein</button>';
    else text = 'Aap abhi member nahi hain.<br><button data-a="join">Join request bhejein</button>';
    app.innerHTML = card(text) + card(logout);
    return;
  }
  let html = card(`✅ Swagat hai! ${isAdmin ? '<b>(Admin)</b>' : ''}<br>${logout}`);
  if (isAdmin) {
    html += `<h3>Pending requests (${pending.length})</h3>` + pending.map(p => person(p, `<button data-a="approve" data-id="${esc(p.id)}">Approve</button><button class="alt" data-a="reject" data-id="${esc(p.id)}">Reject</button>`)).join('');
  }
  const active = members.filter(m => m.status === 'approved');
  html += `<h3>Members (${active.length})</h3>` + active.map(m => person(m, isAdmin && m.id !== user.uid ? `<button class="alt" data-a="remove" data-id="${esc(m.id)}">Hatayein</button>` : '')).join('');
  if (isAdmin) {
    const gone = members.filter(m => m.status === 'removed');
    if (gone.length) html += '<h3>Hataye gaye</h3>' + gone.map(m => person(m, `<button data-a="restore" data-id="${esc(m.id)}">Wapas lein</button>`)).join('');
  }
  app.innerHTML = html;
}

// Member list sirf approved member ya admin ke liye sunte hain
function watchList() {
  const allowed = isAdmin || member?.status === 'approved';
  if (allowed && !listSub) listSub = F.onSnapshot(col('members'), q => { members = q.docs.map(d => ({ ...d.data(), id: d.id })); draw(); }, () => { members = []; listSub = null; draw(); });
  if (!allowed && listSub) { listSub(); listSub = null; members = []; }
}

const profile = () => ({ displayName: (user.displayName || 'Friend').slice(0, 30), avatarUrl: (user.photoURL || '').slice(0, 500) });

async function onUser(u) {
  reset(); user = u; draw();
  if (!u) return;
  try {
    try { await F.getDoc(ref('adminCheck', 'me')); isAdmin = true; }
    catch (e) { if (e.code !== 'permission-denied') throw e; }
    if (user !== u) return;
    if (isAdmin && !(await F.getDoc(ref('members', u.uid))).exists())
      await F.setDoc(ref('members', u.uid), { ...profile(), role: 'admin', status: 'approved', joinedAt: F.serverTimestamp() });
    subs.push(F.onSnapshot(ref('members', u.uid), s => { member = s.data(); loaded.member = true; watchList(); draw(); }, fail));
    subs.push(F.onSnapshot(ref('joinRequests', u.uid), s => { request = s.data(); loaded.request = true; draw(); }, fail));
    if (isAdmin) subs.push(F.onSnapshot(F.query(col('joinRequests'), F.where('status', '==', 'pending')), q => { pending = q.docs.map(d => ({ ...d.data(), id: d.id })); draw(); }, fail));
  } catch (e) { fail(e); }
}

const review = status => ({ status, reviewedAt: F.serverTimestamp(), reviewedBy: user.uid });

app.addEventListener('click', async e => {
  const b = e.target.closest('[data-a]');
  if (!b) return;
  const { a, id } = b.dataset;
  b.disabled = true;
  try {
    if (a === 'reload') location.reload();
    if (a === 'login') await F.signInWithPopup(auth, new F.GoogleAuthProvider());
    if (a === 'logout') await F.signOut(auth);
    if (a === 'join') await F.setDoc(ref('joinRequests', user.uid), { ...profile(), status: 'pending', requestedAt: F.serverTimestamp() });
    if (a === 'approve') {
      const p = pending.find(x => x.id === id);
      if (p) {
        const batch = F.writeBatch(db);
        batch.set(ref('members', id), { displayName: p.displayName, avatarUrl: p.avatarUrl, role: 'member', status: 'approved', joinedAt: F.serverTimestamp() });
        batch.update(ref('joinRequests', id), review('approved'));
        await batch.commit();
      }
    }
    if (a === 'reject') await F.updateDoc(ref('joinRequests', id), review('rejected'));
    if (a === 'remove' && confirm('Is member ko hatayein?')) await F.updateDoc(ref('members', id), { status: 'removed' });
    if (a === 'restore') await F.updateDoc(ref('members', id), { status: 'approved' });
  } catch (err) { alert('Nahi ho paya: ' + (err.code || err.message)); }
  b.disabled = false;
});

try {
  const [A, B, C] = await Promise.all(['app', 'auth', 'firestore'].map(n => import(`https://www.gstatic.com/firebasejs/10.12.2/firebase-${n}.js`)));
  F = { ...A, ...B, ...C };
  const fb = F.initializeApp(config);
  auth = F.getAuth(fb); db = F.getFirestore(fb);
  F.onAuthStateChanged(auth, onUser);
} catch (e) { app.innerHTML = card('Internet chahiye. Online hokar page reload karein.'); }
