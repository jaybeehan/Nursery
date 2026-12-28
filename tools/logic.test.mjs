import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const dir = new URL('../app/src/main/assets/', import.meta.url);
const ctx = vm.createContext({});
for (const f of ['course.js', 'logic.js']) vm.runInContext(fs.readFileSync(new URL(f, dir), 'utf8'), ctx);
const L = ctx.Logic, C = vm.runInContext('COURSE', ctx);
const bagOf = d => Object.fromEntries(L.CLUBS.map(c => [c[0], { on: L.DEFAULT_ON.includes(c[0]), yds: d[c[0]] ?? null, shots: [] }]));

test('course matches the printed card', () => {
  const sum = i => C.holes.reduce((a, h) => a + h.tees[i][1], 0);
  assert.deepEqual([0, 1, 2, 3].map(sum), [6444, 6005, 5817, 5123]);
  assert.equal(C.holes.reduce((a, h) => a + h.par, 0), 71);
});
test('map and GPS positions convert both ways', () => {
  const p = [1234, 987], [lat, lon] = L.toGps(p), q = L.toMap(lat, lon);
  assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-3);
  assert.ok(lat > 52.50 && lat < 52.52 && lon > -113.75 && lon < -113.73);
});
test('front, centre and back are in order from every tee', () => {
  for (const h of C.holes) for (const t of h.tees) { const g = L.greenFrom(h, [t[2], t[3]]); assert.ok(g.front < g.centre && g.centre < g.back, `hole ${h.n}`); assert.ok(g.back - g.front > 12 && g.back - g.front < 62, `hole ${h.n}`); }
});
test('one distance fills the bag and stays in order', () => {
  const d = Object.fromEntries(L.distances(bagOf({ '7I': 150 })).map(c => [c.id, c.yds]));
  assert.equal(d['7I'], 150); assert.ok(d.D > d['3W'] && d['3W'] > d['5I'] && d['5I'] > d['7I'] && d['7I'] > d.PW && d.PW > d.SW);
});
test('measured shots pull a distance towards them', () => {
  const b = bagOf({ '7I': 150 }); b['7I'].shots = [140, 140, 140, 140, 140];
  assert.equal(L.distances(b).find(c => c.id === '7I').yds, 145);
});
test('no distances means no plan', () => assert.equal(L.plan(C.holes[0], 326, bagOf({})).length, 0));
test('plans reach the green and never lay up in crossing water', () => {
  for (const seven of [110, 125, 140, 150, 165, 180]) for (const h of [...C.holes, C.alt11]) for (const t of h.tees) {
    const p = L.plan(h, t[1], bagOf({ '7I': seven }));
    assert.equal(p.at(-1).left, 0, `hole ${h.n} ${t[0]} 7i ${seven}`);
    for (const s of p.slice(0, -1)) for (const [n, f] of h.cross) if (f < t[1]) assert.ok(s.left < n || s.left > f, `hole ${h.n} ${t[0]} 7i ${seven} leaves ${s.left}`);
  }
});
test('wedges are named by loft and step down evenly', () => {
  const w = L.distances(bagOf({ '7I': 150 })).filter(c => ['PW', 'GW', 'SW', 'LW'].includes(c.id));
  assert.equal(w.map(c => c.tag).join(' '), 'PW 52° 56° 60°'); assert.ok(w.every(c => c.on));
  for (let i = 1; i < 4; i++) assert.ok(w[i - 1].yds - w[i].yds >= 10 && w[i - 1].yds - w[i].yds <= 18);
});
test('handicap follows the World Handicap System tables', () => {
  const o = (score, i = 0) => ({ date: `2026-06-${String(i + 1).padStart(2, '0')}`, score, rating: 71, slope: 113 });
  assert.equal(L.handicap([], [o(91), o(92)]).index, null);
  assert.equal(L.handicap([], [o(91), o(92), o(95)]).index, 18);            // lowest 20.0, less 2
  assert.equal(L.handicap([], [91, 92, 95, 96, 97, 99].map(o)).index, 19.5); // average of lowest two, less 1
  const many = Array.from({ length: 25 }, (_, i) => o(i < 5 ? 70 : 85 + (i % 10), i)), h = L.handicap([], many);
  assert.equal(h.used, 8); assert.equal(h.index, 15.5);                      // old low rounds have dropped out
  assert.equal(L.courseHandicap(18, 'White'), 20);
  assert.equal(L.cap(4, 2, 20), 8); assert.equal(L.cap(4, 3, 20), 7); assert.equal(L.cap(5, 1, null), 10);
});
test('blow-up holes are capped, and part rounds and Red are not counted', () => {
  const holes = Object.fromEntries(C.holes.map(h => [h.n, { par: h.par, score: h.par + 1 }])), rd = (tee, x) => ({ date: '2026-07-01', tee, holes: { ...holes, ...x } });
  const a = L.handicap([rd('White', { 1: { par: 4, score: 14 } })], []).diffs[0], b = L.handicap([rd('White', { 1: { par: 4, score: 9 } })], []).diffs[0];
  assert.equal(a, b);
  const part = { date: '2026-07-01', tee: 'White', holes: { 1: { par: 4, score: 5 } } };
  assert.equal(L.handicap([part, rd('Red', {})], []).skipped, 2);
});
test('a total with no rating is skipped, not counted', () => {
  const h = L.handicap([], [{ date: '2024-05-13', score: 96 }, { date: '2024-05-26', score: 96, rating: 70.8, slope: 126 }]);
  assert.equal(h.skipped, 1); assert.equal(h.count, 1); assert.equal(h.diffs[0], 22.6);
});
test('logged clubs give distances only when they look like normal shots', () => {
  const clubs = [{ id: 'D', yds: 220 }, { id: '7I', yds: 150 }], at = y => [1000, 1000 + y / C.yd];
  const x = L.shotYards([{ c: 'D', p: at(0) }, { c: '7I', p: at(225) }, { c: '7I', p: at(265) }, { c: '7I' }, { c: 'D', p: at(500) }], clubs);
  assert.equal(x.map(s => s.yds).join(), '225,40,,,'); assert.equal(x.map(s => s.full).join(), 'true,false,false,false,false');
  assert.equal(L.shotYards(undefined, clubs).length, 0);
});
test('tee clubs count scored par 4s and 5s, and skip a first shot logged away from the tee', () => {
  const h1 = C.holes[0], tee = h1.tees[1].slice(2), rd = { holes: { 1: { par: 4, score: 5, shots: [{ c: 'D', p: tee }] }, 2: { par: 4, score: 6, shots: [{ c: 'D' }] }, 3: { par: 3, score: 3, shots: [{ c: '7I' }] }, 4: { par: 4, shots: [{ c: 'D' }] }, 7: { par: 4, score: 4, shots: [{ c: '9I', p: C.holes[6].c }] }, 8: { par: 4, score: 4 } } };
  const t = L.teeClubs([rd], n => C.holes[n - 1]);
  assert.equal(t.length, 1); assert.equal(t[0].plays, 2); assert.equal(t[0].avg, 1.5);
});
test('the green ends the last shot, and an estimated club gets more room', () => {
  const at = y => [1000, 1000 + y / C.yd], shots = [{ c: '7I', p: at(0) }];
  assert.equal(L.shotYards(shots, [{ id: '7I', yds: 200, from: 'guess' }], at(140))[0].full, true);
  assert.equal(L.shotYards(shots, [{ id: '7I', yds: 200, from: 'you' }], at(140))[0].full, false);
  assert.equal(L.shotYards(shots, [{ id: '7I', yds: 150 }])[0].yds, null);
  for (const h of C.holes) { assert.equal(L.offGreen(h, h.c), 0); assert.ok(L.offGreen(h, L.along(h, 100)) > 50); }
});
