'use strict';
// The course booklet, written straight to a PDF file so nothing has to go through a printer.
// Two 5.5 x 8.5 inch pages to a landscape letter sheet. Units are CSS pixels, 96 to the inch.
const HELV = [[278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,350,556,350,222,556,333,1000,556,556,333,1000,667,333,1000,350,611,350,350,222,222,333,333,350,556,1000,333,1000,500,333,944,350,500,667,278,333,556,556,556,556,260,556,333,737,370,556,584,333,737,333,400,584,333,333,333,556,537,278,333,333,365,556,834,834,834,611,667,667,667,667,667,667,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,500,556,556,556,556,278,278,278,278,556,556,556,556,556,556,556,584,611,556,556,556,556,500,556,500],[278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,350,556,350,278,556,500,1000,556,556,333,1000,667,333,1000,350,611,350,350,278,278,500,500,350,556,1000,333,1000,556,333,944,350,500,667,278,333,556,556,556,556,280,556,333,737,370,556,584,333,737,333,400,584,333,333,333,611,556,278,333,333,365,556,834,834,834,611,722,722,722,722,722,722,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,556,556,556,556,556,278,278,278,278,611,611,611,611,611,611,611,584,611,611,611,611,611,556,611,556]];
const WIN = { '−': 150, '–': 150, '—': 151, '‘': 145, '’': 146, '“': 147, '”': 148, '…': 133, '•': 149 };
const winCodes = s => [...String(s)].map(c => { const n = c.codePointAt(0); return WIN[c] || ((n >= 32 && n < 127) || (n > 160 && n < 256) ? n : 63); });
const textW = (s, z, bold) => winCodes(s).reduce((a, c) => a + HELV[bold ? 1 : 0][c - 32], 0) * z / 1000;
function wrapText(s, z, w, bold) {
  const out = []; let line = '';
  for (let word of String(s).split(/\s+/)) {
    while (textW(word, z, bold) > w) { let n = word.length; while (textW(word.slice(0, n), z, bold) > w) n--; if (line) out.push(line); out.push(word.slice(0, n)); word = word.slice(n); line = ''; }
    const t = line ? line + ' ' + word : word;
    if (textW(t, z, bold) > w) { out.push(line); line = word; } else line = t;
  }
  if (line) out.push(line);
  return out;
}
class Pen {
  constructor() { this.o = []; }
  add(...s) { this.o.push(s.join(' ')); }
  col(c, op) { this.add(c.match(/\w\w/g).map(h => (parseInt(h, 16) / 255).toFixed(3)).join(' '), op); }
  paint(fill, stroke, w, eo) {
    if (fill) this.col(fill, 'rg');
    if (stroke) { this.col(stroke, 'RG'); this.add((w || 1).toFixed(2), 'w'); }
    return fill && stroke ? (eo ? 'B*' : 'B') : fill ? (eo ? 'f*' : 'f') : 'S';
  }
  rings(rs, closed = true) { for (const r of rs) if (r.length > 1) this.add(r.map((p, i) => `${p[0].toFixed(1)} ${p[1].toFixed(1)} ${i ? 'l' : 'm'}`).join(' ') + (closed ? ' h' : '')); }
  shape(rs, fill, stroke, w, eo) { if (!rs.length) return; const op = this.paint(fill, stroke, w, eo); this.rings(rs); this.add(op); }
  line(ps, stroke, w) { const op = this.paint(null, stroke, w); this.rings([ps], false); this.add(op); }
  rect(x, y, w, h, fill, stroke, lw) { this.shape([[[x, y], [x + w, y], [x + w, y + h], [x, y + h]]], fill, stroke, lw); }
  dots(cs, fill, stroke, w) {
    if (!cs.length) return;
    const op = this.paint(fill, stroke, w), f = n => n.toFixed(1);
    for (const [x, y, r] of cs) { const k = r * .5523; this.add(`${f(x + r)} ${f(y)} m ${f(x + r)} ${f(y + k)} ${f(x + k)} ${f(y + r)} ${f(x)} ${f(y + r)} c ${f(x - k)} ${f(y + r)} ${f(x - r)} ${f(y + k)} ${f(x - r)} ${f(y)} c ${f(x - r)} ${f(y - k)} ${f(x - k)} ${f(y - r)} ${f(x)} ${f(y - r)} c ${f(x + k)} ${f(y - r)} ${f(x + r)} ${f(y - k)} ${f(x + r)} ${f(y)} c h`); }
    this.add(op);
  }
  // align: 0 left, .5 centre, 1 right. halo: outline colour behind the letters.
  text(x, y, s, z, { bold, align = 0, col = '#14231b', halo } = {}) {
    const hex = winCodes(s).map(c => c.toString(16).padStart(2, '0')).join(''), at = `BT /F${bold ? 2 : 1} ${z} Tf 1 0 0 -1 ${(x - textW(s, z, bold) * align).toFixed(2)} ${y.toFixed(2)} Tm`;
    if (halo) { this.col(halo, 'RG'); this.add(`1 j 3 w ${at} 1 Tr <${hex}> Tj 0 Tr ET`); }
    this.col(col, 'rg'); this.add(`${at} <${hex}> Tj ET`);
  }
  para(x, y, s, z, w, o = {}) { const ls = wrapText(s, z, w, o.bold); ls.forEach((l, i) => this.text(x, y + i * z * 1.33, l, z, o)); return y + ls.length * z * 1.33; }
  box(x, y, w, h, fn) { this.add(`q ${x} ${y} ${w} ${h} re W n`); fn(); this.add('Q'); }
}
const ringsOf = d => (d.match(/M[^MZ]+/g) || []).map(m => { const n = m.match(/-?\d+(\.\d+)?/g).map(Number), r = []; for (let i = 0; i + 1 < n.length; i += 2) r.push([n[i], n[i + 1]]); return r; });

function drawHole(p, h, x0, y0, W, H, pl) {
  const v = fitView(h, W, H, true), T = q => { const s = toScreen(v, q); return [s[0] + x0, s[1] + y0]; }, R = d => ringsOf(d).map(r => r.map(T)), a = h.art, gr = [h.green.map(T)];
  const tr = []; for (let i = 0; i < a.trees.length; i += 3) tr.push([...T([a.trees[i], a.trees[i + 1]]), a.trees[i + 2] * v.k]);
  const d = 3.2 * v.k, tone = (c, f, k, s) => p.dots(tr.map(t => [t[0] + s * d, t[1] + s * d, t[2] * k]), c);
  p.box(x0, y0, W, H, () => {
    p.shape(R(a.land), '#79a765', '#4d7c47', 1.6); if (a.reed) p.shape(R(a.reed), '#a9ad6c', null, 0, true); p.shape(R(a.fair), '#a9d088', '#8fbd70', .8); p.shape(R(a.pads), '#a9d088', '#5f8f52', .8);
    if (a.ditch) p.shape(R(a.ditch), '#8f7a52', '#5f5135', .7);
    if (a.hollow) p.shape(R(a.hollow), '#a8b27a', '#6f7c4c', .8);
    p.shape(R(a.water), '#4f97c9', '#2f6f9e', 1, true);
    if (a.sand) p.shape(R(a.sand), '#f0dfae', '#a88d4c', .8);
    if (a.path) p.shape(R(a.path), '#d9d3c3', '#8f8a78', .5);
    p.add('1 j'); p.shape(gr, '#d9efb4', '#bfe08f', 5 / COURSE.yd * v.k); p.shape(gr, '#d9efb4', '#4d7c47', 1.2);
    tone('#3f6b3d', 1, 1.05, 1); tone('#2f6a3a', 1, 1, 0); tone('#4d8d50', 1, .55, -1);
    for (const [x, y, n] of h.labels) { const q = T([x, y]); p.text(q[0], q[1] + 4, n, 12, { bold: 1, align: .5, col: '#ffffff', halo: '#1f5a85' }); }
    const tee = teeOf(h);
    for (let m = 50; m < Math.min(tee[1] - 25, 251); m += 50) {
      const q = T(L.along(h, m)), f = { 100: '#b8281f', 150: '#ffffff', 200: '#2456a6' }[m] || '#14231b';
      p.shape([[[q[0], q[1] - 5.5], [q[0] + 5.5, q[1]], [q[0], q[1] + 5.5], [q[0] - 5.5, q[1]]]], f, m === 150 ? '#14231b' : '#ffffff', 1);
      p.text(q[0] + 10, q[1] + 4.3, m, 12, { bold: 1, halo: '#ffffff' });
    }
    for (const t of h.tees.filter(t => t[0] !== S.tee).concat([tee])) { const me = t[0] === S.tee; p.dots([[...T([t[2], t[3]]), me ? 6.5 : 4.2]], pdfTee[t[0]], '#14231b', me ? 2 : 1); }
    pl.slice(0, -1).forEach((s, i) => { const q = T(L.along(h, s.left)); p.dots([[q[0], q[1], 9]], '#c2410c', '#ffffff', 2); p.text(q[0], q[1] + 4.3, i + 1, 12.5, { bold: 1, align: .5, col: '#ffffff' }); });
  });
}
const pdfTee = { Blue: '#2456a6', White: '#ffffff', Silver: '#a9b0b5', Red: '#b8281f' };
function drawGreen(p, h, x0, y0, W) {
  const loc = q => { const x = (q[0] - h.c[0]) * COURSE.yd, y = (q[1] - h.c[1]) * COURSE.yd; return [-x * h.u[1] + y * h.u[0], x * h.u[0] + y * h.u[1]]; };
  const pts = h.green.map(loc), xs = pts.map(q => q[0]), ys = pts.map(q => q[1]), l = Math.min(...xs), r = Math.max(...xs), b = Math.min(...ys), t = Math.max(...ys), k = 4.1;
  const sc = q => [x0 + W / 2 + (q[0] - (l + r) / 2) * k, y0 + 18 + (t - q[1]) * k], ring = [pts.map(sc)], end = y0 + 18 + (t - b) * k;
  p.shape(ring, '#e3f2cd');
  p.add('q'); p.rings(ring); p.add('W n');
  for (let i = -8; i <= 8; i++) { p.line([sc([i * 5, 45]), sc([i * 5, -45])], '#a5c795', .8); p.line([sc([-45, i * 5]), sc([45, i * 5])], '#a5c795', .8); }
  p.add('Q'); p.shape(ring, null, '#1d4f38', 1.6); p.dots([[...sc([0, 0]), 2.6]], '#14231b');
  p.add('1 J');
  for (const g of S.greens[h.n] || []) { const a = sc(g), q = sc([g[2], g[3]]), n = Math.atan2(q[1] - a[1], q[0] - a[0]), w = o => [q[0] - 7 * Math.cos(n + o), q[1] - 7 * Math.sin(n + o)]; p.line([a, q], '#9a3412', 2.2); p.line([w(.5), q, w(-.5)], '#9a3412', 2.2); }
  p.add('0 J');
  p.text(x0 + W / 2, y0 + 12, `Back +${Math.round(t)}`, 12, { bold: 1, align: .5 }); p.text(x0 + W / 2, end + 15, `Front −${Math.round(-b)}`, 12, { bold: 1, align: .5 });
  return end + 22;
}
function bookPages() {
  const tee = S.tee, clubs = L.playable(S.bag), hs = COURSE.holes.map(h => holeOf(h.n)), GREEN = '#1d4f38', SOFT = '#4f5f55', RULE = '#c5d2c8', X = 28, R = 500;
  const cover = p => {
    p.rect(0, 0, 528, 816, GREEN);
    p.text(44, 108, 'The Nursery', 62, { bold: 1, col: '#ffffff' });
    p.text(44, 142, `${tee} tees, ${hs.reduce((a, h) => a + teeOf(h)[1], 0).toLocaleString('en-CA')} yards`, 19, { col: '#ffffff' });
    const half = Math.ceil(clubs.length / 2);
    clubs.forEach((c, i) => { const x = i < half ? 44 : 280, y = 270 + (i % half) * 35; p.text(x, y, c.name, 16, { col: '#ffffff' }); p.text(x + 204, y, c.yds + (c.from === 'guess' ? '*' : ''), 16, { bold: 1, align: 1, col: '#ffffff' }); p.line([[x, y + 10], [x + 204, y + 10]], '#5b8a72', 1); });
    if (clubs.some(c => c.from === 'guess')) p.text(44, 280 + half * 35, '* estimated', 12.5, { col: '#dbe8da' });
    p.para(44, 732, `Personal booklet, ${today()}. Not the club’s. Yardages are from the club’s printed book; hazards and greens were measured from satellite images, so allow about 5 yards.`, 12.5, 440, { col: '#dbe8da' });
  };
  const score = p => {
    p.text(X, 56, 'Scorecard', 30, { bold: 1, col: GREEN });
    const cx = [X + 5, 122, 170, 238, 306, 374, 432, 495], mi = L.TEES.indexOf(tee); let y = 78;
    const row = (c, o = {}) => {
      if (o.tot) p.rect(X, y, R - X, 28, '#eef4e6');
      else if (!o.head) p.rect(cx[3 + mi] - 58, y, 63, 28, '#e4eedb');
      c.forEach((s, i) => { p.text(cx[i], y + 19, s, o.head ? 12 : 14, { align: i ? 1 : 0, bold: o.head || o.tot || i === 3 + mi }); if (o.head && i > 2 && i < 7) p.dots([[cx[i] - textW(s, 12, 1) - 10, y + 15, 4.5]], pdfTee[s], '#14231b', 1); });
      if (!o.head && !o.tot) p.rect(446, y, 54, 28, null, RULE, 1);
      p.line([[X, y + 28], [R, y + 28]], RULE, 1); y += 28;
    };
    const tot = (n, a) => row([n, a.reduce((m, h) => m + h.par, 0), '', ...[0, 1, 2, 3].map(i => a.reduce((m, h) => m + h.tees[i][1], 0)), ''], { tot: 1 }), hole = h => row([h.n, h.par, h.hcp, ...h.tees.map(t => t[1]), '']);
    row(['Hole', 'Par', 'Hcp', ...L.TEES, 'Score'], { head: 1 }); hs.slice(0, 9).forEach(hole); tot('Out', hs.slice(0, 9)); hs.slice(9).forEach(hole); tot('In', hs.slice(9)); tot('Total', hs);
    p.para(X, y + 22, `Rating and slope: ${L.TEES.map(t => `${t} ${COURSE.rating[t][0].toFixed(1)} / ${COURSE.rating[t][1]}`).join(', ')}.`, 11.5, R - X, { col: SOFT });
  };
  const hole = h => p => {
    const t = teeOf(h), pl = L.plan(h, t[1], S.bag, { trusted: S.trusted }), A = 314, AW = 186;
    p.text(X, 62, h.n, 50, { bold: 1, col: GREEN }); const nx = X + textW(h.n, 50, 1) + 16;
    p.text(nx, 43, `Par ${h.par}`, 14); p.text(nx, 61, `Handicap ${h.hcp}`, 14); p.text(R, 62, t[1], 34, { bold: 1, align: 1 });
    p.rect(X, 70, R - X, 3, GREEN);
    drawHole(p, h, X, 84, 272, 540, pl);
    let y = 84;
    for (const q of h.tees) { const me = q[0] === tee; if (me) p.rect(A, y, AW, 24, '#e4eedb'); p.dots([[A + 10, y + 12, 4.5]], pdfTee[q[0]], '#14231b', 1); p.text(A + 20, y + 16.5, q[0], 13, { bold: me }); p.text(R - 5, y + 16.5, q[1], 13, { bold: me, align: 1 }); p.line([[A, y + 24], [R, y + 24]], RULE, 1); y += 24; }
    y += 20;
    pl.forEach((s, i) => { p.text(A, y, `${i + 1}. ${s.club.name}`, 12.5, { bold: 1 }); y = p.para(A, y + 16, s.why, 12, AW) + 3; });
    y = drawGreen(p, h, A, y, AW);
    p.text(A, y + 14, `${h.depth} deep, ${h.width} wide, 5 yard squares`, 10.5, { col: SOFT });
    p.line([[X, 634], [R, 634]], RULE, 1);
    let x = X; y = 654;
    for (const z of L.hazards(h, t[1])) { const n = z.name + ' ', v = z.reach === z.clear ? String(z.reach) : `${z.reach}–${z.clear}`, w = textW(n, 13) + textW(v, 13, 1); if (x > X && x + w > R) { x = X; y += 18; } p.text(x, y, n, 13); p.text(x + textW(n, 13), y, v, 13, { bold: 1 }); x += w + 16; }
    const note = (S.notes[h.n] || '').trim().replace(/\s*\n+\s*/g, '; ');
    y = p.para(X, y + 24, h.note, 13, R - X);
    if (note && y < 780) { const room = Math.floor((800 - y - 8) / 17.3), ls = wrapText('My notes: ' + note, 13, R - X, 1); if (ls.length > room) ls[room - 1] = ls[room - 1].replace(/\W*\w*$/, '…'); ls.slice(0, room).forEach((l, i) => p.text(X, y + 8 + i * 17.3, l, 13, { bold: 1 })); }
  };
  return [cover, score, ...hs.map(hole)];
}
async function makeBooklet(fold) {
  const pages = bookPages(), sheets = [];
  if (fold) for (let i = 0; i < pages.length / 2; i++) { const a = pages[pages.length - 1 - i], b = pages[i]; sheets.push(i % 2 ? [b, a] : [a, b]); }
  else for (let i = 0; i < pages.length; i += 2) sheets.push([pages[i], pages[i + 1]]);
  const bytes = s => Uint8Array.from(s, c => c.charCodeAt(0)), zip = async b => window.CompressionStream ? new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer()) : b;
  const parts = [], at = []; let len = 0;
  const put = b => { b = typeof b === 'string' ? bytes(b) : b; parts.push(b); len += b.length; }, obj = (n, ...b) => { at[n] = len; put(`${n} 0 obj\n`); b.forEach(put); put('\nendobj\n'); };
  put('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n');
  obj(1, '<</Type/Catalog/Pages 2 0 R>>');
  obj(2, `<</Type/Pages/Count ${sheets.length}/Kids[${sheets.map((_, i) => `${5 + i * 2} 0 R`).join(' ')}]>>`);
  ['Helvetica', 'Helvetica-Bold'].forEach((f, i) => obj(3 + i, `<</Type/Font/Subtype/Type1/BaseFont/${f}/Encoding/WinAnsiEncoding>>`));
  for (let i = 0; i < sheets.length; i++) {
    const p = new Pen(); p.add('.75 0 0 -.75 0 612 cm');
    sheets[i].forEach((draw, j) => { p.add(`q 1 0 0 1 ${j * 528} 0 cm 0 0 528 816 re W n`); draw(p); p.add('Q'); });
    const raw = bytes(p.o.join('\n')), z = await zip(raw);
    obj(5 + i * 2, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 792 612]/Resources<</Font<</F1 3 0 R/F2 4 0 R>>>>/Contents ${6 + i * 2} 0 R>>`);
    obj(6 + i * 2, `<</Length ${z.length}${z === raw ? '' : '/Filter/FlateDecode'}>>\nstream\n`, z, '\nendstream');
  }
  const x = len; put(`xref\n0 ${at.length}\n0000000000 65535 f \n${at.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${at.length}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}
