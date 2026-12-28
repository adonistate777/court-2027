// node test.js
const L = require('./logic.js'), A = require('assert');
const W = { body: 1, ship: 1, b1: { done: 1 }, b2: { done: 1 }, fast: 1 };
const F = { ...W, b3: { done: 1 }, sugar: 1, social: 1, clean: 1, up: 1, move: 1 };
const days = o => k => o[k];
const seq = (s, end = '2027-03-10') => { const o = {}; [...s].reverse().forEach((c, i) => { if (c === 'w') o[L.addDays(end, -i)] = W; }); return [days(o), end, L.addDays(end, -s.length + 1)]; };

A.equal(L.score({}), 0); A.equal(L.score(F), 100);
A.equal(L.score(W), 70); A(L.won(W));
A(!L.won({ ...F, body: 0 }), 'no pushups, no win');
A.equal(L.score({ sugar: 1 }), 0, 'half a zone scores nothing');
A(!L.won({ body: 1, fast: 1, sugar: 1, social: 1, clean: 1, up: 1, move: 1 }), 'health alone cannot win');

const c = s => L.chain(...seq(s));
A.deepEqual(c('wwww'), { n: 4, risk: false });
A.deepEqual(c('www-'), { n: 3, risk: false }, 'today still open');
A.deepEqual(c('ww--'), { n: 2, risk: true }, 'missed yesterday, today decides');
A.deepEqual(c('ww---'), { n: 0, risk: false }, 'two misses end it');
A.deepEqual(c('ww-ww'), { n: 4, risk: false }, 'one miss forgiven');
A.deepEqual(c('ww--ww'), { n: 2, risk: false });
A.deepEqual(c('-'), { n: 0, risk: false });
A.equal(L.bestChain(...seq('www--ww-w-')), 3); A.equal(L.bestChain(...seq('ww-ww')), 4);

const C = (...n) => { const o = {}; n.forEach(i => o[L.addDays('2027-03-10', -i)] = { clean: 1 }); return days(o); };
A.equal(L.cleanRun(C(0, 1, 2, 4), '2027-03-10'), 3); A.equal(L.cleanRun(C(1, 2), '2027-03-10'), 2);
A.equal(L.cleanRun(C(2, 3), '2027-03-10'), 0); A.equal(L.bestClean(C(0, 2, 3, 4), '2027-03-10', '2027-03-01'), 3);

const T = (y, m, d, h = 0, mi = 0) => Date.UTC(y, m, d, h, mi) - 8 * L.H;
A.equal(L.dayKey(T(2027, 0, 2, 2, 30)), '2027-01-01', '2:30 AM is still yesterday');
A.equal(L.dayKey(T(2027, 0, 1, 1, 0)), '2026-12-31'); A.equal(L.dayKey(T(2027, 0, 2, 4, 0)), '2027-01-02');
A.equal(L.addDays('2027-03-14', 1), '2027-03-15'); A.equal(L.addDays('2027-11-07', 1), '2027-11-08');
A.equal(L.addDays('2026-12-31', 1), '2027-01-01');
A.equal(L.weekStart('2027-01-03'), '2026-12-28'); A.equal(L.weekStart('2027-01-04'), '2027-01-04');

let s = L.stopInfo(T(2027, 0, 5, 11, 30), 0); A.equal(s.room, 3); A.equal(s.left, 4.5 * L.H); A.equal(s.floorBy, T(2027, 0, 5, 13));
A.equal(L.stopInfo(T(2027, 0, 5, 11, 31), 0).room, 2); A.equal(L.stopInfo(T(2027, 0, 5, 17), 0).room, 0);
A.equal(L.stopInfo(T(2027, 0, 5, 10), 2).room, 1);
A.equal(L.remaining({ len: 90, start: 0 }, 30 * L.MIN), 60 * L.MIN);
A.equal(L.remaining({ len: 90, start: 0, paused: 10 * L.MIN, held: 5 * L.MIN }, 99 * L.MIN), 85 * L.MIN);
A.deepEqual(L.foodWindow('09:30'), ['12:30', '22:30']); A.equal(L.foodWindow(''), null);

const M = (...n) => L.money(n.map(net => ({ net })));
A.deepEqual(M(null, null), { avg: null, count: 0, best: 0, tier: 0 });
A.equal(M(1, 1, -5, 1, 1, 1).best, 3); A.equal(M(5, null, 5).best, 1);
A.equal(M(0, 0, 100000).tier, 2, 'one spike does not make Tier 3'); A.equal(M(12000, 10000, 11000).tier, 1);

A.deepEqual(L.merge({ b1: { out: 'x', done: true } }, { b1: { done: false } }), { b1: { out: 'x', done: false } });
A.deepEqual(L.merge({ timer: null }, { timer: { a: 1 } }), { timer: { a: 1 } });
A.deepEqual(L.merge({ timer: { a: 1 } }, { timer: null }), { timer: null });
console.log('all passed');
