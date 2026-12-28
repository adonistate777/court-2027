// Pure rules: dates, scoring, chains, money. No DOM, so node can test it (test.js).
(function (root) {
  const H = 3600e3, MIN = 60e3;
  const TZ_OFF = 8 * H;  // Macau (Asia/Macau, fixed UTC+8, no DST)
  const DAY_START = 4;   // a day runs 4:00 AM to 4:00 AM Macau time, so a late night still counts as today
  const STOP = 16;       // hard stop, 4:00 PM Macau time
  const WIN = 70;        // points that win a day (pushups also required)
  const BLOCK = 90;      // minutes
  const TIERS = [10000, 30000, 75000];

  const pad = n => String(n).padStart(2, '0');
  const fmt = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const fmtUTC = d => d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
  const parse = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (k, n) => { const d = parse(k); d.setDate(d.getDate() + n); return fmt(d); };
  const dayKey = ts => { const d = new Date(ts + TZ_OFF); if (d.getUTCHours() < DAY_START) d.setUTCDate(d.getUTCDate() - 1); return fmtUTC(d); };
  const at = (k, h) => { const [y, m, d] = k.split('-').map(Number); return Date.UTC(y, m - 1, d, h, 0, 0, 0) - TZ_OFF; };
  const weekStart = k => addDays(k, -((parse(k).getDay() + 6) % 7)); // Monday

  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  function merge(a, b) {
    const o = Object.assign({}, a);
    for (const k in b || {}) o[k] = isObj(b[k]) ? merge(isObj(o[k]) ? o[k] : {}, b[k]) : b[k];
    return o;
  }

  const blocks = d => ['b1', 'b2', 'b3'].filter(k => d && d[k] && d[k].done).length;
  // 70 wealth / 20 health / 10 frame
  const ZONES = {
    body:   { name: 'Pushups and situps', pts: 5, ok: d => !!d.body },
    ship:   { name: 'Ship Block 1 first', pts: 30, ok: d => !!d.ship },
    deep:   { name: 'Deep work, 2 blocks or more', pts: 40, ok: d => blocks(d) >= 2 },
    fast:   { name: '14:10 food window', pts: 5, ok: d => !!d.fast },
    inputs: { name: 'No sugar, social under 2h', pts: 5, ok: d => !!(d.sugar && d.social) },
    clean:  { name: 'Clean reset', pts: 10, ok: d => !!d.clean },
    base:   { name: 'Sleep anchor and movement', pts: 5, ok: d => !!(d.up && d.move) }
  };
  function score(d) {
    if (!d) return 0;
    let s = [0, 15, 30, 40][blocks(d)];
    for (const k in ZONES) if (k !== 'deep' && ZONES[k].ok(d)) s += ZONES[k].pts;
    return s;
  }
  const won = d => !!d && !!d.body && score(d) >= WIN;

  // Won days in a row. One miss is forgiven, two in a row end it. Today is never a miss until it is over.
  function chain(get, today, first) {
    let n = won(get(today)) ? 1 : 0, miss = 0;
    for (let k = addDays(today, -1); k >= first; k = addDays(k, -1)) {
      if (won(get(k))) { n++; miss = 0; } else if (++miss === 2) break;
    }
    const y = addDays(today, -1);
    return { n, risk: n > 0 && !won(get(today)) && y >= first && !won(get(y)) };
  }
  function bestChain(get, today, first) {
    let best = 0, n = 0, miss = 0;
    for (let k = first; k <= today; k = addDays(k, 1)) {
      if (won(get(k))) { n++; miss = 0; best = Math.max(best, n); } else if (++miss === 2) n = 0;
    }
    return best;
  }
  // Clean reset is strict: any day not marked clean ends the run.
  function cleanRun(get, today) {
    let n = 0, k = (get(today) || {}).clean ? today : addDays(today, -1);
    while ((get(k) || {}).clean) { n++; k = addDays(k, -1); }
    return n;
  }
  function bestClean(get, today, first) {
    let best = 0, n = 0;
    for (let k = first; k <= today; k = addDays(k, 1)) { n = (get(k) || {}).clean ? n + 1 : 0; best = Math.max(best, n); }
    return best;
  }
  function cleanRate(get, today, first) {
    const start = addDays(today, -29) > first ? addDays(today, -29) : first;
    let clean = 0, total = 0;
    for (let k = start; k <= today; k = addDays(k, 1)) {
      const ok = !!(get(k) || {}).clean;
      if (k === today && !ok) continue;
      total++;
      if (ok) clean++;
    }
    return { clean, total, pct: total ? Math.round((100 * clean) / total) : null };
  }

  function stopInfo(ts, done) {
    const today = dayKey(ts), stop = at(today, STOP), left = stop - ts;
    const room = Math.max(0, Math.min(3 - done, Math.floor(left / (BLOCK * MIN))));
    return { left, room, stop, floorBy: done < 2 ? stop - (2 - done) * BLOCK * MIN : null };
  }
  const remaining = (t, ts) => t.len * MIN - ((t.paused || ts) - t.start - (t.held || 0));

  // First food 3h after waking, last food 13h after waking: a 10h window that also ends 3h before bed on 8h sleep.
  function foodWindow(wake) {
    if (!/^\d\d:\d\d$/.test(wake || '')) return null;
    const [h, m] = wake.split(':').map(Number), t = x => pad((h + x) % 24) + ':' + pad(m);
    return [t(3), t(13)];
  }

  // months: array of {key, net} in calendar order; net may be null
  function money(months) {
    const has = months.filter(m => typeof m.net === 'number');
    const last = has.slice(-3), avg = last.length ? last.reduce((a, m) => a + m.net, 0) / last.length : null;
    let run = 0, best = 0;
    for (const m of months) { run = m.net > 0 ? run + 1 : 0; best = Math.max(best, run); }
    return { avg, count: last.length, best, tier: avg == null ? 0 : TIERS.filter(t => avg >= t).length };
  }

  const api = { H, MIN, STOP, WIN, BLOCK, TIERS, ZONES, fmt, parse, addDays, dayKey, at, weekStart, merge, blocks, score, won,
    chain, bestChain, cleanRun, bestClean, cleanRate, stopInfo, remaining, foodWindow, money };
  if (typeof module !== 'undefined') module.exports = api; else root.L = api;
})(this);
