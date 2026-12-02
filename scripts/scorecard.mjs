// Live track record, two snapshots per US trading day, both scored ~1 hour after the open:
//   night   03:45 ET, just before pre-market (Chainlink feeds start updating again at 04:00 ET). This is the real
//           overnight / weekend gap: the Chainlink price has been frozen since the previous evening.
//   predict 09:15 ET, a few minutes before the open. By then pre-market has usually moved Chainlink, so the gap is small.
//   score   50-120 min after the open: compares each saved gap with where the Base price actually went.
// Output: public/data/scorecard.json (served by the site), public/data/days/<date>.json (09:15 series),
// public/data/overnight/<date>.json (03:45 series).
import { board, marketClock } from '../api/_lib.js';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
const mode = process.argv[2];
const NOW = process.env.NOW ? Date.parse(process.env.NOW) : Date.now();   // NOW override for testing only
const dir = 'public/data';
const SERIES = { open: `${dir}/days`, overnight: `${dir}/overnight` };
for (const d of Object.values(SERIES)) await mkdir(d, { recursive: true });
const nyDate = ms => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(ms));
const readJson = async (p, d) => { try { return JSON.parse(await readFile(p, 'utf8')); } catch { return d; } };
const H = 3600e3;

async function snapshot(series, c) {
  const date = nyDate(c.nextOpen), path = `${SERIES[series]}/${date}.json`;
  if ((await readJson(path, {})).rows) { console.log(`${series} ${date} already saved; keeping it.`); return; }
  const b = await board();
  const rows = b.rows.filter(r => r.gap != null).map(r => ({ t: r.t, frozen: r.close, frozenAt: r.closeUpdatedAt, base: r.base, gap: r.gap, hlMark: r.hlMark, hlMove: r.hlMove }));
  await writeFile(path, JSON.stringify({ date, series, opensAt: c.nextOpen, predictedAt: b.generatedAt, rows }, null, 2) + '\n');
  console.log(`Saved ${series} snapshot for ${date}: ${rows.length} stocks`);
}

function total(days) {
  const tot = days.reduce((a, d) => a + d.n, 0);
  const w = k => days.reduce((a, d) => a + d[k] * d.n, 0) / tot;
  const [hit, of] = days.reduce((a, d) => { const [h, o] = d.direction.split('/').map(Number); return [a[0] + h, a[1] + o]; }, [0, 0]);
  return { opens: days.length, observations: tot, meanError: +w('meanError').toFixed(2), naiveError: +w('naiveError').toFixed(2), direction: `${hit}/${of}` };
}

if (mode === 'night') {
  const c = marketClock(NOW);
  // 03:30-04:00 ET on a trading day: the open is 5.5-6 h away and pre-market has not started
  if (c.open || !c.nextOpen || c.nextOpen - NOW < 5.5 * H || c.nextOpen - NOW > 6 * H) { console.log('Not in the 03:30-04:00 ET window; nothing to save.'); process.exit(0); }
  await snapshot('overnight', c);
} else if (mode === 'predict') {
  const c = marketClock(NOW);
  if (c.open || !c.nextOpen || c.nextOpen - NOW > 3 * H) { console.log('No open within 3h; nothing to predict.'); process.exit(0); }
  await snapshot('open', c);
} else if (mode === 'score') {
  const c = marketClock(NOW);
  // Only score while the session is 50-120 min old: a late run must never score with prices from hours later.
  if (!c.open || NOW - c.sessionOpen < 50 * 60e3 || NOW - c.sessionOpen > 120 * 60e3) { console.log('Outside the scoring window (50-120 min after the open); skipping.'); process.exit(0); }
  const date = nyDate(c.sessionOpen);
  let b = null;
  const card = await readJson(`${dir}/scorecard.json`, { days: [] });
  for (const series of Object.keys(SERIES)) {
    const path = `${SERIES[series]}/${date}.json`, day = await readJson(path, null);
    if (!day) { console.log(`No ${series} snapshot saved for ${date}.`); continue; }
    if (day.scoredAt) { console.log(`${series} ${date} already scored.`); continue; }
    b ??= await board();
    const now = Object.fromEntries(b.rows.map(r => [r.t, r]));
    for (const r of day.rows) {
      const n = now[r.t]; if (!n?.base) continue;
      r.after = n.base;                                   // Base price ~1h after the open
      r.actual = (n.base / r.frozen - 1) * 100;           // realised move vs the same frozen reference
      r.error = Math.abs(r.gap - r.actual);
      r.naiveError = Math.abs(r.actual);
      r.directionRight = Math.abs(r.actual) >= 0.5 ? Math.sign(r.gap) === Math.sign(r.actual) : null;
    }
    const s = day.rows.filter(r => r.actual != null);
    if (!s.length) { console.log(`${series} ${date}: no prices to score with.`); continue; }
    const mean = k => s.reduce((a, r) => a + r[k], 0) / s.length;
    const called = s.filter(r => r.directionRight != null);
    day.scoredAt = b.generatedAt;
    day.summary = { n: s.length, meanError: +mean('error').toFixed(2), naiveError: +mean('naiveError').toFixed(2),
      direction: `${called.filter(r => r.directionRight).length}/${called.length}` };
    await writeFile(path, JSON.stringify(day, null, 2) + '\n');
    // the 09:15 series keeps its original place in scorecard.json (days/total); the 03:45 series lives under "overnight"
    const holder = series === 'open' ? card : (card.overnight ??= { days: [] });
    holder.days = holder.days.filter(d => d.date !== date).concat([{ date, ...day.summary }]).sort((a, z) => a.date.localeCompare(z.date));
    holder.total = total(holder.days);
    console.log(`Scored ${series} ${date}:`, day.summary, 'running total:', holder.total);
  }
  if (b) { card.updatedAt = b.generatedAt; await writeFile(`${dir}/scorecard.json`, JSON.stringify(card, null, 2) + '\n'); }
} else { console.log('usage: node scripts/scorecard.mjs night|predict|score'); process.exit(1); }
