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

let F, auth, db, user, isAdmin = false, member, request, members = [], pending = [], adminOnly = false;
let subs = [], listSub = null, loaded = {};

const ref = (...p) => F.doc(db, 'community', 'main', ...p);
const col = name => F.collection(db, 'community', 'main', name);
const fail = e => { app.innerHTML = card(`Something went wrong: ${esc(e.code || e.message)}<br><button data-a="reload">Try again</button><button class="alt" data-a="logout">Logout</button>`); };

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
    if (!document.body.dataset.tab) show('members');
  }
  document.body.classList.toggle('muted', !!inside && !isAdmin && (adminOnly || member?.canChat === false));
  syncStudy(inside ? { F, db, user, isAdmin, members, badge } : null);
  syncProgress(inside ? { F, db, user, members } : null);
  syncChat(inside ? { F, db, user, isAdmin, members } : null);
  if (!user) { app.innerHTML = card('<b>Study together.</b><p class="mu">Private NDA study community. The admin must approve you before you can join.</p><button data-a="login">Sign in with Google</button><p class="mu">If sign-in fails inside WhatsApp, open the link in Chrome.</p>'); return; }
  if (!loaded.member || !loaded.request) { app.innerHTML = card('Loading…'); return; }
  const approved = member?.status === 'approved';
  if (!isAdmin && !approved) {
    let text;
    if (member?.status === 'removed') text = 'You were removed from the community.<br>' + (request?.status === 'pending' ? '⏳ Request sent. Please wait for the admin.' : '<button data-a="join">Send request again</button>');
    else if (request?.status === 'pending') text = '⏳ Request sent. Please wait for the admin to approve it.';
    else if (request?.status === 'rejected') text = 'Your request was not approved.<br><button data-a="join">Send request again</button>';
    else text = 'You are not a member yet.<br><button data-a="join">Send join request</button>';
    app.innerHTML = card(text) + card(logout);
    return;
  }
  let html = todayCard + `<h3>Hello, ${esc(user.displayName || 'friend')} 👋 ${isAdmin ? '(Admin)' : ''}</h3>` + `<div class="tiles">${[['chat','💬','Chat'],['doubts','❓','Doubts'],['notices','📢','Notices'],['progress','📊','Progress']].map(([t,i,n])=>`<button class="tile ${t}" data-a="go" data-id="${t}"><i>${i}</i>${n}</button>`).join('')}</div>`;
  html += '<p><a href="index.html#group">📈 Group progress board</a></p>';
  if (isAdmin) {
    html += '<button data-a="import">Add my group members</button>';
    html += `<button data-a="lock">${adminOnly ? 'Let members send messages' : 'Make chat admin-only'}</button>`;
    html += `<h3>Pending requests (${pending.length})</h3>` + pending.map(p => person(p, `<button data-a="approve" data-id="${esc(p.id)}">Approve</button><button class="alt" data-a="reject" data-id="${esc(p.id)}">Reject</button>`)).join('');
  }
  const active = members.filter(m => m.status === 'approved');
  html += `<h3>Members (${active.length})</h3>` + active.map(m => person(m, isAdmin && m.id !== user.uid ? `<button data-a="mute" data-id="${esc(m.id)}">${m.canChat === false ? 'Allow messages' : 'Stop messages'}</button><button class="alt" data-a="remove" data-id="${esc(m.id)}">Remove</button>` : '')).join('');
  if (isAdmin) {
    const gone = members.filter(m => m.status === 'removed');
    if (gone.length) html += '<h3>Removed members</h3>' + gone.map(m => person(m, `<button data-a="restore" data-id="${esc(m.id)}">Restore</button>`)).join('');
  }
  app.innerHTML = html + logout;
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
    let stopLock;
    subs.push(() => stopLock?.());
    subs.push(F.onSnapshot(ref('members', u.uid), s => {
      const ok = isAdmin || s.data()?.status === 'approved';
      if (ok && !stopLock) stopLock = F.onSnapshot(ref('settings', 'chat'), d => { adminOnly = !!d.data()?.adminOnly; draw(); }, () => { stopLock = null; });
      if (!ok && stopLock) { stopLock(); stopLock = null; }
    }, fail));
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
    if (a === 'go') show(id);
    if (a === 'import') {
      const gid = (await F.getDoc(F.doc(db, 'users', user.uid))).data()?.gid;
      const found = gid ? (await F.getDocs(F.collection(db, 'groups', gid, 'members'))).docs : [];
      const fresh = found.filter(d => !members.some(m => m.id === d.id));
      if (!fresh.length) alert('No new group members to add.');
      else if (confirm('Add ' + fresh.map(d => d.data().n).join(', ') + ' to the community?'))
        for (const d of fresh) await F.setDoc(ref('members', d.id), { displayName: String(d.data().n || 'Member').slice(0, 30), avatarUrl: '', role: 'member', status: 'approved', joinedAt: F.serverTimestamp() });
    }
    if (a === 'lock') await F.setDoc(ref('settings', 'chat'), { adminOnly: !adminOnly });
    if (a === 'mute') await F.updateDoc(ref('members', id), { canChat: members.find(m => m.id === id)?.canChat === false });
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
    if (a === 'remove' && confirm('Remove this member?')) await F.updateDoc(ref('members', id), { status: 'removed' });
    if (a === 'restore') await F.updateDoc(ref('members', id), { status: 'approved' });
  } catch (err) { alert('Could not do that: ' + (err.code || err.message)); }
  b.disabled = false;
});

try {
  const [A, B, C] = await Promise.all(['app', 'auth', 'firestore'].map(n => import(`https://www.gstatic.com/firebasejs/10.12.2/firebase-${n}.js`)));
  F = { ...A, ...B, ...C };
  const fb = F.initializeApp(config);
  auth = F.getAuth(fb); db = F.getFirestore(fb);
  F.onAuthStateChanged(auth, onUser);
} catch (e) { app.innerHTML = card('You are offline. Connect to the internet and reload.'); }

// Today's target from the planner, plus study streak
let todayCard = '';
(async () => {
  try {
    const { mine, iso } = await import('./sync.js');
    const D = JSON.parse((await (await fetch('index.html')).text()).match(/const D=(\{.*?\}),KEY=/s)[1]);
    const now = iso(new Date()), i = Math.max(0, D.plan.findIndex(p => p[0] === now)), p = D.plan[i];
    const days = mine().days, d = new Date();
    if (!days[iso(d)]) d.setDate(d.getDate() - 1);
    let streak = 0;
    while (days[iso(d)]) { streak++; d.setDate(d.getDate() - 1); }
    todayCard = card(`<b>🔥 ${streak}-day streak</b><p><b>${p[0] === now ? "Today's target" : 'Day ' + (i + 1) + ' (' + p[0] + ')'}</b></p>📐 ${esc(p[2])}<br>📖 ${esc(p[3])}<br>🌍 ${esc(p[4])}`);
    if (user) draw();
  } catch (e) { console.warn('Today card:', e); }
})();
