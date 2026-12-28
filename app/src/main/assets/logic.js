// Pure course, bag and planning maths. No screen code, so it can be tested in Node.
(function (root) {
  const C = root.COURSE || (typeof COURSE !== 'undefined' ? COURSE : null);
  const YD = C.yd, R = 6378137;
  const TEES = ['Blue', 'White', 'Silver', 'Red'];

  // Every club the app knows, with its usual share of a 7-iron distance.
  // The shares are only used to fill gaps between distances you give.
  // A fourth value is the short button label, where it differs from the saved id.
  const CLUBS = [
    ['D', 'Driver', 1.47], ['3W', '3-wood', 1.36], ['5W', '5-wood', 1.29], ['7W', '7-wood', 1.23],
    ['3H', '3-hybrid', 1.27], ['4H', '4-hybrid', 1.21], ['5H', '5-hybrid', 1.15],
    ['3I', '3-iron', 1.25], ['4I', '4-iron', 1.19], ['5I', '5-iron', 1.13], ['6I', '6-iron', 1.07],
    ['7I', '7-iron', 1], ['8I', '8-iron', 0.92], ['9I', '9-iron', 0.84],
    ['PW', 'Pitching wedge', 0.76], ['GW', '52° wedge', 0.67, '52°'], ['SW', '56° wedge', 0.57, '56°'], ['LW', '60° wedge', 0.47, '60°'],
  ];
  const DEFAULT_ON = ['D', '3W', '5W', '4H', '5I', '6I', '7I', '8I', '9I', 'PW', 'GW', 'SW', 'LW'];
  const share = id => CLUBS.find(c => c[0] === id)[2];
  const clubName = id => CLUBS.find(c => c[0] === id)[1];

  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) * YD;
  function toMap(lat, lon) {
    const x = lon * Math.PI / 180 * R, y = R * Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360));
    return [(x - C.x0) / C.s, (C.y0 - y) / C.s];
  }
  function toGps(p) {
    const x = C.x0 + p[0] * C.s, y = C.y0 - p[1] * C.s;
    return [(2 * Math.atan(Math.exp(y / R)) - Math.PI / 2) * 180 / Math.PI, x / R * 180 / Math.PI];
  }
  // Point on the line of play, d yards back from the centre of the green.
  function along(h, d) {
    const r = h.route;
    for (let i = 0; i < r.length - 1; i++) {
      const s = dist(r[i], r[i + 1]);
      if (d <= s || i === r.length - 2) {
        const t = d / s;
        return [r[i][0] + (r[i + 1][0] - r[i][0]) * t, r[i][1] + (r[i + 1][1] - r[i][1]) * t];
      }
      d -= s;
    }
  }
  // Yards back from the green, along the line of play, of the closest point to p.
  function progress(h, p) {
    let best = [1e9, 0], run = 0;
    for (let i = 0; i < h.route.length - 1; i++) {
      const a = h.route[i], b = h.route[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
      const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L));
      const off = dist(p, [a[0] + dx * t, a[1] + dy * t]), s = dist(a, b);
      if (off < best[0]) best = [off, run + s * t];
      run += s;
    }
    return { off: best[0], back: best[1] };
  }
  // Front, centre and back of the green on the line from p through its centre.
  function greenFrom(h, p) {
    const c = h.c, D = dist(p, c), L = Math.hypot(c[0] - p[0], c[1] - p[1]);
    if (L < 1e-6) return { front: 0, centre: 0, back: 0 };
    const u = [(c[0] - p[0]) / L, (c[1] - p[1]) / L], hits = [], g = h.green;
    for (let i = 0; i < g.length; i++) {
      const a = g[i], b = g[(i + 1) % g.length], ex = b[0] - a[0], ey = b[1] - a[1];
      const det = u[0] * ey - u[1] * ex;
      if (Math.abs(det) < 1e-9) continue;
      const wx = a[0] - p[0], wy = a[1] - p[1];
      const t = (wx * ey - wy * ex) / det, s = (wx * u[1] - wy * u[0]) / det;
      if (s >= 0 && s < 1) hits.push(t * YD);
    }
    const ahead = hits.filter(t => t > 0);
    if (!ahead.length) return { front: D, centre: D, back: D };
    return { front: hits.some(t => t < 0) ? 0 : Math.min(...ahead), centre: D, back: Math.max(...ahead) };
  }

  const median = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  // What the app believes each club goes, and where that number comes from.
  // Your own number counts as five shots; measured shots gradually take over.
  function distances(bag) {
    const known = {};
    for (const [id] of CLUBS) {
      const b = bag[id] || {}, shots = (b.shots || []).slice(-20);
      if (shots.length && b.yds) known[id] = { yds: (b.yds * 5 + median(shots) * shots.length) / (5 + shots.length), from: 'mixed', n: shots.length };
      else if (shots.length) known[id] = { yds: median(shots), from: 'shots', n: shots.length };
      else if (b.yds) known[id] = { yds: b.yds, from: 'you', n: 0 };
    }
    const pts = Object.entries(known).map(([id, k]) => [share(id), k.yds / share(id)]).sort((a, b) => a[0] - b[0]);
    const scale = x => {
      if (x <= pts[0][0]) return pts[0][1];
      for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) {
        const span = pts[i][0] - pts[i - 1][0];
        return span ? pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * (x - pts[i - 1][0]) / span : pts[i][1];
      }
      return pts[pts.length - 1][1];
    };
    const out = [];
    for (const [id, name, sh, tag = id] of CLUBS) {
      if (known[id]) out.push({ id, name, tag, on: !!(bag[id] || {}).on, ...known[id], yds: Math.round(known[id].yds) });
      else out.push({ id, name, tag, on: !!(bag[id] || {}).on, yds: pts.length ? Math.round(scale(sh) * sh) : null, from: 'guess', n: 0 });
    }
    return out;
  }
  const playable = bag => distances(bag).filter(c => c.on && c.yds).sort((a, b) => b.yds - a.yds);
  const nearest = (clubs, d) => clubs.reduce((m, c) => !m || Math.abs(c.yds - d) < Math.abs(m.yds - d) ? c : m, null);

  // Suggested clubs from `back` yards out. Avoids finishing in water that crosses
  // the hole and avoids running through a dogleg from the tee.
  function plan(h, back, bag, opts) {
    const clubs = playable(bag), shots = [], trusted = opts && opts.trusted;
    if (!clubs.length) return shots;
    const cross = h.cross.filter(w => w[1] < back);
    let left = back, tee = !opts || opts.tee !== false;
    for (let i = 0; i < 7 && left > 0; i++) {
      const usable = tee ? clubs : clubs.filter(c => c.id !== 'D');
      if (!usable.length) break;
      if (h.par === 3 || left <= usable[0].yds + 8) {
        const c = nearest(usable, left);
        const warn = cross.some(w => w[1] < left && left - c.yds > w[0] - 6);
        const why = warn ? 'You may not carry the water. Lay up if in doubt.' : left < 40 ? `Chip from ${Math.round(left)}.` : c.yds - left > 12 ? `Easy swing from ${Math.round(left)}.` : left - c.yds > 12 ? 'May come up short.' : 'At the green.';
        shots.push({ club: c, from: left, left: 0, why });
        break;
      }
      let best = null;
      for (const c of usable) {
        const land = left - c.yds;
        if (land < 0 || c.yds < 60) continue;
        // Need 12 yards of room either side of water.
        if (cross.some(w => w[1] < left && land < w[1] + 12 && land > w[0] - 12)) continue;
        if (tee && h.corner && land < h.corner - 15) continue;
        let cost = land;
        if (h.side.some(w => land > w[0] && land < w[1])) cost += 12;
        if (land < 60) cost += (60 - land) * 0.7;
        if (tee && c.id === 'D') cost += 10;
        if (tee && c.id === trusted) cost -= 25;
        if (!best || cost < best.cost) best = { c, land, cost };
      }
      if (!best) { const c = usable[usable.length - 1]; best = { c, land: Math.max(0, left - c.yds) }; }
      const next = cross.filter(w => w[1] < left).sort((a, b) => b[1] - a[1])[0];
      let why = 'Leaves ' + Math.round(best.land) + '.';
      if (next && best.land >= next[1]) why = 'Short of the water, leaves ' + Math.round(best.land) + '.';
      else if (next && best.land < next[0]) why = 'Carries the water, leaves ' + Math.round(best.land) + '.';
      else if (tee && h.corner && best.land < h.corner + 40) why = 'To the corner, leaves ' + Math.round(best.land) + '.';
      shots.push({ club: best.c, from: left, left: best.land, why });
      left = best.land; tee = false;
    }
    return shots;
  }

  // Hazards still ahead of you, as yards to reach and to clear.
  const hazards = (h, back) => h.rows.filter(r => !h.cross.some(w => w[1] === r[2]) || r[2] < back).map(([name, near, far]) => ({ name, reach: Math.round(back - far), clear: Math.round(back - near) }))
    .filter(z => z.clear > 0).map(z => ({ ...z, reach: Math.max(0, z.reach) })).sort((a, b) => a.reach - b.reach);

  function stats(rounds, holeOf) {
    const by = {}, t = { fw: 0, fwN: 0, l: 0, r: 0, putts: 0, puttN: 0, pen: 0 };
    for (const rd of rounds) for (const n in rd.holes) {
      const s = rd.holes[n];
      if (!s.score) continue;
      const par = s.par || holeOf(+n).par, b = by[n] || (by[n] = { n: +n, plays: 0, over: 0, putts: 0 });
      b.plays++; b.over += s.score - par;
      if (s.putts != null) { t.putts += s.putts; t.puttN++; }
      t.pen += s.pen || 0;
      if (s.tee) { t.fwN++; if (s.tee === 'hit') t.fw++; if (s.tee === 'left') t.l++; if (s.tee === 'right') t.r++; }
    }
    return { holes: Object.values(by).map(b => ({ ...b, avg: b.over / b.plays })).sort((a, b) => b.avg - a.avg), t };
  }

  const api = { TEES, CLUBS, DEFAULT_ON, clubName, dist, toMap, toGps, along, progress, greenFrom, distances, playable, nearest, plan, hazards, stats };
  root.Logic = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
