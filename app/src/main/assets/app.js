'use strict';
const L = Logic, $ = s => document.querySelector(s), view = $('#view');
const Droid = window.Android || null;
const REPO = 'jaybeehan/nursery';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* ---------- saved data ---------- */
const fresh = () => ({ v: 1, lofts: true, tee: 'White', par6: false, trusted: '', awake: true, offset: [0, 0], greens: {}, notes: {}, round: null, rounds: [], other: [],
  bag: Object.fromEntries(L.CLUBS.map(c => [c[0], { on: L.DEFAULT_ON.includes(c[0]), yds: null, shots: [] }])) });
function tidy(d) {
  const f = fresh(), o = { ...f, ...(d && typeof d === 'object' ? d : {}) };
  o.bag = { ...f.bag, ...(o.bag || {}) };
  for (const k in o.bag) o.bag[k] = { on: false, yds: null, ...o.bag[k], shots: Array.isArray(o.bag[k].shots) ? o.bag[k].shots : [] };
  // Versions 1 and earlier had gap, sand and lob wedges. They are now 52, 56 and 60, all carried.
  if (d && !d.lofts) { for (const k of ['GW', 'SW', 'LW']) o.bag[k].on = true; o.lofts = true; }
  if (!Array.isArray(o.rounds)) o.rounds = [];
  if (!Array.isArray(o.other)) o.other = [];
  if (!Array.isArray(o.offset)) o.offset = [0, 0];
  if (!L.TEES.includes(o.tee)) o.tee = 'White';
  return o;
}
let S;
try { S = tidy(JSON.parse((Droid ? Droid.load() : localStorage.getItem('nursery')) || 'null')); } catch (e) { S = fresh(); }
function save() {
  const t = JSON.stringify(S);
  try { Droid ? Droid.save(t) : localStorage.setItem('nursery', t); } catch (e) { toast('Could not save'); }
}

/* ---------- screen state ---------- */
const U = { tab: 'play', hole: S.round ? S.round.at || 1 : 1, seg: 'map', gps: null, gpsOn: false, target: null, club: null, start: null, v: null, tool: 'arrow', editRound: null };
const holeOf = n => n === 11 && S.par6 ? COURSE.alt11 : COURSE.holes[n - 1];
const teeOf = h => h.tees.find(t => t[0] === S.tee);
let toastT;
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2600); }

function render() {
  document.querySelectorAll('#tabs button').forEach(b => b.dataset.tab === U.tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  view.className = U.tab === 'play' && U.seg !== 'notes' ? 'fixed' : '';
  const y = view.scrollTop;
  ({ play, card, bag, more })[U.tab]();
  view.scrollTop = y;
}
$('#tabs').onclick = e => { const t = e.target.dataset.tab; if (t) { view.onclick = null; U.tab = t; U.editRound = null; U.addScore = false; render(); view.scrollTop = 0; } };

/* ---------- where you are ---------- */
function origin(h) {
  const t = teeOf(h);
  if (U.gpsOn && U.gps) {
    const pr = L.progress(h, U.gps.p);
    if (pr.off < 120 && L.dist(U.gps.p, h.c) < Math.max(...h.tees.map(x => x[1])) + 120) return { p: U.gps.p, gps: true, back: pr.back, off: pr.off };
    return { p: [t[2], t[3]], gps: false, back: t[1], away: true };
  }
  return { p: [t[2], t[3]], gps: false, back: t[1] };
}
window.onGps = (lat, lon, acc) => {
  const p = L.toMap(lat, lon);
  U.gps = { raw: p, p: [p[0] + S.offset[0], p[1] + S.offset[1]], acc: Math.round(acc * 1.0936), t: Date.now() };
  if (U.wait && Date.now() > U.wait.until) U.wait = null;
  if (U.wait && fixed()) { U.wait.shot.p = spot(U.gps.p); U.wait = null; save(); }
  if (U.tab === 'play' && U.seg === 'map' && !drag.size) {  drawPlay(); }
};
window.onGpsState = m => { if (m !== 'on') { U.gpsOn = false; U.gps = null; if (m) toast(m); if (U.tab === 'play') render(); } };
// A reading good enough to measure from. The first moment after the phone wakes still holds the last place it knew.
const fixed = () => U.gpsOn && U.gps && U.gps.acc <= 15 && Date.now() - U.gps.t < 4000;
const spot = p => p.map(x => Math.round(x * 10) / 10);
// A round turns GPS on by itself, unless you switched it off.
const roundGps = () => { if (Droid && S.round && S.gps !== false && !U.gpsOn) { U.gpsOn = true; Droid.gpsOn(); } };
let webWatch = null;
function toggleGps() {
  U.gpsOn = !U.gpsOn; U.gps = null; U.target = null; S.gps = U.gpsOn; save();
  if (Droid) U.gpsOn ? Droid.gpsOn() : Droid.gpsOff();
  else if (navigator.geolocation) {
    if (U.gpsOn) webWatch = navigator.geolocation.watchPosition(x => onGps(x.coords.latitude, x.coords.longitude, x.coords.accuracy), () => onGpsState('No location available'), { enableHighAccuracy: true });
    else navigator.geolocation.clearWatch(webWatch);
  }
  render();
}

/* ---------- play ---------- */
function go(n) {
  U.hole = (n + 17) % 18 + 1; U.target = null; U.club = null; U.ring = null; U.v = null; U.start = null;
  if (S.round) { S.round.at = U.hole; save(); }
  render();
}
function play() {
  const h = holeOf(U.hole), t = teeOf(h);
  view.innerHTML = `<div class="hole"><button id="prev" aria-label="Previous hole">‹</button><button class="num" id="pick" aria-label="Choose hole">${h.n}</button>
    <div class="info"><b>Par ${h.par}</b> &nbsp;Handicap ${h.hcp}<br>${t[1]} yards from ${S.tee}</div><button id="next" aria-label="Next hole">›</button></div>
    <div class="seg">${[['map', 'Map'], ['green', 'Green'], ['notes', 'Notes']].map(([k, n]) => `<button data-seg="${k}" class="${U.seg === k ? 'on' : ''}">${n}</button>`).join('')}</div><div id="body" style="display:contents"></div>`;
  $('#prev').onclick = () => go(U.hole - 1); $('#next').onclick = () => go(U.hole + 1);
  $('#pick').onclick = pickHole;
  $('.seg').onclick = e => { if (e.target.dataset.seg) { U.seg = e.target.dataset.seg; render(); } };
  ({ map: mapSeg, green: greenSeg, notes: notesSeg })[U.seg]();
}
const TEE_COLOUR = { Blue: '#2456a6', White: '#fff', Silver: '#a9b0b5', Red: '#b8281f' };
const teeDot = t => `<i class="dot" style="background:${TEE_COLOUR[t]}"></i>`;
// Changing tees also changes the round in progress, so its record stays right.
function setTee(t) { S.tee = t; if (S.round) S.round.tee = t; U.v = null; U.target = null; U.club = null; save(); }
function pickHole() {
  view.className = '';
  view.innerHTML = `<div class="page"><h1>Go to hole</h1><div class="opt">${COURSE.holes.map(h => `<button data-n="${h.n}" style="flex:0 0 30%;min-height:58px;font-size:20px" class="${h.n === U.hole ? 'on' : ''}">${h.n}</button>`).join('')}</div></div>`;
  view.onclick = e => { const n = e.target.dataset.n; if (n) { view.onclick = null; go(+n); } };
}
function mapSeg() {
  $('#body').innerHTML = `<div class="fcb" id="fcb"></div><div id="map"><svg aria-label="Map of the hole. Tap to measure."></svg><div class="chip" id="chip"></div><button class="fit" id="fit">Reset</button><button id="log" class="main" hidden></button><div class="float"><button id="shot" hidden></button><button id="gps"></button></div></div><div class="panel" id="panel"></div>`;
  $('#fit').onclick = () => { U.v = null; U.target = null; U.club = null; U.ring = null; drawPlay(); };
  $('#gps').onclick = toggleGps;
  bindMap($('#map')); buildMap(); drawPlay();
}
// The whole hole from your tee to the back of the green, played up the screen.
// `every` keeps all four tees in view, for the printed booklet.
function fitView(h, W, H, every) {
  const tee = every ? h.tees.reduce((a, b) => b[1] > a[1] ? b : a) : teeOf(h);
  const r = h.route, g = h.c, t = tee.slice(2), a = -Math.PI / 2 - Math.atan2(g[1] - t[1], g[0] - t[0]), c = Math.cos(a), s = Math.sin(a);
  const q = r.filter(p => L.progress(h, p).back < tee[1]).concat(every ? h.tees.map(x => x.slice(2)) : [t]).map(p => [c * p[0] - s * p[1], s * p[0] + c * p[1]]);
  const x = q.map(p => p[0]), y = q.map(p => p[1]), x0 = Math.min(...x), x1 = Math.max(...x), y0 = Math.min(...y), y1 = Math.max(...y), pad = (h.depth / 2 + 7) / COURSE.yd;
  const k = Math.min((H - 30) / (y1 - y0 + pad), W / (x1 - x0 + 62 / COURSE.yd));
  return { a, k, x: W / 2 - k * (x0 + x1) / 2, y: (H - k * (y1 - y0 + pad)) / 2 - 4 + pad * k - k * y0 };
}
const toScreen = (v, p) => { const c = Math.cos(v.a) * v.k, s = Math.sin(v.a) * v.k; return [c * p[0] - s * p[1] + v.x, s * p[0] + c * p[1] + v.y]; };
const fromScreen = (v, q) => { const c = Math.cos(v.a) / v.k, s = Math.sin(v.a) / v.k, x = q[0] - v.x, y = q[1] - v.y; return [c * x + s * y, -s * x + c * y]; };
const blobs = (t, f, dx, dy) => { let d = ''; for (let i = 0; i < t.length; i += 3) { const r = t[i + 2] * f, x = t[i] + dx, y = t[i + 1] + dy; d += `M${(x - r).toFixed(1)} ${y.toFixed(1)}a${r.toFixed(1)} ${r.toFixed(1)} 0 1 0 ${(2 * r).toFixed(1)} 0a${r.toFixed(1)} ${r.toFixed(1)} 0 1 0 ${(-2 * r).toFixed(1)} 0`; } return d; };
// One hole on its own, as a yardage booklet would draw it. `a` is the turn, so light always falls from the top left.
function holeArt(h, a) {
  const q = h.art, ns = 'vector-effect="non-scaling-stroke"', green = 'M' + h.green.map(p => p.join(' ')).join('L') + 'Z';
  const lit = [-(Math.cos(a) + Math.sin(a)) * 3.2, (Math.sin(a) - Math.cos(a)) * 3.2];
  return `<path d="${q.land}" fill="#79a765" stroke="#4d7c47" stroke-width="2" ${ns}/>${q.reed ? `<path d="${q.reed}" fill="#a9ad6c" fill-rule="evenodd"/>` : ''}<path d="${q.fair}" fill="#a9d088" stroke="#8fbd70" ${ns}/><path d="${q.pads}" fill="#a9d088" stroke="#5f8f52" ${ns}/>` +
    (q.ditch ? `<path d="${q.ditch}" fill="#8f7a52" stroke="#5f5135" ${ns}/>` : '') + (q.hollow ? `<path d="${q.hollow}" fill="#a8b27a" stroke="#6f7c4c" ${ns}/>` : '') + `<path d="${q.water}" fill="#4f97c9" fill-rule="evenodd" stroke="#2f6f9e" stroke-width="1.5" ${ns}/>` +
    (q.sand ? `<path d="${q.sand}" fill="#f0dfae" stroke="#a88d4c" ${ns}/>` : '') + (q.path ? `<path d="${q.path}" fill="#d9d3c3" stroke="#8f8a78" stroke-width=".7" ${ns}/>` : '') +
    `<path d="${green}" fill="#d9efb4" stroke="#bfe08f" stroke-width="${(5 / COURSE.yd).toFixed(1)}" stroke-linejoin="round"/><path d="${green}" fill="#d9efb4" stroke="#4d7c47" stroke-width="1.5" ${ns}/>` +
    `<path d="${blobs(q.trees, 1.05, -lit[0], -lit[1])}" fill="#3f6b3d"/><path d="${blobs(q.trees, 1, 0, 0)}" fill="#2f6a3a"/><path d="${blobs(q.trees, .55, lit[0], lit[1])}" fill="#4d8d50"/>`;
}
function buildMap() { $('#map svg').innerHTML = '<g id="world"></g><g id="over"></g>'; const h = holeOf(U.hole); $('#world').innerHTML = holeArt(h, fitView(h, 400, 500).a); }
// The 100, 150 and 200 marks and the tees, in screen positions. `skip` is where the target and its two distances go.
function marks(h, v, from, skip) {
  let g = '';
  if (h.par > 3) for (const d of [100, 150, 200]) {
    const p = toScreen(v, L.along(h, d)), f = { 100: '#b8281f', 150: '#fff', 200: '#2456a6' }[d];
    if (d > from - 25 || skip.some(q => Math.hypot(p[0] - q[0], p[1] - q[1]) < 30)) continue;
    g += `<path d="M${p[0].toFixed(1)} ${(p[1] - 5).toFixed(1)}l5 5-5 5-5-5Z" fill="${f}" stroke="${d === 150 ? '#14231b' : '#fff'}" stroke-width="1.2"/>` + txt(p[0] + 10, p[1] + 4, d, { a: 'start', z: 12 });
  }
  for (const t of h.tees.filter(t => t[0] !== S.tee).concat([teeOf(h)])) { const p = toScreen(v, [t[2], t[3]]), me = t[0] === S.tee; g += `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${me ? 7 : 3.5}" fill="${TEE_COLOUR[t[0]]}" stroke="#14231b" stroke-width="${me ? 2.2 : 1}"/>`; }
  return g;
}
const txt = (x, y, s, o = {}) => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${o.a || 'middle'}" font-size="${o.z || 13}" font-weight="700" fill="${o.f || '#14231b'}" stroke="#fff" stroke-width="3.5" paint-order="stroke" stroke-linejoin="round">${esc(s)}</text>`;
// Water and sand the next shot can reach: yards to reach and to clear, down the left edge with a line to where it is.
const isTrouble = n => /pond|lake|creek|brook|water|sand/i.test(n) && !/bridge/i.test(n);
const inReach = (z, clubs) => isTrouble(z.name) && z.reach <= (clubs.length ? clubs[0].yds + 20 : 270);
function hazardMarks(h, v, back, W, H, clubs) {
  const at = L.hazards(h, back).filter(z => inReach(z, clubs)).map(z => {
    const name = /sand/.test(z.name) ? 'Sand' : /^dry/i.test(z.name) ? 'Dry creek' : (z.name.match(/pond|lake|creek|brook|water/i) || [z.name])[0].replace(/^./, c => c.toUpperCase());
    return { p: toScreen(v, L.along(h, back - (z.reach || z.clear))), s: z.reach === z.clear ? `${name} ${z.reach}` : z.reach ? `${name} ${z.reach}–${z.clear}` : `${name} to ${z.clear}` };
  }).filter(z => z.p[1] > 40 && z.p[1] < H - 10).sort((a, b) => b.p[1] - a.p[1]);
  let y = H - (S.round ? 74 : 12), g = '';
  for (const z of at) {
    y = Math.min(y, z.p[1] + 5); if (y < 66) break;
    const x = 12 + z.s.length * 7.6;
    if (z.p[0] > x) g += `<path d="M${x} ${(y - 5).toFixed(1)}L${z.p[0].toFixed(1)} ${z.p[1].toFixed(1)}" stroke="#1f5a85" stroke-width="1.4" stroke-dasharray="2 4"/>`;
    g += `<text x="8" y="${y.toFixed(1)}" font-size="14" font-weight="700" fill="#1f5a85" stroke="#fff" stroke-width="3.5" paint-order="stroke" stroke-linejoin="round" class="hz">${esc(z.s)}</text>`;
    y -= 19;
  }
  return g;
}
// The club in play: the one you picked, else the one that fits your target, else the suggestion.
const inPlay = (clubs, o, club) => clubs.find(x => x.id === U.ring) || (U.target ? L.nearest(clubs, L.dist(o.p, U.target)) : club);
function drawPlay() {
  const m = $('#map'); if (!m) return;
  const h = holeOf(U.hole), o = origin(h);
  const clubs = L.playable(S.bag), pl = L.plan(h, o.back, S.bag, { trusted: S.trusted, tee: !o.gps || o.back > teeOf(h)[1] - 25 });
  const first = pl[0], club = U.club ? clubs.find(x => x.id === U.club) : (first && first.club);
  // Target: where you tapped, else where the chosen club lands on the line of play.
  let target = U.target;
  if (!target && club) target = club.yds >= o.back - 8 ? h.c : L.along(h, o.back - club.yds);
  // The numbers and panel set how much room the map gets, so they go first.
  const f = L.greenFrom(h, o.p), base = o.gps ? f.centre : o.back; // From the tee use the card, so doglegs read as they play.
  $('#fcb').innerHTML = `<div><b>${Math.round(base - (f.centre - f.front))}</b>Front</div><div class="mid"><b>${Math.round(base)}</b>Centre</div><div><b>${Math.round(base + f.back - f.centre)}</b>Back</div>`;
  panel(h, o, clubs, pl, club, target);
  const W = m.clientWidth, H = m.clientHeight;
  if (!W || !H) return;
  if (!U.v || U.v.auto) U.v = { ...fitView(h, W, H), auto: true };
  const v = U.v, c = Math.cos(v.a) * v.k, s = Math.sin(v.a) * v.k;
  $('#world').setAttribute('transform', `matrix(${c} ${s} ${-s} ${c} ${v.x} ${v.y})`);
  const mid = (p, q) => [(p[0] + q[0]) / 2 - 24, (p[1] + q[1]) / 2], ts = target && toScreen(v, target);
  let g = marks(h, v, o.back, ts ? [ts, mid(toScreen(v, o.p), ts), mid(ts, toScreen(v, h.c))] : []);
  let chip = o.gps ? `GPS, within ${U.gps.acc} yds` : U.gpsOn ? (o.away ? `Not on this hole. Using ${S.tee} tee` : 'Finding you…') : '';
  U.spot = target ? toScreen(v, target) : null;
  // Everywhere the club in play reaches from you. A picked club stays while you move the target, so you can aim along it.
  const ring = inPlay(clubs, o, club);
  if (ring) {
    const p = toScreen(v, o.p), q = toScreen(v, target || h.c), R = ring.yds / COURSE.yd * v.k, at = Math.atan2(q[1] - p[1], q[0] - p[0]), n = ring.tag;
    g += `<circle id="ring" cx="${p[0]}" cy="${p[1]}" r="${R}" fill="#fff" fill-opacity=".1" stroke="#14231b" stroke-opacity=".55" stroke-width="5"/><circle cx="${p[0]}" cy="${p[1]}" r="${R}" fill="none" stroke="#ffd84d" stroke-width="2.5"/>`;
    // Label it on the ring, to the right if that is on screen: hazards are labelled down the left.
    const spots = [1, -1].flatMap(d => [85, 110, 60].map(w => { const t = at + d * w / Math.max(R, w); return [p[0] + R * Math.cos(t), p[1] + R * Math.sin(t)]; })), l = spots.find(z => z[0] > 34 && z[0] < W - 34 && z[1] > 62 && z[1] < H - 70);
    if (l) g += txt(l[0], l[1] - 8, n, { z: 14 });
  }
  g += hazardMarks(h, v, o.back, W, H, clubs);
  if (target) {
    const a = toScreen(v, o.p), b = toScreen(v, target), e = toScreen(v, h.c), d1 = L.dist(o.p, target), d2 = L.dist(target, h.c);
    g += `<path d="M${a.join(' ')}L${b.join(' ')}${d2 > 3 ? 'L' + e.join(' ') : ''}" fill="none" stroke="#fff" stroke-width="4"/><path d="M${a.join(' ')}L${b.join(' ')}${d2 > 3 ? 'L' + e.join(' ') : ''}" fill="none" stroke="#c2410c" stroke-width="2"/>`;
    if (club && !U.target) { const r = Math.max(9, club.yds * 0.07 / COURSE.yd * v.k); g += `<circle cx="${b[0]}" cy="${b[1]}" r="${r}" fill="#c2410c" fill-opacity=".18" stroke="#c2410c" stroke-dasharray="4 3"/>`; }
    g += `<circle cx="${b[0]}" cy="${b[1]}" r="10" fill="#fff" fill-opacity=".35" stroke="#c2410c" stroke-width="3.5"/>`;
    // Keep each number on screen, and out from under the box at the top left.
    const lab = (p, q, n) => { const L2 = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L2 < 40) return ''; const x = (p[0] + q[0]) / 2 - 24; let y = (p[1] + q[1]) / 2 + 5; if (y < 70 && y > -L2 / 2) y = 70; return txt(x, y, Math.round(n), { z: 18, f: '#9a3412' }); };
    g += lab(a, b, d1) + (d2 > 3 ? lab(b, e, d2) : '');
    if (U.target) chip = `${Math.round(d1)} to there, ${Math.round(d2)} left`;
  }
  if (o.gps) { const p = toScreen(v, o.p); g += `<circle cx="${p[0]}" cy="${p[1]}" r="9" fill="#1a73e8" stroke="#fff" stroke-width="3"/>`; }
  $('#over').innerHTML = g; $('#chip').textContent = chip; $('#chip').hidden = !chip; $('#fit').hidden = !(U.target || U.ring || !U.v.auto);
}
const about = c => (c.from === 'guess' ? '~' : '') + c.yds; // ~ marks a distance the app worked out
function panel(h, o, clubs, pl, club, target) {
  const hz = L.hazards(h, o.back).filter(z => !inReach(z, clubs) && z.reach > 0).slice(0, 2), P = $('#panel'), sc = $('.clubs') ? $('.clubs').scrollLeft : 0;
  let s = '';
  if (!clubs.length) s += `<p class="row"><span style="flex:1">Add a distance or two for club suggestions.</span><button id="toBag" class="main" style="flex:none">Set up bag</button></p>`;
  else {
    if (U.target) { const d = L.dist(o.p, U.target), n = L.nearest(clubs, d); s += d > clubs[0].yds + 15 ? `<p>That spot is ${Math.round(d)}, past your longest club (${clubs[0].yds}).</p>` : `<p><b>${esc(n.name)}</b> goes about ${n.yds}. That spot is ${Math.round(d)}.</p>`; }
    else if (U.club) s += `<p><b>${esc(club.name)}</b> goes about ${club.yds}.</p>`;
    else if (pl.length) { // The next shot in full, the rest in a line. What it leaves is just below.
      const w = pl[0].why.replace(/(, )?leaves \d+\.$/i, '').replace(/\.$/, '');
      s += `<p><b>${esc(pl[0].club.name)}</b> ${about(pl[0].club)}${w ? `, ${esc(w[0].toLowerCase() + w.slice(1))}` : ''}${pl.length > 1 ? `, then ${pl.slice(1).map(x => esc(x.club.name)).join(', ')}` : ''}</p>`;
    }
    const lf = target && L.dist(target, h.c) > h.depth / 2 + 3 ? L.greenFrom(h, target) : null;
    if (lf) s += `<p class="left"><span>Leaves</span> <b>${Math.round(lf.front)}</b> front <b>${Math.round(lf.centre)}</b> centre <b>${Math.round(lf.back)}</b> back</p>`;
    s += `<div class="clubs">${clubs.map(c => `<button data-c="${c.id}" class="${c.id === (inPlay(clubs, o, club) || {}).id ? 'on' : ''}">${c.tag}<small>${about(c)}</small></button>`).join('')}</div>`;
  }
  if (S.round && shotsOf(S.round, h).length) s += loggedRow(S.round, h);
  if (hz.length) s += `<p class="muted" style="margin:0 0 8px">${hz.map(z => `${esc(z.name)} <b>${z.reach === z.clear ? z.reach : z.reach + '–' + z.clear}</b>`).join(' &nbsp; ')}</p>`;
  P.innerHTML = s;
  if ($('.clubs')) { $('.clubs').scrollLeft = sc; $('.clubs').onclick = e => { const b = e.target.closest('button'); if (!b) return; U.club = U.ring = U.ring === b.dataset.c ? null : b.dataset.c; U.target = null; drawPlay(); }; }
  if ($('#toBag')) $('#toBag').onclick = () => { U.tab = 'bag'; render(); };
  $('#gps').textContent = U.gpsOn ? 'GPS on' : 'Use GPS'; $('#gps').className = U.gpsOn ? 'on' : '';
  $('#shot').hidden = !(U.gpsOn && clubs.length) || (!!S.round && !U.start); $('#shot').textContent = U.start ? 'I’m at my ball' : 'Measure a shot'; $('#shot').className = U.start ? 'main' : '';
  $('#shot').onclick = () => measure(club);
  // The club on the button: the one you picked, the one that fits your target, or the next one in the plan.
  const n = shotsOf(S.round, h).length, next = U.club ? club : clubs.find(x => x.id === U.ring) || ( U.target ? L.nearest(clubs, L.dist(o.p, U.target)) : ((!o.gps && pl[Math.min(n, pl.length - 1)]) || pl[0] || {}).club);
  // By the green, one tap ends the last shot. A cart stays off the green, so then it counts to the middle.
  const log = $('#log'), rec = (S.round && S.round.holes[h.n]) || {}, last = shotsOf(S.round, h).at(-1), off = o.gps ? L.offGreen(h, o.p) : 99, picked = U.club || U.ring || U.target;
  const atGreen = !picked && !rec.end && last && last.p && off < 25 && L.dist(last.p, h.c) > 30, done = !picked && rec.end;
  log.hidden = !(S.round && (next || done || atGreen));
  if (done) { log.textContent = 'Enter score'; log.onclick = () => { U.tab = 'card'; render(); view.scrollTop = 0; }; }
  else if (atGreen) { log.textContent = 'On the green'; log.onclick = () => { if (!fixed()) return toast('Waiting for GPS'); rec.end = spot(off === 0 ? U.gps.p : h.c); save(); drawPlay(); }; }
  else if (next) {
    log.textContent = `Hit ${next.tag}`;
    log.onclick = () => {
      const ok = o.gps && fixed(); logShot(S.round, h, next.id, ok ? U.gps.p : null);
      U.wait = !ok && U.gpsOn && !o.away ? { shot: shotsOf(S.round, h).at(-1), until: Date.now() + 15000 } : null;
      U.club = null; U.ring = null; U.target = null; toast(`Shot ${n + 1}: ${next.name}`); drawPlay();
    };
  }
  const un = $('#panel .undo'); if (un) un.onclick = () => { undoShot(S.round, h); drawPlay(); };
}
/* clubs used, always optional */
const shotsOf = (rd, h) => (rd && rd.holes[h.n] && rd.holes[h.n].shots) || [];
function logShot(rd, h, c, p) { const s = rd.holes[h.n] = { ...(rd.holes[h.n] || {}), par: h.par }; s.shots = [...(s.shots || []), p ? { c, p: spot(p) } : { c }]; delete s.end; save(); }
function undoShot(rd, h) { const s = rd.holes[h.n]; U.wait = null; if (s.end) delete s.end; else s.shots = s.shots.slice(0, -1); save(); }
const tagOf = id => { const c = L.CLUBS.find(c => c[0] === id); return c ? c[3] || c[0] : id; };
const loggedRow = (rd, h) => `<div class="logged"><span>${L.shotYards(shotsOf(rd, h), L.distances(S.bag), rd.holes[h.n].end).map(x => `<b>${esc(tagOf(x.c))}</b>${x.yds ? ' ' + x.yds : ''}`).join(' › ')}</span><button class="undo">Undo</button></div>`;
// At the end of a round, offers the normal-looking GPS distances to the bag in one question.
function learn(rd) {
  const clubs = L.distances(S.bag), got = Object.values(rd.holes).flatMap(s => L.shotYards(s.shots, clubs, s.end)).filter(x => x.full && S.bag[x.c]);
  if (!got.length || !confirm(`GPS measured ${got.length} normal shot${got.length > 1 ? 's' : ''}:\n\n${got.map(x => `${tagOf(x.c)} ${x.yds}`).join(', ')}\n\nAdd ${got.length > 1 ? 'them' : 'it'} to your bag distances?`)) return;
  for (const x of got) S.bag[x.c].shots = [...S.bag[x.c].shots, x.yds].slice(-40);
}
function measure(club) {
  if (!U.gps) return toast('Waiting for GPS');
  if (!U.start) {
    if (U.gps.acc > 15) return toast(`GPS is only good to ${U.gps.acc} yards. Try again in a moment`);
    if (!club) return toast('Pick a club first');
    U.start = { p: U.gps.p, id: club.id }; toast(`${club.name} from here. Tap again at your ball`); return drawPlay();
  }
  const d = Math.round(L.dist(U.start.p, U.gps.p)), id = U.start.id; U.start = null;
  if (d < 10 || d > 400) { toast(`${d} yards does not look like a shot. Not saved`); return drawPlay(); }
  if (confirm(`${L.clubName(id)}: ${d} yards.\n\nSave it to your bag? Choose Cancel for a mishit.`)) { S.bag[id].shots.push(d); S.bag[id].shots = S.bag[id].shots.slice(-40); save(); toast('Saved to your bag'); }
  drawPlay();
}
/* tap to measure, drag to move, pinch to zoom */
const drag = new Map(); let moved = 0, pinch = null, held = null; // held: the target circle is under this finger, offset from its middle
function bindMap(m) {
  drag.clear();
  const at = e => { const r = m.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  m.onpointerdown = e => { if (e.target.closest('button')) return; m.setPointerCapture(e.pointerId); drag.set(e.pointerId, at(e)); pinch = null; held = null;
    if (drag.size !== 1) return;
    moved = 0;
    const p = at(e), c = U.spot;
    if (c && U.v && Math.hypot(p[0] - c[0], p[1] - c[1]) < 34) held = [c[0] - p[0], c[1] - p[1]];
  };
  m.onpointermove = e => {
    if (!drag.has(e.pointerId) || !U.v) return;
    const old = drag.get(e.pointerId), now = at(e), v = U.v;
    drag.set(e.pointerId, now);
    if (drag.size === 1) {
      moved += Math.hypot(now[0] - old[0], now[1] - old[1]);
      if (moved < 8) return;
      if (held) { v.auto = false; U.target = fromScreen(v, [now[0] + held[0], now[1] + held[1]]); U.club = null; return requestDraw(); }
      v.auto = false; v.x += now[0] - old[0]; v.y += now[1] - old[1];
    } else {
      moved = 99; v.auto = false;
      const [a, b] = [...drag.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      if (pinch) {
        const k = Math.max(0.15, Math.min(6, v.k * d / pinch.d)), f = k / v.k;
        v.x = mid[0] - (pinch.mid[0] - v.x) * f; v.y = mid[1] - (pinch.mid[1] - v.y) * f; v.k = k;
      }
      pinch = { d, mid };
    }
    requestDraw();
  };
  m.onpointerup = m.onpointercancel = e => {
    if (!drag.has(e.pointerId)) return;
    const p = at(e); drag.delete(e.pointerId); pinch = null; const was = held; held = null;
    if (e.type === 'pointerup' && !drag.size && moved < 8 && U.v && !was) { U.v.auto = false; U.target = fromScreen(U.v, p); U.club = null; drawPlay(); }
  };
}
let queued = false;
function requestDraw() { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; drawPlay(); }); }

/* ---------- green ---------- */
// Arrows are stored in yards from the centre: across (right +) and up (back +).
function greenSeg() {
  const h = holeOf(U.hole);
  $('#body').innerHTML = `<div id="green"><svg></svg></div><div class="panel"><p class="muted">Drag on the green to draw an arrow pointing downhill. Tap an arrow to remove it.<br>${h.depth} deep, ${h.width} wide. Each square is 5 yards. You approach from the bottom.</p><div class="row"><button id="undo">Undo last</button><button id="clear">Clear all</button></div></div>`;
  const box = $('#green'), svg = $('#green svg'), list = () => S.greens[h.n] || [];
  const loc = p => { const x = (p[0] - h.c[0]) * COURSE.yd, y = (p[1] - h.c[1]) * COURSE.yd; return [-x * h.u[1] + y * h.u[0], x * h.u[0] + y * h.u[1]]; };
  const pts = h.green.map(loc), xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const W = box.clientWidth, H = box.clientHeight, k = Math.min((W - 40) / (Math.max(...xs) - Math.min(...xs)), (H - 56) / (Math.max(...ys) - Math.min(...ys)));
  const cx = W / 2 - k * (Math.max(...xs) + Math.min(...xs)) / 2, cy = H / 2 + k * (Math.max(...ys) + Math.min(...ys)) / 2;
  const sc = p => [cx + p[0] * k, cy - p[1] * k], un = q => [(q[0] - cx) / k, (cy - q[1]) / k];
  let live = null;
  const arrow = (a, col) => { const p = sc(a), q = sc([a[2], a[3]]), t = Math.atan2(q[1] - p[1], q[0] - p[0]), w = 13; const wing = s => [q[0] - w * Math.cos(t + s), q[1] - w * Math.sin(t + s)].map(n => n.toFixed(1)).join(' '); return `<path d="M${p.join(' ')}L${q.join(' ')}M${wing(.5)}L${q.join(' ')}L${wing(-.5)}" fill="none" stroke="${col}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`; };
  function draw() {
    let grid = '';
    for (let i = -8; i <= 8; i++) { const a = sc([i * 5, -45]), b = sc([i * 5, 45]), c = sc([-45, i * 5]), d = sc([45, i * 5]); grid += `M${a.join(' ')}L${b.join(' ')}M${c.join(' ')}L${d.join(' ')}`; }
    const pg = 'M' + pts.map(p => sc(p).map(n => n.toFixed(1)).join(' ')).join('L') + 'Z', c = sc([0, 0]), top = sc([0, Math.max(...ys)])[1], bot = sc([0, Math.min(...ys)])[1];
    svg.innerHTML = `<defs><clipPath id="gc"><path d="${pg}"/></clipPath></defs><path d="${pg}" fill="#cfe5c0"/><path d="${grid}" stroke="#8db588" clip-path="url(#gc)"/><path d="${pg}" fill="none" stroke="#1d4f38" stroke-width="2.5"/><circle cx="${c[0]}" cy="${c[1]}" r="4" fill="#14231b"/>` +
      txt(W / 2, top - 8, `Back +${Math.round(Math.max(...ys))}`) + txt(W / 2, bot + 19, `Front −${Math.round(-Math.min(...ys))}`) + list().map(a => arrow(a, '#9a3412')).join('') + (live ? arrow(live, '#c2410c') : '');
  }
  const at = e => { const r = box.getBoundingClientRect(); return un([e.clientX - r.left, e.clientY - r.top]); };
  box.onpointerdown = e => { box.setPointerCapture(e.pointerId); const p = at(e); live = [...p, ...p]; };
  box.onpointermove = e => { if (live) { const p = at(e); live[2] = p[0]; live[3] = p[1]; draw(); } };
  box.onpointerup = () => {
    if (!live) return;
    const a = live.map(n => Math.round(n * 10) / 10); live = null;
    if (Math.hypot(a[2] - a[0], a[3] - a[1]) > 2) S.greens[h.n] = [...list(), a];
    else {
      const d = list().map(b => { const dx = b[2] - b[0], dy = b[3] - b[1], t = Math.max(0, Math.min(1, ((a[0] - b[0]) * dx + (a[1] - b[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(a[0] - b[0] - dx * t, a[1] - b[1] - dy * t); });
      const i = d.indexOf(Math.min(...d)); if (d.length && d[i] < 2.5) S.greens[h.n] = list().filter((_, j) => j !== i);
    }
    save(); draw();
  };
  box.onpointercancel = () => { live = null; draw(); };
  $('#undo').onclick = () => { S.greens[h.n] = list().slice(0, -1); save(); draw(); };
  $('#clear').onclick = () => { if (list().length && confirm(`Remove every arrow on hole ${h.n}?`)) { S.greens[h.n] = []; save(); draw(); } };
  draw();
}

/* ---------- notes ---------- */
function notesSeg() {
  const h = holeOf(U.hole), t = teeOf(h);
  $('#body').innerHTML = `<div class="page"><p>${esc(h.note)}</p><h2>From the ${esc(S.tee)} tee</h2><table><tbody>${L.hazards(h, t[1]).map(z => `<tr><td>${esc(z.name)}</td><td><b>${z.reach === z.clear ? z.reach : z.reach + '–' + z.clear}</b></td></tr>`).join('')}</tbody></table><h2>My notes</h2><textarea id="note" aria-label="My notes for hole ${h.n}" placeholder="What did you learn here?"></textarea></div>`;
  $('#note').value = S.notes[h.n] || '';
  $('#note').oninput = e => { S.notes[h.n] = e.target.value; save(); };
}

/* ---------- scores ---------- */
const over = n => n === 0 ? 'E' : (n > 0 ? '+' : '−') + Math.abs(n);
const total = rd => Object.values(rd.holes).reduce((a, s) => s.score ? { s: a.s + s.score, p: a.p + s.par, n: a.n + 1 } : a, { s: 0, p: 0, n: 0 });
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function addScore() {
  const i = U.addScore.i, old = S.other[i], rt = old ? [old.rating, old.slope] : COURSE.rating[S.tee], n = old && old.n || 18;
  view.innerHTML = `<div class="page"><h1>${old ? 'Change this score' : 'Add a score'}</h1><p class="muted">${n < 18 ? `This one was ${n} holes, so it is listed but not counted in your handicap.</p>` : `For 18-hole rounds from before the app, or at another course. The rating and slope are on that course’s scorecard. ${old ? 'Without them the round is listed but not counted in your handicap.' : `They start as the Nursery’s ${S.tee} tees.`}</p>`}
    <div class="set"><label for="a-date">Date</label><input type="date" id="a-date" value="${old ? esc(old.date) : today()}" max="${today()}"></div>
    <div class="set"><label for="a-name">Course</label><input type="text" id="a-name" maxlength="40" value="${old ? esc(old.name) : 'Nursery'}"></div>
    <div class="set"><label for="a-score">Total score</label><input type="number" inputmode="numeric" id="a-score" value="${old ? old.score : ''}"></div>
    ${n < 18 ? '' : `<div class="set"><label for="a-rating">Rating</label><input type="number" inputmode="decimal" step="0.1" id="a-rating" value="${rt[0] ? rt[0].toFixed(1) : ''}"></div>
    <div class="set"><label for="a-slope">Slope</label><input type="number" inputmode="numeric" id="a-slope" value="${rt[1] || ''}"></div>`}
    <div class="row" style="margin-top:16px"><button id="a-no">Cancel</button>${old ? '<button id="a-del">Delete</button>' : ''}<button class="main" id="a-ok">Save</button></div></div>`;
  if (old) $('#a-del').onclick = () => { if (confirm('Delete this score?')) { S.other.splice(i, 1); U.addScore = false; save(); render(); } };
  $('#a-no').onclick = () => { U.addScore = false; render(); };
  $('#a-ok').onclick = () => {
    const e = { date: $('#a-date').value, name: $('#a-name').value.trim(), score: Math.round(+$('#a-score').value) }, val = q => n < 18 ? 0 : +$(q).value;
    if (val('#a-rating') || val('#a-slope') || !old) { e.rating = val('#a-rating'); e.slope = Math.round(val('#a-slope')); }
    if (n < 18) e.n = n;
    if (old && old.par) e.par = old.par;
    if (!e.date) return toast('Pick a date');
    if (!(e.score >= 3 * n && e.score <= 200)) return toast(`Enter your ${n}-hole total`);
    if ('rating' in e && !(e.rating >= 50 && e.rating <= 85)) return toast('A rating is a number like 70.8');
    if ('slope' in e && !(e.slope >= 55 && e.slope <= 155)) return toast('A slope is from 55 to 155');
    if (old) S.other[i] = e; else S.other.push(e); U.addScore = false; save(); render(); toast(old ? 'Score changed' : 'Score added');
  };
}
function card() {
  if (S.round || U.editRound != null) return entry();
  if (U.addScore) return addScore();
  const st = L.stats(S.rounds, holeOf), t = st.t, hc = L.handicap(S.rounds, S.other), tc = L.teeClubs(S.rounds, holeOf);
  const log = S.rounds.map((r, i) => { const x = total(r); return { k: 'r', i, date: r.date, score: x.s, what: `${TEE_COLOUR[r.tee] ? teeDot(r.tee) + r.tee : 'Nursery'}, ${over(x.s - x.p)}${x.n < 18 ? `, ${x.n} hole${x.n > 1 ? 's' : ''}` : ''}` }; })
    .concat(S.other.map((r, i) => ({ k: 'o', i, date: r.date, score: r.score, what: `${esc(r.name || 'Added score')}, ${r.rating ? `rating ${r.rating}, slope ${r.slope}` : `${r.par ? over(r.score - r.par) + ', ' : ''}${r.n < 18 ? r.n + ' holes, ' : ''}total only`}` }))).sort((a, b) => a.date < b.date ? 1 : -1);
  const strokes = hc.index == null ? null : L.courseHandicap(hc.index, S.tee), sign = n => n < 0 ? '+' + -n : String(n);
  view.innerHTML = `<div class="page"><h1>Scores</h1><div class="row"><button class="main" id="new">Start a round from ${S.tee}</button></div>
    <h2>My handicap</h2>
    ${hc.index == null ? `<p>${3 - hc.count === 1 ? 'One more round' : `${3 - hc.count} rounds`} of 18 holes to go. You can add past scores from any course.</p>` : `<div class="hcp"><div><b>${sign(hc.index.toFixed(1))}</b>Index</div><div><b>${sign(strokes)}</b>Strokes here from ${S.tee}</div></div><p class="muted">Best ${hc.used} of your last ${Math.min(20, hc.count)} rounds. Unofficial: Golf Canada keeps the official one.</p>`}
    <div class="row"><button id="addS">Add a score</button><button id="impS">Import scores</button></div>
    ${hc.skipped ? `<p class="muted" style="margin-top:8px">${hc.skipped} round${hc.skipped > 1 ? 's are' : ' is'} not counted: a round needs all 18 holes and a rating. Red is left out because the club’s book does not say whose rating it lists.</p>` : ''}
    ${S.rounds.length ? `<h2>Where the shots go</h2><table><thead><tr><th>Hole</th><th>Rounds</th><th>Average</th></tr></thead><tbody>${st.holes.slice(0, 5).map(b => `<tr><td>Hole ${b.n}</td><td>${b.plays}</td><td><b>${b.avg > 0 ? '+' : ''}${b.avg.toFixed(1)}</b></td></tr>`).join('')}</tbody></table>
    <p class="muted" style="margin-top:10px">${t.fwN ? `Fairways ${Math.round(100 * t.fw / t.fwN)}%, missed left ${t.l}, right ${t.r}. ` : ''}${t.puttN ? `${(t.putts / t.puttN).toFixed(2)} putts a hole. ` : ''}${t.pen ? `${t.pen} ${t.pen === 1 ? 'penalty' : 'penalties'}.` : ''}</p>
    ` : ''}
    ${tc.length ? `<h2>Off the tee</h2><p class="muted">Par 4s and 5s, on holes where you logged the club.</p><table><thead><tr><th>Club</th><th>Holes</th><th>Average</th></tr></thead><tbody>${tc.map(b => `<tr><td>${esc(L.clubName(b.c))}</td><td>${b.plays}</td><td><b>${b.avg > 0 ? '+' : ''}${b.avg.toFixed(1)}</b></td></tr>`).join('')}</tbody></table>` : ''}
    <h2>My rounds</h2>${log.length ? log.map(x => `<button class="past" data-${x.k}="${x.i}"><span>${esc(x.date)}<small>${x.what}</small></span><b>${x.score}</b></button>`).join('') + '<p class="muted">Tap a round to see it or change it.</p>' : '<p class="muted">None yet. Rounds you finish and scores you add are listed here.</p>'}</div>`;
  $('#impS').onclick = pickFile;
  $('#addS').onclick = () => { U.addScore = { i: -1 }; render(); view.scrollTop = 0; };
  view.querySelectorAll('[data-o]').forEach(b => b.onclick = () => { U.addScore = { i: +b.dataset.o }; render(); view.scrollTop = 0; });
  $('#new').onclick = () => { S.round = { date: today(), tee: S.tee, at: U.hole, holes: {} }; save(); roundGps(); render(); };
  view.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { U.editRound = +b.dataset.r; render(); });
}
function entry() {
  const old = U.editRound != null, rd = old ? S.rounds[U.editRound] : S.round, h = holeOf(U.hole), s = rd.holes[h.n] || {}, x = total(rd);
  const set = (k, v) => { const o = rd.holes[h.n] = { ...(rd.holes[h.n] || {}), par: h.par }; o[k] = v; save(); render(); };
  const step = (k, n, from, min) => `<div class="step"><span>${n}</span><button data-k="${k}" data-d="-1" data-f="${from}" data-m="${min}" aria-label="${n} down">−</button><b>${s[k] ?? '–'}</b><button data-k="${k}" data-d="1" data-f="${from}" data-m="${min}" aria-label="${n} up">+</button></div>`;
  view.innerHTML = `<div class="page"><div class="row"><button id="p" style="flex:0 0 52px" aria-label="Previous hole">‹</button><h1 style="flex:1;text-align:center;margin:0">Hole ${h.n}, par ${h.par}</h1><button id="n" style="flex:0 0 52px" aria-label="Next hole">›</button></div>
    ${step('score', 'Score', h.par, 1)}${step('putts', 'Putts', 2, 0)}${step('pen', 'Penalties', 0, 0)}
    ${h.par > 3 ? `<h2>Tee shot</h2><div class="opt">${[['left', 'Left'], ['hit', 'Fairway'], ['right', 'Right'], ['short', 'Short']].map(([k, n]) => `<button data-t="${k}" class="${s.tee === k ? 'on' : ''}">${n}</button>`).join('')}</div>` : ''}
    <h2>Clubs used</h2><p class="muted">Optional. Tap them in order, tee shot first.</p>${shotsOf(rd, h).length ? loggedRow(rd, h) : ''}<div class="clubs">${L.distances(S.bag).filter(c => c.on).map(c => `<button data-club="${c.id}">${c.tag}</button>`).join('')}</div>
    <h2>${x.n ? `${x.s} after ${x.n}, ${over(x.s - x.p)}` : 'No scores yet'}</h2>
    <div class="opt">${COURSE.holes.map(q => `<button data-h="${q.n}" style="flex:0 0 14%;min-width:0;padding:2px 0;line-height:1.15" class="${q.n === h.n ? 'on' : ''}"><small style="color:var(--soft);font-weight:500">${q.n}</small><br>${(rd.holes[q.n] || {}).score || '·'}</button>`).join('')}</div>
    <h2>Tees played</h2><div class="opt">${L.TEES.map(q => `<button data-tee="${q}" class="${q === rd.tee ? 'on' : ''}">${teeDot(q)}${q}</button>`).join('')}</div>
    <div class="row" style="margin-top:20px"><button id="del">Delete round</button><button class="main" id="done">${old ? 'Done' : 'Finish round'}</button></div></div>`;
  const mv = n => { U.hole = (n + 17) % 18 + 1; U.v = null; U.target = null; U.club = null; U.ring = null; if (S.round) { S.round.at = U.hole; save(); } render(); };
  $('#p').onclick = () => mv(U.hole - 1); $('#n').onclick = () => mv(U.hole + 1);
  view.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { const k = b.dataset.k, d = +b.dataset.d, m = +b.dataset.m; set(k, s[k] == null ? +b.dataset.f + (k === 'pen' && d > 0 ? 1 : 0) : Math.max(m, s[k] + d)); });
  view.querySelectorAll('[data-t]').forEach(b => b.onclick = () => set('tee', s.tee === b.dataset.t ? null : b.dataset.t));
  view.querySelectorAll('[data-club]').forEach(b => b.onclick = () => { const l = $('.clubs').scrollLeft; logShot(rd, h, b.dataset.club, null); render(); $('.clubs').scrollLeft = l; });
  const un = $('.undo'); if (un) un.onclick = () => { undoShot(rd, h); render(); };
  view.querySelectorAll('[data-tee]').forEach(b => b.onclick = () => { rd.tee = b.dataset.tee; save(); render(); });
  view.querySelectorAll('[data-h]').forEach(b => b.onclick = () => mv(+b.dataset.h));
  $('#done').onclick = () => { if (old) U.editRound = null; else if (x.n) { learn(S.round); S.rounds.push(S.round); S.round = null; } else return toast('Enter a score first'); save(); render(); view.scrollTop = 0; };
  $('#del').onclick = () => { if (!confirm('Delete this round?')) return; if (old) { S.rounds.splice(U.editRound, 1); U.editRound = null; } else S.round = null; save(); render(); };
}

/* ---------- bag ---------- */
function bag() {
  const list = L.distances(S.bag), mine = list.filter(c => c.on), rest = list.filter(c => !c.on);
  const src = c => c.n ? `${c.yds} from ${c.n} shot${c.n === 1 ? '' : 's'}` : c.from === 'guess' && c.yds ? 'estimate' : '';
  view.innerHTML = `<div class="page"><h1>My bag</h1><p class="muted">Type how far a normal good hit goes, in total yards, for any club you know. Grey numbers are estimates from the ones you gave.</p>
    ${mine.map(c => `<div class="club"><span class="name">${c.name}</span><span class="est" id="e-${c.id}">${src(c)}</span><input type="number" inputmode="numeric" min="20" max="400" data-y="${c.id}" value="${S.bag[c.id].yds ?? ''}" placeholder="${c.from === 'guess' && c.yds ? c.yds : 'yds'}" aria-label="${c.name} yards"><button class="x" data-off="${c.id}" aria-label="Take ${c.name} out of the bag">×</button></div>`).join('')}
    <p class="muted" style="margin-top:10px">${mine.length} clubs, plus your putter.</p>
    <h2>Add a club</h2><div class="opt add">${rest.map(c => `<button data-add="${c.id}">${c.name}</button>`).join('')}</div>
    <div class="set" style="margin-top:20px"><label for="trust">Off the tee, I trust my</label><select id="trust"><option value="">No favourite</option>${mine.map(c => `<option value="${c.id}" ${S.trusted === c.id ? 'selected' : ''}>${c.name}</option>`).join('')}</select></div>
    <p class="muted" style="margin-top:14px">On the course, turn on GPS and use Measure a shot. Each one you save pulls that club towards what you really hit.</p>
    ${list.some(c => c.n) ? '<div class="row"><button id="forget">Forget measured shots</button></div>' : ''}</div>`;
  view.querySelectorAll('[data-off]').forEach(b => b.onclick = () => { S.bag[b.dataset.off].on = false; if (S.trusted === b.dataset.off) S.trusted = ''; save(); render(); toast(`${L.clubName(b.dataset.off)} removed. Its distance is kept`); });
  view.querySelectorAll('[data-add]').forEach(b => b.onclick = () => { S.bag[b.dataset.add].on = true; save(); render(); });
  view.querySelectorAll('[data-y]').forEach(b => {
    b.oninput = () => {
      const n = Math.round(+b.value); S.bag[b.dataset.y].yds = n >= 20 && n <= 400 ? n : null; save();
      for (const c of L.distances(S.bag)) if (c.on) { $('#e-' + c.id).textContent = src(c); view.querySelector(`[data-y="${c.id}"]`).placeholder = c.from === 'guess' && c.yds ? c.yds : 'yds'; }
    };
    b.onchange = () => { if (b.value && !S.bag[b.dataset.y].yds) toast('Use a number from 20 to 400'); };
  });
  $('#trust').onchange = e => { S.trusted = e.target.value; save(); };
  if ($('#forget')) $('#forget').onclick = () => { if (confirm('Forget every measured shot? The distances you typed stay.')) { for (const k in S.bag) S.bag[k].shots = []; save(); render(); } };
}

/* ---------- more ---------- */
function more() {
  const ver = Droid ? Droid.version() : 0, rt = COURSE.rating[S.tee], tot = COURSE.holes.reduce((a, h) => a + teeOf(holeOf(h.n))[1], 0);
  view.innerHTML = `<div class="page"><h1>More</h1>
    <div class="set"><span>My tees<br><span class="muted">${tot.toLocaleString('en-CA')} yards, rating ${rt[0].toFixed(1)}, slope ${rt[1]}</span></span><select id="tee">${L.TEES.map(t => `<option ${t === S.tee ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <div class="set"><label for="p6">Play 11 as the par 6</label><input type="checkbox" id="p6" ${S.par6 ? 'checked' : ''}></div>
    <div class="set"><label for="aw">Keep the screen on</label><input type="checkbox" id="aw" ${S.awake ? 'checked' : ''}></div>
    <p class="muted" style="margin-top:12px">Silver is the club’s second white tee. On holes where the club’s book lists one white, Silver uses it. Silver’s rating is the men’s.</p>
    <h2>Course booklet</h2><p class="muted">A PDF of all 18 holes with your tees, club plans, notes and green arrows. It saves to your phone’s Downloads folder.</p><div class="row"><button id="pdf">Save PDF</button><button id="fold">Save PDF to fold</button></div>
    <h2>Backup</h2><p class="muted">Your bag, scores, notes and green arrows are stored on this phone only.</p><div class="row"><button id="exp">Save a backup</button><button id="imp">Restore</button></div>
    <h2>GPS check</h2><p class="muted">If GPS and the map disagree, turn on GPS, stand on the middle of the current hole’s green (hole ${U.hole}) and tap below.</p><div class="row"><button id="cal">I’m on the middle of green ${U.hole}</button><button id="uncal">Undo</button></div>
    <h2>Updates</h2><p class="muted" id="ver">${ver ? `You have version ${ver}.` : 'Browser preview.'} Updates install from here and leave no APK file behind.</p><div class="row"><button id="upd">Check for an update</button></div>
    <h2>About the numbers</h2><p class="muted">Yardages are from the club’s printed book. Hazards and greens were measured from satellite images, so allow about 5 yards, plus GPS error. Suggested clubs are a starting point: they do not know the wind, your lie or the pin. Green slopes are only what you draw.</p></div>`;
  $('#tee').onchange = e => { setTee(e.target.value); render(); };
  $('#p6').onchange = e => { S.par6 = e.target.checked; U.v = null; save(); render(); };
  $('#aw').onchange = e => { S.awake = e.target.checked; save(); if (Droid) Droid.keepAwake(S.awake); };
  const book = async fold => {
    toast('Making the booklet…');
    const name = fold ? 'Nursery booklet to fold.pdf' : 'Nursery booklet.pdf';
    try {
      const blob = await makeBooklet(fold);
      if (!Droid) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; return a.click(); }
      const f = new FileReader(); f.onload = () => Droid.savePdf(f.result.split(',')[1], name); f.readAsDataURL(blob);
    } catch (e) { toast('Could not make the booklet'); }
  };
  $('#pdf').onclick = () => book(false); $('#fold').onclick = () => book(true);
  $('#exp').onclick = () => { const t = JSON.stringify(S); if (Droid) Droid.exportData(t); else { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t])); a.download = 'nursery-backup.json'; a.click(); } };
  $('#imp').onclick = pickFile;
  $('#cal').onclick = () => {
    if (!U.gps) return toast('Turn on GPS on the Play tab first');
    const c = holeOf(U.hole).c, d = L.dist(U.gps.raw, c);
    if (d > 30) return toast(`GPS puts you ${Math.round(d)} yards from that green. Nothing changed`);
    S.offset = [c[0] - U.gps.raw[0], c[1] - U.gps.raw[1]]; save(); toast(`Map shifted ${Math.round(d)} yards`);
  };
  $('#uncal').onclick = () => { S.offset = [0, 0]; save(); toast('GPS shift removed'); };
  $('#upd').onclick = () => checkUpdate(true);
}
window.onPdfSaved = n => { if (confirm(`Saved to Downloads as “${n}”.\n\nOpen it now?`)) Droid.openPdf(); };
// Adds rounds from a scores file to what is already here, skipping any that are already listed. A round with no hole scores is kept as a total.
function addRounds(list) {
  let n = 0, same = 0;
  for (const r of Array.isArray(list) ? list : []) {
    const holes = {};
    for (let i = 1; i <= 18; i++) { const v = Math.round(+(r.scores || [])[i - 1]); if (v >= 1 && v <= 20) holes[i] = { par: i === 11 && r.par6 ? 6 : COURSE.holes[i - 1].par, score: v }; }
    const byHole = Object.keys(holes).length > 0, sum = byHole ? total({ holes }).s : Math.round(+r.total), key = o => COURSE.holes.map(h => (o[h.n] || {}).score || 0).join();
    if (!/^\d{4}-\d\d-\d\d$/.test(r.date) || !(sum >= 1 && sum <= 200)) continue;
    if (S.rounds.some(x => x.date === r.date && (byHole ? key(x.holes) === key(holes) : total(x).s === sum)) || S.other.some(x => x.date === r.date && x.score === sum)) { same++; continue; }
    if (!byHole) { const e = { date: r.date, name: 'Nursery', score: sum }; if (r.par > 0) e.par = Math.round(+r.par); if (r.holes > 0 && r.holes < 18) e.n = Math.round(+r.holes); S.other.push(e); n++; continue; }
    S.rounds.push({ date: r.date, tee: L.TEES.includes(r.tee) ? r.tee : 'White', at: 1, holes }); n++;
  }
  if (n) { S.rounds.sort((a, b) => a.date < b.date ? -1 : 1); save(); U.tab = 'card'; }
  render(); toast(n ? `${n} round${n > 1 ? 's' : ''} added` : same ? 'Those rounds are already here' : 'No rounds found in that file');
}
function pickFile() { if (Droid) Droid.importData(); else { const i = document.createElement('input'); i.type = 'file'; i.onchange = async () => onImport(await i.files[0].text()); i.click(); } }
window.onImport = t => {
  let d; try { d = JSON.parse(t); } catch (e) { return toast('That file is not a Nursery backup'); }
  if (d && d.type === 'nursery-scores') return addRounds(d.rounds);
  if (!d || d.v !== 1 || !d.bag) return toast('That file is not a Nursery backup');
  if (!confirm('Replace everything on this phone with the backup?')) return;
  S = tidy(d); save(); U.v = null; render(); toast('Backup restored');
};
window.onUpdateFailed = () => { if (confirm('The update did not install. Download it in your browser instead?')) Droid.open(`https://github.com/${REPO}/releases/latest/download/nursery.apk`); };
async function checkUpdate(loud) {
  try {
    const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`);
    if (!r.ok) throw 0;
    const j = await r.json(), n = +String(j.tag_name).replace(/\D/g, ''), have = Droid ? Droid.version() : 0;
    if (n > have && Droid) { if (loud ? confirm(`Version ${n} is ready. Install it now?`) : false) Droid.update(); else if (!loud) toast(`Version ${n} is ready. See More, Updates`); }
    else if (loud) toast('You have the latest version');
  } catch (e) { if (loud) toast('Could not check. Are you online?'); }
}
window.onBack = () => {
  if (view.onclick) { view.onclick = null; render(); return true; }
  if (U.editRound != null) { U.editRound = null; render(); return true; }
  if (U.addScore) { U.addScore = false; render(); return true; }
  if (U.tab !== 'play') { U.tab = 'play'; render(); return true; }
  if (U.seg !== 'map') { U.seg = 'map'; render(); return true; }
  return false;
};
addEventListener('resize', () => { if (U.tab === 'play' && U.seg !== 'notes') { U.v = null; render(); } });
if (Droid) { Droid.keepAwake(S.awake); checkUpdate(false); roundGps(); }
render();
