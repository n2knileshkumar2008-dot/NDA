// Planner ke ticks (isi phone ka localStorage) se share hone wali ginti
export const ROUTINE = 17, SYLLABUS = 146;
export const SHARE_KEY = 'nda-share'; // jis user ne is phone se share chalu kiya
export const iso = d => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);

export function mine() {
  let S = {};
  try { S = JSON.parse(localStorage.getItem('nda100')) || {}; } catch (e) {}
  const days = {}, today = iso(new Date());
  for (let i = 0; i < 100; i++) {
    const date = new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10);
    if (date > today) break;
    const p = [0, 1, 2, 3, 4].filter(c => S[`p${i}_${c}`]).length;
    if (p) days[date] = { p, r: 0 };
  }
  for (const k in S) {
    const m = k.match(/^r(\d{4}-\d\d-\d\d)_\d+$/);
    if (!m || !S[k] || m[1] > today) continue;
    (days[m[1]] ??= { p: 0, r: 0 }).r++;
  }
  const kept = Object.fromEntries(Object.keys(days).sort().slice(-130).map(d => [d, { p: days[d].p, r: Math.min(ROUTINE, days[d].r) }]));
  let syl = 0;
  for (let i = 0; i < SYLLABUS; i++) if (S[`s${i}_0`]) syl++;
  return { days: kept, syl };
}
