{
const $ = id => document.getElementById(id), all = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const now = () => Date.now();

/* ---------- storage ----------
   One document per day ("d-2027-01-05"), week note ("w-<monday>") and month ("m-2027-01"), plus "app" (timer, milestones).
   Every tap is a small patch kept in this browser first, then merged into the private store once it answers.
   So nothing is lost offline, and a stale phone can't overwrite the laptop. */
const LS = 'court2027';
let docs = {}, pend = {}, flying = {}, col = null, ready = false, dead = false, slow = false, failed = false, busy = false, fTimer;
try { const s = JSON.parse(localStorage.getItem(LS)) || {}; docs = s.docs || {}; pend = s.pend || {}; } catch (e) {}
const keep = () => { try { localStorage.setItem(LS, JSON.stringify({ docs, pend: L.merge(flying, pend) })); } catch (e) {} };
const get = id => L.merge(L.merge(docs[id], flying[id]), pend[id]);
const day = k => get('d-' + k);
function save(id, patch) { pend[id] = L.merge(pend[id], patch); keep(); draw(); clearTimeout(fTimer); fTimer = setTimeout(flush, 300); }
async function flush() {
  if (!ready || busy || dead) return;
  busy = true;
  try {
    for (let id; (id = Object.keys(pend)[0]);) {
      const p = flying[id] = pend[id]; delete pend[id];
      try {
        await (docs[id] ? col.doc(id).update(p) : col.doc(id).set(p));
        docs[id] = L.merge(docs[id], p); delete flying[id]; failed = false; keep();
      } catch (e) {
        pend[id] = L.merge(p, pend[id]); delete flying[id]; failed = true; keep();
        if (e && /revoked|not_granted/.test(e.code)) dead = true; else { clearTimeout(fTimer); fTimer = setTimeout(flush, 6000); }
        break;
      }
    }
  } finally { busy = false; sync(); }
}
function sync() {
  const local = dead || failed || (slow && !ready);
  $('sync').hidden = !local;
  $('sync').textContent = local ? 'Not synced yet. Your taps are saved on this device.' : '';
}
async function connect() {
  if (!window.claude || !claude.use) return;
  const t = setTimeout(() => { slow = true; sync(); }, 10000);
  const fail = () => { clearTimeout(t); slow = true; dead = true; sync(); };
  try {
    const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
    const id = db && user && await user.id();
    if (!id) return fail();
    col = db.collection('data/users/' + id);
    col.limit(1000).onSnapshot(s => {
      if (s.metadata.fromCache && ready) return;
      const fresh = {}; s.docs.forEach(d => fresh[d.id] = d.data());
      if (s.metadata.fromCache) { docs = Object.assign({}, docs, fresh); draw(); return; }
      docs = fresh; ready = true; slow = false; clearTimeout(t); keep(); draw(); sync(); flush();
    }, fail);
  } catch (e) { fail(); }
}

/* ---------- state ---------- */
let today = L.dayKey(now()), sel = today, view = 'today', month = null, showAll = false, wasWon = null, wasDay = '';
const firstKey = () => { const k = [...Object.keys(docs), ...Object.keys(pend), ...Object.keys(flying)].filter(k => k.startsWith('d-')).map(k => k.slice(2)).sort()[0]; return k && k < today ? k : today; };
const time = t => (typeof t === 'string' ? new Date('2027-01-01T' + t + ':00+08:00') : new Date(t)).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Macau' });
const nice = (k, o) => L.parse(k).toLocaleDateString('en-US', o || { weekday: 'long', month: 'long', day: 'numeric' });
const dur = ms => { const m = Math.max(0, Math.ceil(ms / L.MIN)), h = Math.floor(m / 60); return (h ? h + 'h ' : '') + (m % 60) + 'm'; };
const usd = n => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');
const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
const put = (el, v) => { if (document.activeElement !== el && el.value !== (v || '')) el.value = v || ''; };
const press = (el, on) => el.setAttribute('aria-pressed', !!on);
const MOVES = ['Pickleball', 'BJJ', 'Gym', 'Sauna', 'Walk'];
const MONTHS = Array.from({ length: 12 }, (_, i) => '2027-' + String(i + 1).padStart(2, '0'));
const MN = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const MS = [
  { id: 'launch', t: 'Store and first ads live', s: 'Dec 28', steps: ['Store live', 'First ads live', 'MRR course, implementing as I go'] },
  { id: 't1', t: 'Tier 1', s: '$10k to $15k a month net', tier: 0, steps: ['$500 CAD a month to my brother, on auto', 'Started supporting mom'] },
  { id: 'car', t: 'Clean second-hand car, bought cash', s: 'Opens after 3 profitable months in a row', steps: ['Car bought'] },
  { id: 'bjj', t: 'BJJ or grappling', s: '2 to 3 times a week, alongside pickleball, gym and sauna', steps: ['First class done', 'Held 2 a week for a full month'] },
  { id: 't2', t: 'Tier 2', s: '$30k to $50k a month net', tier: 1, steps: ['$1.5k to $2.5k a month to mom', 'MRR scaling'] },
  { id: 't3', t: 'Tier 3', s: '$75k to $100k+ a month net', tier: 2, steps: ['Fully apartment-capable', 'Proper car and watches, if I still want them'] }
];
const msDone = m => { const a = (get('app').ms || {})[m.id] || {}; return m.steps.every((_, i) => a['s' + i]); };

/* ---------- fixed markup ---------- */
$('rows').innerHTML = [1, 2, 3].map(i => `<div class="block"><button class="num" data-b="b${i}" aria-label="Block ${i} done">${i}</button><input id="out${i}" data-out="b${i}" maxlength="160" autocomplete="off" aria-label="Block ${i} output" placeholder="${['e.g. PDP live with new hero', 'Block 2 output', 'Block 3 output'][i - 1]}"><button class="live" data-live="b${i}" hidden>Live?</button></div>`).join('');
$('moves').innerHTML = MOVES.map(m => `<button class="tog" data-m="${m}">${m}</button>`).join('');
$('mlab').innerHTML = MN.map(m => `<span>${m[0]}</span>`).join('');
$('bars').insertAdjacentHTML('beforeend', MONTHS.map((k, i) => `<button data-month="${i}" aria-label="${MN[i]}"><i></i></button>`).join(''));
$('grid').innerHTML = MONTHS.map((m, i) => `<div class="mon"><span>${MN[i]}</span>` + Array.from({ length: new Date(2027, i + 1, 0).getDate() }, (_, d) => `<i data-day="${m}-${String(d + 1).padStart(2, '0')}"></i>`).join('') + '</div>').join('');
$('list').innerHTML = MS.map(m => `<div class="ms" id="ms-${m.id}"><h3>${m.t}</h3><p class="soft">${m.s}</p><div class="bar" hidden><i></i></div><p class="prog soft" hidden></p>${m.steps.map((s, i) => `<button class="step" data-ms="${m.id}" data-s="s${i}">${s}</button>`).join('')}</div>`).join('');

/* ---------- drawing ---------- */
function draw() {
  if (view === 'today') drawToday(); else if (view === 'year') drawYear(); else drawMs();
}
function drawToday() {
  const d = day(sel), s = L.score(d), isNow = sel === today, w = L.won(d), first = firstKey();
  const ch = L.chain(day, today, first), n = L.blocks(d);
  $('date').textContent = isNow ? nice(sel) : nice(sel, { weekday: 'short', month: 'short', day: 'numeric' }) + ' (past day)';
  $('next').disabled = isNow;
  $('sfx').setAttribute('aria-pressed', !muted());
  const b1Out = (d.b1 || {}).out;
  const showMorning = isNow && !d.locked && s === 0;
  $('morning').hidden = !showMorning;
  if (showMorning) {
    $('morning').innerHTML = `<div><strong>READY TO SERVE</strong><span>${b1Out ? 'Block 1 queued: ' + esc(b1Out) : 'Name Block 1 below & win the first 90 minutes.'}</span></div>`;
  }
  $('score').textContent = s; $('chain').textContent = ch.n;
  $('bank-badge').hidden = !d.locked;
  $('status').textContent = d.locked ? (s >= 100 ? 'Full court banked. Clean sweep.' : w ? 'Day won & banked. Rest up for tomorrow.' : `Day banked at ${s} pts. Fresh court tomorrow.`)
    : s >= 100 ? 'Full court. Bank the day when ready.'
    : w ? `Day won. ${100 - s} more fills the court.`
    : s >= L.WIN ? 'Only the pushups stand between you and the win.'
    : !isNow ? `${L.WIN - s} short of a win.`
    : ch.risk && !s ? 'Yesterday was a miss. Win today and the chain holds.'
    : `${L.WIN - s} points to win the day.`;
  if (wasDay === sel && w && !wasWon) { document.body.classList.remove('win'); void document.body.offsetWidth; document.body.classList.add('win'); }
  wasWon = w; wasDay = sel;

  for (const k in L.ZONES) $('z-' + k).classList.toggle('on', L.ZONES[k].ok(d));
  all('#v-today [data-f]').forEach(b => press(b, d[b.dataset.f]));
  all('#v-today [data-b]').forEach(b => press(b, (d[b.dataset.b] || {}).done));
  all('#moves [data-m]').forEach(b => press(b, (d.moves || {})[b.dataset.m]));
  const run = L.cleanRun(day, sel), best = L.bestClean(day, today, first), cr = L.cleanRate(day, today, first);
  $('cleann').textContent = run;
  $('clean-top').textContent = L.cleanRun(day, today);
  const rateTxt = cr.total ? ` · ${cr.clean}/${cr.total} (${cr.pct}%)` : '';
  $('cleantext').textContent = (run >= 30 ? `Dopamine reset, ${run} days. Target passed.` : `Dopamine reset, ${plural(30 - run, 'day')} to go${best > run ? `, best ${best}` : ''}`) + rateTxt;
  const win = L.foodWindow(d.wake);
  $('window').textContent = win ? `Eat ${time(win[0])} to ${time(win[1])}` : 'Nothing for 3h after waking or 3h before bed';
  $('wakehint').textContent = win ? 'Last food time assumes 8 hours of sleep.' : 'Sets your food window.';
  put($('wake'), d.wake);
  for (const i of [1, 2, 3]) {
    const b = d['b' + i] || {}, lv = all(`[data-live=b${i}]`)[0];
    put($('out' + i), b.out); lv.hidden = !b.done; press(lv, b.live); lv.textContent = b.live ? 'Live' : 'Live?';
  }
  put($('note'), d.note); put($('tomorrow'), (day(L.addDays(sel, 1)).b1 || {}).out);
  $('tmlabel').textContent = isNow ? "Tomorrow's Block 1" : "The next day's Block 1";
  const bankBtn = $('bank'), rec = $('receipt');
  bankBtn.hidden = !!d.locked; rec.hidden = !d.locked;
  if (!d.locked) {
    bankBtn.textContent = s >= 100 ? 'LOCK & BANK FULL COURT · 100 PTS' : w ? `LOCK & BANK WIN · ${s} PTS` : `LOCK & BANK DAY · ${s} PTS`;
  } else {
    const nextB1 = (day(L.addDays(sel, 1)).b1 || {}).out;
    rec.innerHTML = `<div class="receipt-top"><strong>${w ? 'MATCH WON · BANKED' : 'DAY BANKED'}</strong><span class="soft">${nice(sel, { month: 'short', day: 'numeric' })}</span></div>`
      + `<div class="receipt-grid"><div><b>${s}</b><span>points</span></div><div><b>${ch.n}</b><span>day chain</span></div><div><b>${run}</b><span>clean</span></div></div>`
      + (nextB1 ? `<p class="soft">Next Block 1: <span style="color:var(--text)">${esc(nextB1)}</span></p>` : `<p class="soft">Tip: set tomorrow's Block 1 above so you wake up locked in.</p>`)
      + `<button class="unlock" id="unlock">Unlock to edit</button>`;
  }
  const nx = MS.find(m => !msDone(m)); $('nexttext').textContent = nx ? nx.t : 'Every 2027 milestone is done';
  tick();
}
let startLens = [90, 90];
function tick() {
  const t = now(), k = L.dayKey(t);
  if (k !== today) { const follow = sel === today; today = k; if (follow) sel = k; return draw(); }
  const T = get('app').timer, d = day(today), n = L.blocks(d), i = L.stopInfo(t, n);
  $('ball').style.left = Math.min(97, Math.max(3, 100 * (1 - i.left / (6 * L.H)))) + '%';
  const rem = T && L.remaining(T, t), mm = T && Math.max(0, Math.ceil(rem / 1000)), clock = T && Math.floor(mm / 60) + ':' + String(mm % 60).padStart(2, '0');
  $('nettext').textContent = T ? (rem <= 0 || T.end ? `Block ${T.k[1]} finished. Is it live?` : `Block ${T.k[1]}${T.paused ? ' paused' : ''}, ${clock} left`)
    : sel !== today ? 'Past day, still open to fix'
    : i.left <= 0 ? 'Past 4:00. Laptop shut, go play.'
    : n >= 3 ? `All 3 blocks done. ${dur(i.left)} to 4:00`
    : i.room === 0 ? `${dur(i.left)} to the 4:00 stop`
    : n < 2 && t <= i.floorBy ? `Start by ${time(i.floorBy)} to fit ${n ? 'your second block' : '2 blocks'}`
    : `${dur(i.left)} to 4:00, room for ${plural(i.room, 'block')}`;
  $('running').hidden = !T; $('plan').hidden = !!T;
  if (T) {
    const end = T.end || rem <= 0, out = ((day(T.day))[T.k] || {}).out || '';
    $('runtitle').textContent = end ? `Block ${T.k[1]} is over. Is this live: ${out}?` : out;
    $('clock').hidden = end; $('clock').textContent = clock;
    $('runbar').style.width = Math.min(100, 100 - 100 * rem / (T.len * L.MIN)) + '%';
    $('runbtns').hidden = end; $('endbtns').hidden = !end; $('pause').textContent = T.paused ? 'Resume' : 'Pause';
    if (rem <= 0 && !T.end && beepFor === T.start) { beepFor = 0; beep(); }
  } else {
    const can = sel === today && n < 3, nextB = [1, 2, 3].find(j => !(d['b' + j] || {}).done), left = Math.floor(i.left / L.MIN);
    $('startbtns').hidden = !can;
    if (can) {
      const short = left >= 20 && left < L.BLOCK;
      startLens = short ? [left, L.BLOCK] : [L.BLOCK, 0];
      $('start').textContent = short ? `Start block ${nextB}, stop at 4:00 (${left} min)` : left < 20 ? `Start block ${nextB} past the stop` : `Start block ${nextB}, 90 minutes`;
      $('start2').hidden = !short; $('start2').textContent = `Full 90, ends ${time(t + L.BLOCK * L.MIN)}`;
    }
  }
}
function drawYear() {
  const inYear = today >= '2027-01-01', first = firstKey(), last = today > '2027-12-31' ? '2027-12-31' : today;
  let wins = 0, bl = 0, total = 0; const ships = [];
  all('#grid i').forEach(c => {
    const k = c.dataset.day, d = k <= today ? day(k) : null, s = L.score(d), w = L.won(d);
    c.className = (w ? (s >= 100 ? 'full' : 'won') : s ? 'some' : '') + (k <= today ? ' past' : '') + (k === today ? ' now' : '');
    c.title = nice(k) + (s ? ', ' + s + ' points' : '');
    if (k <= last) { if (k < today || w) total++; if (w) wins++; bl += L.blocks(d); }
  });
  for (let k = last; k >= first; k = L.addDays(k, -1)) { const d = day(k); for (const b of ['b3', 'b2', 'b1']) if (d[b] && d[b].done && d[b].live && d[b].out) ships.push([k, d[b].out]); }
  const toGo = Math.round((L.parse('2027-01-01') - L.parse(today)) / 864e5);
  $('yhead').textContent = inYear ? `${wins} of ${plural(total, 'day')} won` : `2027 starts in ${plural(toGo, 'day')}`;
  $('ysub').textContent = inYear ? `${365 - total} days left to fill.` : 'Warm-up days already count toward your chain.';
  const f = [[L.chain(day, today, first).n, 'day chain'], [L.bestChain(day, today, first), 'best chain'], [bl, 'blocks in 2027'], [L.bestClean(day, today, first), 'best clean run']];
  $('figs').innerHTML = f.map(x => `<div><b>${x[0]}</b><span>${x[1]}</span></div>`).join('');

  // last 30 finished days, never earlier than the first log
  const ks = []; for (let k = L.addDays(today, -1); k >= first && ks.length < 30; k = L.addDays(k, -1)) ks.push(k);
  const r = Object.values(L.ZONES).map(z => [z.name, ks.length ? Math.round(100 * ks.filter(k => z.ok(day(k))).length / ks.length) : 0]);
  const lo = Math.min(...r.map(x => x[1])), weak = ks.length >= 3 && lo < 100 ? r.find(x => x[1] === lo) : null;
  $('weak').textContent = weak ? 'Weakest link: ' + weak[0].toLowerCase() : 'Hit rate by habit';
  $('rates').innerHTML = ks.length ? `<p class="soft" style="margin-top:6px">Last ${plural(ks.length, 'finished day')}</p>` + r.map(x => `<div class="rate${x === weak ? ' weak' : ''}"><div><span>${x[0]}</span><b>${x[1]}%</b></div><div class="bar"><i style="width:${x[1]}%"></i></div></div>`).join('') : '<p class="soft" style="margin-top:6px">Fills in once your first day is finished.</p>';

  const mon = L.weekStart(today); let ww = 0, wb = 0, wd = 0;
  for (let k = mon; k <= today; k = L.addDays(k, 1)) { wd++; if (L.won(day(k))) ww++; wb += L.blocks(day(k)); }
  $('week').textContent = `${ww} of ${plural(wd, 'day')} won, ${plural(wb, 'deep work block')}.`;
  put($('weeknote'), get('w-' + mon).note);
  const lw = get('w-' + L.addDays(mon, -7)).note; $('lastweek').textContent = lw ? 'Last week you said: ' + lw : '';

  $('shiphead').textContent = ships.length ? `${plural(ships.length, 'thing')} shipped` : 'Shipped';
  $('shipped').innerHTML = ships.length ? ships.slice(0, showAll ? 9999 : 8).map(x => `<p><span class="soft">${nice(x[0], { month: 'short', day: 'numeric' })}</span><span>${esc(x[1])}</span></p>`).join('') : '<p class="soft" style="display:block">Every block you mark live lands here, with its date.</p>';
  $('more').hidden = showAll || ships.length <= 8;
  $('goto').max = today;
}
const moneyRows = () => MONTHS.map(k => { const m = get('m-' + k); return { k, net: typeof m.net === 'number' ? m.net : null, mrr: typeof m.mrr === 'number' ? m.mrr : null }; });
function drawMs() {
  const rows = moneyRows(), M = L.money(rows), next = L.TIERS[M.tier], mrr = rows.filter(r => r.mrr != null).pop();
  if (month == null) month = today < '2027' ? 0 : today > '2027-12-31' ? 11 : +today.slice(5, 7) - 1;
  $('mhead').textContent = M.avg == null ? 'First stop: $10k a month net' : `${usd(M.avg)} a month net`;
  $('msub').textContent = M.avg == null ? 'Your tier follows the average of your last 3 months, so one spike can\'t fake it.'
    : `Average of your last ${plural(M.count, 'logged month')}. ` + (next ? `${usd(next - M.avg)} to Tier ${M.tier + 1}.` : 'Tier 3 reached.') + (mrr ? ` MRR ${usd(mrr.mrr)}.` : '');
  const top = Math.max(1.2 * (next || L.TIERS[2]), ...rows.map(r => Math.abs(r.net || 0)));
  all('#bars button').forEach((b, i) => {
    const v = rows[i].net, bar = b.firstChild; press(b, i === month);
    b.setAttribute('aria-label', `${MN[i]}, ${v == null ? 'not logged' : usd(v)}`);
    bar.style.height = v == null ? 0 : Math.max(2, 100 * Math.abs(v) / top) + '%'; bar.className = v < 0 ? 'neg' : '';
  });
  $('tier').style.bottom = 100 * (next || L.TIERS[2]) / top + '%'; $('tier').textContent = `Tier ${Math.min(3, M.tier + 1)}, ${usd(next || L.TIERS[2])}`;
  $('mname').textContent = MN[month];
  put($('net-in'), rows[month].net == null ? '' : String(rows[month].net)); put($('mrr-in'), rows[month].mrr == null ? '' : String(rows[month].mrr));

  let bjj = 0; for (let k = L.weekStart(today); k <= today; k = L.addDays(k, 1)) if ((day(k).moves || {}).BJJ) bjj++;
  const app = get('app').ms || {};
  for (const m of MS) {
    const el = $('ms-' + m.id), a = app[m.id] || {};
    el.classList.toggle('done', msDone(m)); all('.step', el).forEach(b => press(b, a[b.dataset.s]));
    const p = m.id === 'car' ? [M.best / 3, `${Math.min(3, M.best)} of 3 profitable months in a row`] : m.id === 'bjj' ? [bjj / 2, `${plural(bjj, 'session')} this week`]
      : m.tier != null ? [(M.avg || 0) / L.TIERS[m.tier], `${usd(M.avg || 0)} of ${usd(L.TIERS[m.tier])}`] : null;
    if (p) { const bar = el.querySelector('.bar'), t = el.querySelector('.prog'); bar.hidden = t.hidden = false; bar.firstChild.style.width = Math.max(0, Math.min(100, 100 * p[0])) + '%'; t.textContent = p[1]; }
  }
}

/* ---------- actions ---------- */
function show(v) {
  view = ['today', 'year', 'milestones'].includes(v) ? v : 'today';
  for (const s of ['today', 'year', 'milestones']) $('v-' + s).hidden = s !== view;
  all('nav button').forEach(b => b.dataset.v === view ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  document.querySelector('main').scrollTop = 0; draw();
}
const go = k => { document.activeElement.blur(); sel = k > today ? today : k; };
let audio, beepFor = 0;
const muted = () => !!get('app').muted;
function tone(freq, dur, vol = .14, delay = 0, type = 'triangle') {
  if (muted()) return;
  try {
    audio = audio || new (window.AudioContext || webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
    const s = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + delay;
    s.type = type; s.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    s.connect(g).connect(audio.destination); s.start(t); s.stop(t + dur);
  } catch (e) {}
}
const sfxTap = on => on ? (tone(520, .06, .12), tone(780, .08, .1, .04)) : tone(300, .06, .08);
const sfxBank = win => win ? [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, .24, .16, i * .08)) : [440, 554.37, 659.25].forEach((f, i) => tone(f, .2, .14, i * .08));
function beep() {
  try { [0, .25, .5].forEach(o => tone(880, .2, .22, o, 'sine')); } catch (e) {}
}
function start(len) {
  const d = day(today), k = ['b1', 'b2', 'b3'].find(k => !(d[k] || {}).done), inp = $('out' + k[1]);
  const out = inp.value.trim();
  if (!out) { $('starthint').textContent = 'Name the output first. No output, no block.'; inp.focus(); return; }
  $('starthint').textContent = '';
  try { audio = audio || new (window.AudioContext || webkitAudioContext)(); audio.resume(); } catch (e) {}
  commit(inp);
  const t = now(); beepFor = t;
  save('app', { timer: { start: t, len, k, day: today, paused: null, held: 0, end: false } });
  $('deep').scrollIntoView({ block: 'start' });
}
function endBlock(count, live) {
  const T = get('app').timer; if (!T) return;
  if (count) save('d-' + T.day, Object.assign({ [T.k]: { done: true, live } }, live && T.k === 'b1' ? { ship: true } : {}));
  save('app', { timer: null }); $('starthint').textContent = '';
}
function toggle(f) {
  const d = day(sel), v = !d[f], p = { [f]: v };
  if (f === 'up' && v && sel === today && !d.wake) { const t = new Date(now() + 8 * L.H); if (t.getUTCHours() >= 4 && t.getUTCHours() < 10) p.wake = String(t.getUTCHours()).padStart(2, '0') + ':' + String(t.getUTCMinutes()).padStart(2, '0'); }
  sfxTap(v);
  save('d-' + sel, p);
}
document.addEventListener('click', e => {
  const b = e.target.closest('button,[data-day]'); if (!b || b.disabled) return;
  const z = b.closest('.zone'), D = b.dataset;
  if (z && e.clientX) { const r = z.getBoundingClientRect(); z.style.setProperty('--x', e.clientX - r.left + 'px'); z.style.setProperty('--y', e.clientY - r.top + 'px'); }
  if (D.v) { history.replaceState(null, '', '#' + D.v); return show(D.v); }
  if (D.f) return toggle(D.f);
  if (D.b) { const on = !(day(sel)[D.b] || {}).done; sfxTap(on); return save('d-' + sel, { [D.b]: on ? { done: true } : { done: false, live: false } }); }
  if (D.live) return save('d-' + sel, { [D.live]: { live: !(day(sel)[D.live] || {}).live } });
  if (D.m) { const m = L.merge(day(sel).moves, { [D.m]: !(day(sel).moves || {})[D.m] }); return save('d-' + sel, { moves: { [D.m]: m[D.m] }, move: Object.values(m).some(Boolean) }); }
  if (D.month) { document.activeElement.blur(); month = +D.month; return draw(); }
  if (D.ms) { const cur = ((get('app').ms || {})[D.ms] || {})[D.s]; return save('app', { ms: { [D.ms]: { [D.s]: cur ? null : today } } }); }
  if (D.day) { if (D.day <= today) { go(D.day); show('today'); } return; }
  const T = get('app').timer;
  switch (b.id) {
    case 'prev': go(L.addDays(sel, -1)); return draw();
    case 'next': go(L.addDays(sel, 1)); return draw();
    case 'sfx': return save('app', { muted: !muted() });
    case 'bank': {
      [...waits.keys()].forEach(commit);
      const d = day(sel), w = L.won(d);
      sfxBank(w);
      document.body.classList.remove('banked-flash'); void document.body.offsetWidth; document.body.classList.add('banked-flash');
      return save('d-' + sel, { locked: true, bankedAt: now() });
    }
    case 'unlock': return save('d-' + sel, { locked: false });
    case 'net': return $('deep').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
    case 'start': return start(startLens[0]);
    case 'start2': return start(startLens[1]);
    case 'pause': return save('app', { timer: T.paused ? { paused: null, held: (T.held || 0) + now() - T.paused } : { paused: now() } });
    case 'finish': return save('app', { timer: { end: true } });
    case 'end-live': return endBlock(true, true);
    case 'end-count': return endBlock(true, false);
    case 'end-drop': return endBlock(false);
    case 'nextms': return show('milestones');
    case 'more': showAll = true; return draw();
    case 'copy': {
      const o = {}; new Set([...Object.keys(docs), ...Object.keys(pend)]).forEach(k => o[k] = get(k));
      return void navigator.clipboard.writeText(JSON.stringify(o, null, 1)).then(() => $('copied').textContent = 'Copied. Paste it into a note to keep it.', () => $('copied').textContent = 'The browser blocked the copy. Try again.');
    }
    case 'restore': {
      const raw = prompt('Paste your copied Court 2027 backup JSON:');
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') throw new Error();
        docs = parsed; pend = {}; flying = {}; keep(); draw();
        $('copied').textContent = 'Backup restored.';
      } catch (e) {
        $('copied').textContent = 'Invalid JSON backup. Nothing changed.';
      }
      return;
    }
    case 'reset-day': {
      if (!confirm('Clear all taps for ' + nice(sel, { month: 'short', day: 'numeric' }) + '?')) return;
      delete docs['d-' + sel]; delete pend['d-' + sel]; delete flying['d-' + sel];
      keep(); draw();
      $('copied').textContent = 'Cleared ' + nice(sel, { month: 'short', day: 'numeric' }) + '.';
      return;
    }
    case 'reset-all': {
      if (!confirm('Wipe ALL Court 2027 data and start completely fresh?')) return;
      docs = {}; pend = {}; flying = {};
      try { localStorage.removeItem(LS); } catch (e) {}
      draw();
      $('copied').textContent = 'All data cleared.';
      return;
    }
  }
});

/* text fields save as you type, after a short pause, to the day they were typed on */
const waits = new Map();
function commit(el) {
  const w = waits.get(el); if (!w) return; clearTimeout(w.t); waits.delete(el); w.run();
}
document.addEventListener('input', e => {
  const el = e.target, v = el.value, s = sel; let run;
  if (el.dataset.out) run = () => save('d-' + s, { [el.dataset.out]: { out: v } });
  else if (el.id === 'note') run = () => save('d-' + s, { note: v });
  else if (el.id === 'tomorrow') run = () => save('d-' + L.addDays(s, 1), { b1: { out: v } });
  else if (el.id === 'weeknote') { const w = L.weekStart(today); run = () => save('w-' + w, { note: v }); }
  else if (el.id === 'wake') run = () => save('d-' + s, v ? { wake: v, up: v >= '04:00' && v <= '10:00' } : { wake: null });
  if (!run) return;
  clearTimeout((waits.get(el) || {}).t); waits.set(el, { run, t: setTimeout(() => commit(el), 500) });
});
document.addEventListener('focusout', e => commit(e.target));
addEventListener('pagehide', () => [...waits.keys()].forEach(commit));
document.addEventListener('visibilitychange', () => { if (document.hidden) [...waits.keys()].forEach(commit); else { tick(); flush(); } });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input')) e.target.blur(); });
document.addEventListener('change', e => {
  const el = e.target;
  if (el.id === 'goto' && el.value) { go(el.value); el.value = ''; return show('today'); }
  if (el.id !== 'net-in' && el.id !== 'mrr-in') return;
  const raw = el.value.trim().replace(/[$,\s]/g, '').replace(/^\((.*)\)$/, '-$1'), m = /^(-?\d*\.?\d+)(k?)$/i.exec(raw);
  if (raw && !m) { $('merr').textContent = 'Use a number, like 12400, 12.4k or -800.'; return; }
  $('merr').textContent = 'Log it once, when the month closes.';
  save('m-' + MONTHS[month], { [el.id === 'net-in' ? 'net' : 'mrr']: raw ? +m[1] * (m[2] ? 1000 : 1) : null });
});

addEventListener('hashchange', () => show(location.hash.slice(1)));
show(location.hash.slice(1));
setInterval(() => { if (view === 'today') tick(); else if (L.dayKey(now()) !== today) { const f = sel === today; today = L.dayKey(now()); if (f) sel = today; draw(); } }, 1000);
connect();
}
