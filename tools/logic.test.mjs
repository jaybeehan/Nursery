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
