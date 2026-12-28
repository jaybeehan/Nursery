'use strict';
// The printable booklet: 20 half-letter pages, two to a landscape letter sheet.
function booklet(fold) {
  const tee = S.tee, clubs = L.playable(S.bag), hs = COURSE.holes.map(h => holeOf(h.n));
  const dot = t => `<i style="background:${TEE_COLOUR[t]}"></i>`;
  const cover = `<section class="cover"><div><h1>The Nursery</h1><p>${S.tee} tees, ${hs.reduce((a, h) => a + teeOf(h)[1], 0).toLocaleString('en-CA')} yards</p></div>
    ${clubs.length ? `<div class="bagt">${clubs.map(c => `<div><span>${c.name}</span><b>${c.yds}${c.from === 'guess' ? '*' : ''}</b></div>`).join('')}</div>${clubs.some(c => c.from === 'guess') ? '<p class="s">* estimated</p>' : ''}` : ''}
    <p class="s">Personal booklet, ${today()}. Not the club’s. Yardages are from the club’s printed book; hazards and greens were measured from satellite images, so allow about 5 yards.</p></section>`;
  const sum = (a, i) => a.reduce((n, h) => n + h.tees[i][1], 0), par = a => a.reduce((n, h) => n + h.par, 0);
  const line = (n, a) => `<tr class="tot"><td>${n}</td><td>${par(a)}</td><td></td>${[0, 1, 2, 3].map(i => `<td>${sum(a, i)}</td>`).join('')}<td></td></tr>`;
  const row = h => `<tr><td>${h.n}</td><td>${h.par}</td><td>${h.hcp}</td>${h.tees.map(t => `<td class="${t[0] === tee ? 'me' : ''}">${t[1]}</td>`).join('')}<td class="box"></td></tr>`;
  const score = `<section><h2>Scorecard</h2><table class="sc"><thead><tr><th>Hole</th><th>Par</th><th>Hcp</th>${L.TEES.map(t => `<th>${dot(t)}${t}</th>`).join('')}<th>Score</th></tr></thead><tbody>${hs.slice(0, 9).map(row).join('')}${line('Out', hs.slice(0, 9))}${hs.slice(9).map(row).join('')}${line('In', hs.slice(9))}${line('Total', hs)}</tbody></table>
    <p class="s">Rating and slope: ${L.TEES.map(t => `${t} ${COURSE.rating[t][0].toFixed(1)} / ${COURSE.rating[t][1]}`).join(', ')}.</p></section>`;
  const page = h => {
    const t = teeOf(h), W = 272, H = 540, v = fitView(h, W, H), c = Math.cos(v.a) * v.k, s = Math.sin(v.a) * v.k, pl = L.plan(h, t[1], S.bag, { trusted: S.trusted });
    let spots = '';
    pl.slice(0, -1).forEach((x, i) => { const p = toScreen(v, L.along(h, x.left)); spots += `<circle cx="${p[0]}" cy="${p[1]}" r="9" fill="#c2410c" stroke="#fff" stroke-width="2"/><text x="${p[0]}" y="${p[1] + 4.5}" text-anchor="middle" font-size="12.5" font-weight="700" fill="#fff">${i + 1}</text>`; });
    const note = (S.notes[h.n] || '').trim(), hz = L.hazards(h, t[1]);
    return `<section class="hole"><header><b>${h.n}</b><span>Par ${h.par}<br>Handicap ${h.hcp}</span><em>${t[1]}</em></header>
      <div class="two"><svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><g transform="matrix(${c} ${s} ${-s} ${c} ${v.x} ${v.y})">${holeArt(h, v.a)}</g>${marks(h, v, t[1])}${spots}</svg>
      <aside><table><tbody>${h.tees.map(x => `<tr class="${x[0] === tee ? 'me' : ''}"><td>${dot(x[0])}${x[0]}</td><td>${x[1]}</td></tr>`).join('')}</tbody></table>
      ${pl.length ? `<div class="plan">${pl.map((x, i) => `<b>${i + 1}. ${x.club.name}</b><br>${x.why}`).join('<br>')}</div>` : ''}
      ${greenPrint(h)}<p class="s">${h.depth} deep, ${h.width} wide, 5 yard squares</p></aside></div>
      ${hz.length ? `<p class="hz">${hz.map(z => `${z.name} <b>${z.reach === z.clear ? z.reach : z.reach + '–' + z.clear}</b>`).join(' &nbsp; ')}</p>` : ''}
      <p class="note">${note ? '<b>My notes:</b> ' + esc(note.length > 260 ? note.slice(0, 257) + '…' : note).replace(/\n+/g, '; ') : esc(h.note)}</p></section>`;
  };
  const p = [cover, score, ...hs.map(page)], sheets = [];
  if (fold) for (let i = 0; i < p.length / 2; i++) { const a = p[p.length - 1 - i], b = p[i]; sheets.push(i % 2 ? [b, a] : [a, b]); }
  else for (let i = 0; i < p.length; i += 2) sheets.push([p[i], p[i + 1]]);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Nursery booklet</title><style>${BOOK_CSS}</style></head><body>${sheets.map(x => `<div class="sheet">${x.join('')}</div>`).join('')}</body></html>`;
}
function greenPrint(h) {
  const loc = p => { const x = (p[0] - h.c[0]) * COURSE.yd, y = (p[1] - h.c[1]) * COURSE.yd; return [-x * h.u[1] + y * h.u[0], x * h.u[0] + y * h.u[1]]; };
  const pts = h.green.map(loc), xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), k = 4.1, W = 186, H = (y1 - y0) * k + 36;
  const sc = p => [W / 2 + (p[0] - (x0 + x1) / 2) * k, 18 + (y1 - p[1]) * k], d = 'M' + pts.map(p => sc(p).map(n => n.toFixed(1)).join(' ')).join('L') + 'Z';
  let g = '';
  for (let i = -8; i <= 8; i++) g += `M${sc([i * 5, 45]).join(' ')}L${sc([i * 5, -45]).join(' ')}M${sc([-45, i * 5]).join(' ')}L${sc([45, i * 5]).join(' ')}`;
  const ar = (S.greens[h.n] || []).map(a => { const p = sc(a), q = sc([a[2], a[3]]), t = Math.atan2(q[1] - p[1], q[0] - p[0]), w = n => `${(q[0] - 7 * Math.cos(t + n)).toFixed(1)} ${(q[1] - 7 * Math.sin(t + n)).toFixed(1)}`; return `<path d="M${p.join(' ')}L${q.join(' ')}M${w(.5)}L${q.join(' ')}L${w(-.5)}" fill="none" stroke="#9a3412" stroke-width="2.2" stroke-linecap="round"/>`; }).join('');
  const t = (y, s) => `<text x="${W / 2}" y="${y}" text-anchor="middle" font-size="12" font-weight="600" fill="#14231b">${s}</text>`, c = sc([0, 0]);
  return `<svg viewBox="0 0 ${W} ${H.toFixed(0)}" width="${W}" height="${H.toFixed(0)}"><clipPath id="g${h.n}"><path d="${d}"/></clipPath><path d="${d}" fill="#e3f2cd"/><path d="${g}" stroke="#a5c795" stroke-width=".8" clip-path="url(#g${h.n})"/><path d="${d}" fill="none" stroke="#1d4f38" stroke-width="1.6"/><circle cx="${c[0]}" cy="${c[1]}" r="2.6"/>${ar}${t(12, `Back +${Math.round(y1)}`)}${t(H - 5, `Front −${Math.round(-y0)}`)}</svg>`;
}
const BOOK_CSS = `@page{size:11in 8.5in;margin:0}*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}body{margin:0;font:13px/1.35 system-ui,Roboto,sans-serif;color:#14231b;font-variant-numeric:tabular-nums}
.sheet{width:1056px;height:815px;display:flex;break-after:page;overflow:hidden}.sheet:last-child{break-after:auto}
section{width:528px;height:815px;padding:26px 28px 20px;overflow:hidden;display:flex;flex-direction:column;gap:9px}p{margin:0}.s{font-size:11.5px;color:#4f5f55}
i{display:inline-block;width:10px;height:10px;border-radius:50%;border:1px solid #14231b;margin-right:5px;vertical-align:-1px}
.cover{background:#1d4f38;color:#fff;justify-content:space-between;padding:52px 44px 36px}.cover h1{font-size:62px;line-height:1;margin:0 0 10px}.cover p{font-size:19px}.cover .s{font-size:12.5px;color:#dbe8da}
.bagt{columns:2;column-gap:32px;font-size:16px}.bagt div{display:flex;justify-content:space-between;border-bottom:1px solid #5b8a72;padding:6px 0;break-inside:avoid}
h2{font-size:30px;margin:0;color:#1d4f38}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #c5d2c8;padding:3px 5px;text-align:right}td:first-child,th:first-child{text-align:left}
.sc td,.sc th{font-size:14px;padding:5px}.sc th{font-size:12px}.tot td{font-weight:700;background:#eef4e6}.me,.me td{font-weight:700;background:#e4eedb}.box{border:1px solid #c5d2c8;width:52px}
header{display:flex;align-items:flex-end;gap:16px;border-bottom:3px solid #1d4f38;padding-bottom:6px}header b{font-size:50px;line-height:.85;color:#1d4f38}header span{flex:1;font-size:14px;line-height:1.25}header em{font-style:normal;font-weight:700;font-size:34px;line-height:.9}
.two{display:flex;gap:14px}.two>svg{flex:none}aside{width:186px;display:flex;flex-direction:column;gap:9px}.plan{font-size:12.5px;line-height:1.3}.hz{border-top:1px solid #c5d2c8;padding-top:7px;font-size:13px}.note{font-size:13px}`;
