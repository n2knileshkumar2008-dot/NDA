const box = document.getElementById('progress');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num = (x, max) => Math.min(max, Math.max(0, Math.floor(+x) || 0));
import { mine, iso, ROUTINE, SYLLABUS, SHARE_KEY } from './sync.js';
const nice = d => d.split('-').reverse().join('-');

let ctx = null, unsub = null, all = {}, open = new Set(), lastSent = '';
const ref = () => ctx.F.doc(ctx.db, 'community', 'main', 'progress', ctx.user.uid);

const flag = v => { try { if (v === undefined) return localStorage.getItem(SHARE_KEY); v ? localStorage.setItem(SHARE_KEY, v) : localStorage.removeItem(SHARE_KEY); } catch (e) {} };

async function push(force) {
  if (!ctx || (!force && (!all[ctx.user.uid] || flag() !== ctx.user.uid))) return;
  const data = mine(), key = JSON.stringify(data);
  if (!force && key === lastSent) return;
  lastSent = key;
  try { await ctx.F.setDoc(ref(), { ...data, updatedAt: ctx.F.serverTimestamp() }); flag(ctx.user.uid); }
  catch (e) { lastSent = ''; alert('Progress could not be shared: ' + e.code); }
}

export function syncProgress(next) {
  if (!next) { stop(); return; }
  const first = !ctx || ctx.user.uid !== next.user.uid;
  if (first) stop();
  ctx = next;
  if (first) {
    box.hidden = false;
    let checked = false;
    unsub = ctx.F.onSnapshot(ctx.F.collection(ctx.db, 'community', 'main', 'progress'), q => {
      all = Object.fromEntries(q.docs.map(d => [d.id, d.data()]));
      draw();
      if (!checked && all[ctx.user.uid]) { checked = true; push(false); }
    }, e => { box.textContent = 'Progress could not load: ' + e.code; });
  }
  draw();
}

function stop() {
  if (unsub) unsub();
  unsub = ctx = null; all = {}; lastSent = ''; open = new Set();
  box.hidden = true; box.innerHTML = '';
}

function draw() {
  if (!ctx) return;
  const today = iso(new Date()), sharing = !!all[ctx.user.uid];
  const cards = ctx.members.filter(m => m.status === 'approved' && all[m.id]).map(m => {
    const d = all[m.id], days = d.days || {}, t = days[today];
    const dates = Object.keys(days).filter(x => /^\d{4}-\d\d-\d\d$/.test(x)).sort().reverse();
    const total = dates.filter(x => x >= '2027-01-01').reduce((s, x) => s + num(days[x].p, 5), 0);
    return `<div class="card"><b>${esc(m.displayName)}</b><div>Today: Plan ${num(t?.p, 5)}/5 • Routine ${num(t?.r, ROUTINE)}/${ROUTINE}</div><div class="mu">100 days: ${num(total, 500)}/500 • Syllabus ${num(d.syl, SYLLABUS)}/${SYLLABUS}</div><details data-id="${esc(m.id)}" ${open.has(m.id) ? 'open' : ''}><summary>Din-wise</summary>${dates.map(x => `<div>${nice(x)}: Plan ${num(days[x].p, 5)}/5, Routine ${num(days[x].r, ROUTINE)}/${ROUTINE}</div>`).join('') || '<div class="mu">No ticks yet.</div>'}</details></div>`;
  }).join('');
  box.innerHTML = `<h3>Progress</h3><div class="card">${sharing ? 'Members can see your progress.<br><button data-s="update">Update now</button><button class="alt" data-s="off">Stop sharing</button>' : 'Your progress is not shared yet.<br><button data-s="on">Share my progress</button>'}<div class="mu">Only counts are shared, not notes or marks.</div></div>${cards}`;
}

box.addEventListener('toggle', e => { const id = e.target.dataset?.id; if (id) e.target.open ? open.add(id) : open.delete(id); }, true);
box.addEventListener('click', async e => {
  const a = e.target.closest('[data-s]')?.dataset.s;
  if (a === 'on' || a === 'update') await push(true);
  if (a === 'off') { try { await ctx.F.deleteDoc(ref()); flag(null); lastSent = ''; } catch (err) { alert('Nahi ho paya: ' + err.code); } }
});
// Planner doosre tab mein tick ho, ya page par wapas aayein
addEventListener('storage', e => { if (e.key === 'nda100') push(false); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) push(false); });
