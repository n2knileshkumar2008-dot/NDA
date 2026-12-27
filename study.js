// Doubt forum, admin notices aur study links
const boxes = { doubts: document.getElementById('doubts'), notices: document.getElementById('notices') };
const SUBJECTS = ['Mathematics','English','Physics','Chemistry','General Science','History','Geography','Polity','Current Affairs','Other'];
const CATS = ['Maths','English','GAT','PYQ','Mock test','Official notice'];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const opts = a => a.map(x => `<option>${x}</option>`).join('');
const $ = id => document.getElementById(id);
const time = t => t ? t.toDate().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '';
const millis = t => t?.toMillis?.() || 0;
const SEEN = 'nda-notice-seen';
const seen = () => { try { return +localStorage.getItem(SEEN) || 0; } catch (e) { return 0; } };

let ctx = null, unsubs = [], replyUnsub = null;
let doubts = [], notices = [], links = [], replies = [], openId = '', subject = '', status = '';

const col = (...p) => ctx.F.collection(ctx.db, 'community', 'main', ...p);
const ref = (...p) => ctx.F.doc(ctx.db, 'community', 'main', ...p);
const nameOf = uid => ctx.members.find(m => m.id === uid)?.displayName || 'Member';
const link = url => { try { const u = new URL(url); return u.protocol === 'https:' ? `<a href="${esc(u.href)}" target="_blank" rel="noopener noreferrer">Open link (${esc(u.hostname)})</a>` : ''; } catch (e) { return ''; } };
const oops = e => alert('Could not do that: ' + (e.code || e.message));
const input = (id, ph, max, extra = '') => `<input id="${id}" placeholder="${ph}" aria-label="${ph}" maxlength="${max}" ${extra}>`;
const area = (id, ph, max, extra = '') => `<textarea id="${id}" placeholder="${ph}" aria-label="${ph}" maxlength="${max}" rows="3" ${extra}></textarea>`;

export function syncStudy(next) {
  if (!next) { stop(); return; }
  const first = !ctx || ctx.user.uid !== next.user.uid;
  if (first) stop();
  ctx = next;
  if (first) { build(); listen(); }
  drawDoubts(); drawNotices();
}

function stop() {
  unsubs.forEach(u => u()); unsubs = [];
  if (replyUnsub) replyUnsub(); replyUnsub = null;
  ctx = null; $('pin').innerHTML = ''; doubts = []; notices = []; links = []; replies = []; openId = subject = status = '';
  for (const b of Object.values(boxes)) { b.hidden = true; b.innerHTML = ''; }
}

function build() {
  boxes.doubts.hidden = boxes.notices.hidden = false;
  boxes.doubts.innerHTML = `<h3>Doubts</h3>
    <div id="doubt-home">
      <details class="card" id="ask"><summary>➕ Ask a new doubt</summary><form id="f-doubt">
        <select id="d-subject" aria-label="Subject">${opts(SUBJECTS)}</select>
        ${input('d-title', 'Your doubt in one line', 120, 'required')}
        ${area('d-body', 'The question and what you tried', 1500, 'required')}
        <button>Ask</button></form></details>
      <select id="filter-subject" aria-label="Subject filter"><option value="">All subjects</option>${opts(SUBJECTS)}</select>
      <select id="filter-status" aria-label="Status filter"><option value="">All</option><option value="open">Unsolved</option><option value="solved">Solved</option></select>
      <div id="doubt-list"></div>
    </div>
    <div id="doubt-view" hidden>
      <button class="alt" data-q="back">← All doubts</button>
      <div id="doubt-head"></div><div id="reply-list"></div>
      <form id="f-reply">${area('r-text', 'Write an answer with reasoning', 1000, 'required')}<button>Send answer</button></form>
    </div>`;
  const admin = ctx.isAdmin;
  boxes.notices.innerHTML = `<h3>Notices</h3>${admin ? `<details class="card"><summary>➕ New notice (admin)</summary><form id="f-notice">
      ${input('n-title', 'Title', 120, 'required')}${area('n-body', 'Details', 1500, 'required')}${input('n-link', 'Link (https, optional)', 400, 'type="url"')}
      <label><input type="checkbox" id="n-pin"> Pin to top</label><br><button>Post</button></form></details>` : ''}<div id="notice-list"></div>
    <h3>Study links</h3>${admin ? `<details class="card"><summary>➕ New link (admin)</summary><form id="f-link">
      <select id="l-cat" aria-label="Category">${opts(CATS)}</select>${input('l-title', 'Name', 120, 'required')}${input('l-url', 'https://...', 400, 'type="url" required')}${input('l-desc', 'Short description', 200)}<button>Add</button></form></details>` : ''}<div id="link-list"></div>`;
}

function listen() {
  const F = ctx.F;
  const watch = (q, set, el) => unsubs.push(F.onSnapshot(q, s => set(s.docs.map(d => ({ ...d.data({ serverTimestamps: 'estimate' }), id: d.id }))),
    e => { const x = $(el); if (x) x.textContent = 'Could not load: ' + e.code; }));
  watch(F.query(col('doubts'), F.orderBy('createdAt', 'desc'), F.limit(100)), v => { doubts = v; drawDoubts(); }, 'doubt-list');
  watch(F.query(col('announcements'), F.orderBy('createdAt', 'desc'), F.limit(30)), v => { notices = v; drawNotices(); }, 'notice-list');
  watch(col('resources'), v => { links = v; drawNotices(); }, 'link-list');
}

const badge = d => d.status === 'solved' ? '✅ Solved' : '❓ Unsolved';
const owns = d => ctx.isAdmin || d.authorId === ctx.user.uid;

function drawDoubts() {
  if (!ctx || !$('doubt-list')) return;
  ctx.badge('doubts', doubts.filter(d => d.status === 'open').length || '');
  $('doubt-list').innerHTML = doubts.filter(d => (!subject || d.subject === subject) && (!status || d.status === status))
    .map(d => `<button class="card item" data-q="open" data-id="${esc(d.id)}"><b>${esc(d.title)}</b><span class="mu">${esc(d.subject)} • ${esc(nameOf(d.authorId))} • ${time(d.createdAt)} • ${badge(d)}</span></button>`).join('') || '<p class="mu">No doubts found.</p>';
  const d = doubts.find(x => x.id === openId);
  if (openId && !d) closeDoubt();
  $('doubt-home').hidden = !!d; $('doubt-view').hidden = !d;
  if (!d) return;
  $('doubt-head').innerHTML = `<div class="card"><b>${esc(d.title)}</b><div class="mu">${esc(d.subject)} • ${esc(nameOf(d.authorId))} • ${badge(d)}</div><div class="body">${esc(d.body)}</div>${owns(d) ? `<button data-q="solve">${d.status === 'solved' ? 'Reopen' : 'Mark solved'}</button><button class="alt" data-q="delete">Delete doubt</button>` : ''}</div>`;
  $('reply-list').innerHTML = replies.map(r => `<div class="card"><b>${esc(nameOf(r.authorId))}</b> <span class="mu">${time(r.createdAt)}</span><div class="body">${esc(r.text)}</div>${owns(r) ? `<button class="alt" data-q="delreply" data-id="${esc(r.id)}">Delete</button>` : ''}</div>`).join('') || '<p class="mu">No answers yet.</p>';
}

function openDoubt(id) {
  closeDoubt(); openId = id;
  const F = ctx.F;
  replyUnsub = F.onSnapshot(F.query(col('doubts', id, 'replies'), F.orderBy('createdAt', 'asc'), F.limit(100)),
    s => { replies = s.docs.map(d => ({ ...d.data({ serverTimestamps: 'estimate' }), id: d.id })); drawDoubts(); }, oops);
  drawDoubts();
}

function closeDoubt() {
  if (replyUnsub) replyUnsub();
  replyUnsub = null; openId = ''; replies = [];
  if ($('r-text')) $('r-text').value = '';
}

function drawNotices() {
  if (!ctx || !$('notice-list')) return;
  const newest = Math.max(0, ...notices.map(n => millis(n.createdAt)));
  if (document.body.dataset.tab === 'notices' && newest > seen()) { try { localStorage.setItem(SEEN, newest); } catch (e) {} }
  ctx.badge('notices', notices.filter(n => millis(n.createdAt) > seen()).length || '');
  const top = notices.find(n => n.pinned) || notices[0];
  $('pin').innerHTML = top ? `<div class="card">📌 <b>${esc(top.title)}</b><div class="body">${esc(top.body)}</div></div>` : '';
  const del = (kind, id) => ctx.isAdmin ? `<button class="alt" data-q="${kind}" data-id="${esc(id)}">Remove</button>` : '';
  $('notice-list').innerHTML = [...notices].sort((a, b) => !!b.pinned - !!a.pinned).map(n => `<div class="card">${n.pinned ? '📌 ' : ''}<b>${esc(n.title)}</b> <span class="mu">${time(n.createdAt)}</span><div class="body">${esc(n.body)}</div>${link(n.link)}<div>${del('delnotice', n.id)}</div></div>`).join('') || '<p class="mu">No notices yet.</p>';
  $('link-list').innerHTML = CATS.map(c => {
    const a = links.filter(l => l.category === c);
    return a.length ? `<div class="card"><b>${c}</b>${a.map(l => `<p>${esc(l.title)}<br>${link(l.url)}${l.description ? `<br><span class="mu">${esc(l.description)}</span>` : ''}<br>${del('dellink', l.id)}</p>`).join('')}</div>` : '';
  }).join('') || '<p class="mu">No links yet.</p>';
}

export const tabOpened = tab => { if (tab === 'notices') drawNotices(); };

// Form bhejna; fail ho to likha hua text bacha rahe
document.addEventListener('submit', async e => {
  const form = e.target;
  if (!ctx || !['f-doubt', 'f-reply', 'f-notice', 'f-link'].includes(form.id)) return;
  e.preventDefault();
  const F = ctx.F, now = F.serverTimestamp(), v = id => $(id).value.trim(), button = form.querySelector('button');
  button.disabled = true;
  try {
    if (form.id === 'f-doubt' && v('d-title') && v('d-body')) {
      await F.addDoc(col('doubts'), { authorId: ctx.user.uid, subject: v('d-subject'), title: v('d-title'), body: v('d-body'), status: 'open', createdAt: now, updatedAt: now });
      form.reset(); $('ask').open = false;
    }
    if (form.id === 'f-reply' && v('r-text')) { await F.addDoc(col('doubts', openId, 'replies'), { authorId: ctx.user.uid, text: v('r-text'), createdAt: now }); form.reset(); }
    if (form.id === 'f-notice' && v('n-title') && v('n-body')) { await F.addDoc(col('announcements'), { title: v('n-title'), body: v('n-body'), link: v('n-link'), pinned: $('n-pin').checked, createdAt: now, createdBy: ctx.user.uid }); form.reset(); }
    if (form.id === 'f-link' && v('l-title')) {
      if (!v('l-url').startsWith('https://')) alert('The link must start with https://');
      else { await F.addDoc(col('resources'), { title: v('l-title'), category: v('l-cat'), url: v('l-url'), description: v('l-desc'), verifiedBy: ctx.user.uid, updatedAt: now }); form.reset(); }
    }
  } catch (err) { oops(err); }
  button.disabled = false;
});

document.addEventListener('change', e => {
  if (e.target.id === 'filter-subject') { subject = e.target.value; drawDoubts(); }
  if (e.target.id === 'filter-status') { status = e.target.value; drawDoubts(); }
});

document.addEventListener('click', async e => {
  const b = e.target.closest('[data-q]');
  if (!b || !ctx) return;
  const { q, id } = b.dataset, F = ctx.F;
  const sure = () => confirm('Delete this?');
  try {
    if (q === 'open') openDoubt(id);
    if (q === 'back') { closeDoubt(); drawDoubts(); }
    if (q === 'solve') { const d = doubts.find(x => x.id === openId); await F.updateDoc(ref('doubts', openId), { status: d.status === 'solved' ? 'open' : 'solved', updatedAt: F.serverTimestamp() }); }
    if (q === 'delete' && sure()) await F.deleteDoc(ref('doubts', openId));
    if (q === 'delreply' && sure()) await F.deleteDoc(ref('doubts', openId, 'replies', id));
    if (q === 'delnotice' && sure()) await F.deleteDoc(ref('announcements', id));
    if (q === 'dellink' && sure()) await F.deleteDoc(ref('resources', id));
  } catch (err) { oops(err); }
});
