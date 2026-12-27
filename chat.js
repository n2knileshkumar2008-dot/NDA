const box = document.getElementById('chat');
const EMOJI = ['👍', '❤️', '✅', '🙏'];
const PAGE = 30;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let ctx = null, unsub = null, unsubReports = null, msgs = [], reports = [];
let size = PAGE, selected = null, replyTo = '', editing = '', lastId = '';
const $ = id => document.getElementById(id);
const col = name => ctx.F.collection(ctx.db, 'community', 'main', name);
const ref = (name, id) => ctx.F.doc(ctx.db, 'community', 'main', name, id);
const nameOf = uid => ctx.members.find(m => m.id === uid)?.displayName || 'Member';
const time = t => t ? t.toDate().toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '';
const short = s => s.length > 60 ? s.slice(0, 60) + '…' : s;

export function syncChat(next) {
  if (!next) { stop(); return; }
  const first = !ctx || ctx.user.uid !== next.user.uid;
  if (first) stop();
  ctx = next;
  if (first) {
    box.innerHTML = '<h3>Group Chat</h3><div id="reports"></div><button class="alt" data-c="older" id="older">Purane messages</button><div id="list"></div><div id="mode" class="mu"></div><form id="send"><textarea id="text" maxlength="1000" rows="2" placeholder="Message likhein" aria-label="Message"></textarea><button>Bhejein</button></form>';
    box.hidden = false;
    listen();
    if (ctx.isAdmin) unsubReports = ctx.F.onSnapshot(col('reports'), q => { reports = q.docs.map(d => ({ ...d.data(), id: d.id })); drawReports(); });
  }
  draw(); drawReports();
}

function stop() {
  if (unsub) unsub();
  if (unsubReports) unsubReports();
  unsub = unsubReports = ctx = null;
  msgs = []; reports = []; size = PAGE; selected = null; replyTo = editing = lastId = '';
  box.hidden = true; box.innerHTML = '';
}

function listen() {
  if (unsub) unsub();
  const F = ctx.F;
  unsub = F.onSnapshot(F.query(col('messages'), F.orderBy('createdAt', 'desc'), F.limit(size)),
    q => { msgs = q.docs.map(d => ({ ...d.data({ serverTimestamps: 'estimate' }), id: d.id })).reverse(); draw(); },
    e => { $('list').textContent = 'Chat load nahi hua: ' + e.code; });
}

function draw() {
  const list = $('list');
  if (!list) return;
  const newest = msgs.at(-1)?.id || '';
  const atBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 80;
  list.innerHTML = msgs.map(m => {
    const mine = m.senderId === ctx.user.uid;
    const quoted = m.replyTo && msgs.find(x => x.id === m.replyTo);
    const quote = m.replyTo ? `<div class="quote">${quoted ? `${esc(nameOf(quoted.senderId))}: ${esc(short(quoted.text))}` : 'Purana ya delete hua message'}</div>` : '';
    const counts = EMOJI.map(x => [x, Object.values(m.reactions || {}).filter(v => v === x).length]).filter(x => x[1]).map(x => `${x[0]} ${x[1]}`).join('  ');
    const actions = selected !== m.id ? '' : `<div>${EMOJI.map(x => `<button class="alt" data-c="react" data-id="${esc(m.id)}" data-v="${x}">${x}</button>`).join('')}<button data-c="reply" data-id="${esc(m.id)}">Reply</button>${mine ? `<button data-c="edit" data-id="${esc(m.id)}">Edit</button>` : `<button class="alt" data-c="report" data-id="${esc(m.id)}">Report</button>`}${mine || ctx.isAdmin ? `<button class="alt" data-c="delete" data-id="${esc(m.id)}">Delete</button>` : ''}</div>`;
    return `<div class="msg ${mine ? 'mine' : ''}" data-m="${esc(m.id)}"><b>${esc(nameOf(m.senderId))}</b> <span class="mu">${time(m.createdAt)}${m.editedAt ? ' • edited' : ''}</span>${quote}<div class="body">${esc(m.text)}</div>${counts ? `<div>${counts}</div>` : ''}${actions}</div>`;
  }).join('') || '<p class="mu">Abhi koi message nahi. Pehla message bhejein.</p>';
  $('older').hidden = msgs.length < size;
  if (newest !== lastId && (atBottom || !lastId)) list.scrollTop = list.scrollHeight;
  lastId = newest;
}

function drawReports() {
  const el = $('reports');
  if (!el || !ctx.isAdmin) return;
  el.innerHTML = reports.map(r => {
    const m = msgs.find(x => x.id === r.targetId);
    return `<div class="card">🚩 <b>${esc(nameOf(r.reporterId))}</b> ki report: ${esc(r.reason)}<div class="quote">${m ? `${esc(nameOf(m.senderId))}: ${esc(m.text)}` : 'Message loaded list mein nahi hai'}</div><button data-c="remove-reported" data-id="${esc(r.id)}">Message delete</button><button class="alt" data-c="dismiss" data-id="${esc(r.id)}">Report hatayein</button></div>`;
  }).join('');
}

function mode() {
  const m = msgs.find(x => x.id === (editing || replyTo));
  $('mode').innerHTML = m ? `${editing ? 'Edit' : 'Reply'}: ${esc(short(m.text))} <button class="alt" data-c="cancel">✕</button>` : '';
}

const oops = e => alert('Nahi ho paya: ' + (e.code || e.message));

// Laptop par Enter se bhejein, Shift+Enter se nayi line
box.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.target.id === 'text' && matchMedia('(pointer: fine)').matches) {
    e.preventDefault();
    $('send').requestSubmit();
  }
});

box.addEventListener('submit', async e => {
  e.preventDefault();
  const input = $('text'), text = input.value.trim();
  if (!text) return;
  const { F, user } = ctx;
  const edit = editing, reply = replyTo;
  input.value = ''; editing = replyTo = ''; mode();
  try {
    if (edit) await F.updateDoc(ref('messages', edit), { text, editedAt: F.serverTimestamp() });
    else await F.addDoc(col('messages'), { senderId: user.uid, text, createdAt: F.serverTimestamp(), replyTo: reply, reactions: {} });
  } catch (err) { input.value = text; oops(err); }
});

box.addEventListener('click', async e => {
  const b = e.target.closest('[data-c]');
  if (!b) {
    const row = e.target.closest('[data-m]');
    if (row) { selected = selected === row.dataset.m ? null : row.dataset.m; draw(); }
    return;
  }
  const { F, user } = ctx;
  const { c, id, v } = b.dataset;
  const m = msgs.find(x => x.id === id);
  try {
    if (c === 'older') { size += PAGE; listen(); }
    if (c === 'cancel') { if (editing) $('text').value = ''; editing = replyTo = ''; mode(); }
    if (c === 'reply' || c === 'edit') {
      editing = c === 'edit' ? id : ''; replyTo = c === 'reply' ? id : '';
      if (editing && m) $('text').value = m.text;
      selected = null; mode(); draw(); $('text').focus();
    }
    if (c === 'react' && m) {
      selected = null;
      await F.updateDoc(ref('messages', id), { [`reactions.${user.uid}`]: m.reactions?.[user.uid] === v ? F.deleteField() : v });
      draw();
    }
    if (c === 'delete' && confirm('Message delete karein?')) await F.deleteDoc(ref('messages', id));
    if (c === 'report') {
      const reason = prompt('Report ki wajah likhein')?.trim().slice(0, 200);
      if (reason) {
        await F.setDoc(ref('reports', `${id}_${user.uid}`), { reporterId: user.uid, targetType: 'message', targetId: id, reason, status: 'open', createdAt: F.serverTimestamp() });
        alert('Report admin ko bhej di gayi.');
      }
    }
    if (c === 'dismiss') await F.deleteDoc(ref('reports', id));
    if (c === 'remove-reported' && confirm('Message delete karein?')) {
      const r = reports.find(x => x.id === id);
      if (r) await F.deleteDoc(ref('messages', r.targetId));
      await F.deleteDoc(ref('reports', id));
    }
  } catch (err) { oops(err); }
});
