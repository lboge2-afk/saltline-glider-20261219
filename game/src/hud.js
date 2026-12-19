// HUD v2: dark glass panels, terrain minimap with route, mission progress,
// bezelled instruments with coloured arcs, dense sortie board.
import { GATES, REFITS, SORTIES, STRIPS, THERMALS } from './config.js';
import { hash2 } from './world.js';

const INK = '#f7ecd2', DIM = '#b7c8c2', RED = '#ff7a5c', GOLD = '#ffcf5e', TEAL = '#63d8c2';
const SERIF = 'Georgia, "Times New Roman", serif';

function panel(ctx, x, y, w, h, r = 14) {
  ctx.save();
  ctx.shadowColor = 'rgba(8,18,28,.45)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 5;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
  const grd = ctx.createLinearGradient(x, y, x, y + h);
  grd.addColorStop(0, 'rgba(11,42,52,.90)'); grd.addColorStop(1, 'rgba(8,30,42,.93)');
  ctx.fillStyle = grd; ctx.fill();
  ctx.restore();
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
  ctx.strokeStyle = 'rgba(247,227,188,.42)'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.beginPath(); ctx.roundRect(x + 1, y + 1, w - 2, h * 0.42, r);
  ctx.fillStyle = 'rgba(255,255,255,.055)'; ctx.fill();
}
function text(ctx, s, x, y, size = 15, weight = 700, color = INK, align = 'left') {
  ctx.font = `${weight} ${size}px system-ui`; ctx.textAlign = align;
  ctx.fillStyle = color; ctx.fillText(s, x, y);
}
function bar(ctx, x, y, w, frac, color) {
  ctx.beginPath(); ctx.roundRect(x, y, w, 7, 4);
  ctx.fillStyle = 'rgba(255,255,255,.16)'; ctx.fill();
  ctx.beginPath(); ctx.roundRect(x, y, Math.max(7, w * Math.max(0, Math.min(1, frac))), 7, 4);
  ctx.fillStyle = color; ctx.fill();
}

export function drawTopBar(ctx, g) {
  panel(ctx, 16, 10, 1248, 52, 14);
  // Wing roundel.
  ctx.fillStyle = RED; ctx.beginPath(); ctx.arc(48, 40, 19, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.moveTo(33, 44); ctx.lineTo(64, 34); ctx.lineTo(58, 42);
  ctx.lineTo(48, 43); ctx.lineTo(50, 50); ctx.lineTo(44, 50); ctx.lineTo(42, 44);
  ctx.closePath(); ctx.fill();
  ctx.font = `900 27px ${SERIF}`; ctx.textAlign = 'left'; ctx.fillStyle = INK;
  ctx.fillText('Saltline Glider', 78, 47);
  text(ctx, '12 SORTIES · 9 THERMALS · 24 GATES · 6 PANS · NO ENGINE', 330, 45, 12.5, 800, DIM);
  const s = SORTIES[g.sortie];
  text(ctx, `SORTIE ${g.sortie + 1}/12 — ${s.name}`, 1246, 38, 18, 900, GOLD, 'right');
  text(ctx, s.task, 1246, 59, 13.5, 600, DIM, 'right');
  // Heading tape.
  panel(ctx, 466, 70, 348, 34, 10);
  for (let d = -75; d <= 75; d += 15) {
    const base = Math.round(g.hdg / 15) * 15;
    const h = ((base + d) % 360 + 360) % 360;
    const x = 640 + (base + d - g.hdg) * 2.25;
    if (x < 478 || x > 802) continue;
    if (h % 30 === 0) {
      const label = h === 0 ? 'N' : h === 90 ? 'E' : h === 180 ? 'S' : h === 270 ? 'W'
        : String(h / 10).padStart(2, '0');
      text(ctx, label, x, 93, 14, h % 90 === 0 ? 900 : 700, h === 0 ? RED : INK, 'center');
    } else {
      ctx.fillStyle = DIM; ctx.fillRect(x - 1, 87, 2, 8);
    }
  }
  ctx.fillStyle = GOLD; ctx.beginPath();
  ctx.moveTo(640, 107); ctx.lineTo(631, 94); ctx.lineTo(649, 94); ctx.closePath(); ctx.fill();
}

export function drawMinimap(ctx, g) {
  panel(ctx, 16, 118, 202, 256);
  text(ctx, 'SALT BASIN', 32, 144, 14, 900);
  text(ctx, 'N ↑', 202, 144, 14, 800, RED, 'right');
  const mx = (x) => 117 + x / 92, mz = (z) => 368 - z / 158;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(28, 162, 178, 212, 8); ctx.clip();
  ctx.fillStyle = '#efe6cf'; ctx.fillRect(28, 162, 178, 212);
  // Mesa shoulders with contour speckle.
  for (const side of [0, 1]) {
    const grd = ctx.createLinearGradient(side ? 206 : 28, 0, side ? 172 : 62, 0);
    grd.addColorStop(0, '#8c4a2c'); grd.addColorStop(1, 'rgba(176,106,64,.25)');
    ctx.fillStyle = grd;
    ctx.beginPath();
    const x0 = side ? 206 : 28, dir = side ? -1 : 1;
    ctx.moveTo(x0, 162);
    for (let y = 162; y <= 374; y += 18)
      ctx.lineTo(x0 + dir * (24 + hash2(y, side * 9 + 3) * 16), y);
    ctx.lineTo(x0, 374); ctx.closePath(); ctx.fill();
  }
  // Salt crack speckle + road.
  ctx.fillStyle = 'rgba(150,124,88,.4)';
  for (let i = 0; i < 90; i++)
    ctx.fillRect(58 + hash2(i, 61) * 118, 166 + hash2(i, 63) * 204, 2.4, 1.4);
  ctx.strokeStyle = 'rgba(150,116,74,.8)'; ctx.lineWidth = 3; ctx.beginPath();
  for (let z = 0; z <= 30000; z += 1500) {
    const px = mx(Math.sin(z * 0.00016) * 1500), py = mz(z);
    z ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
  }
  ctx.stroke();
  // Route to next gate, dashed gold.
  const gate = GATES[g.gatesHit];
  if (gate) {
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2.4; ctx.setLineDash([6, 5]);
    ctx.beginPath(); ctx.moveTo(mx(g.x), mz(g.z)); ctx.lineTo(mx(gate.x), mz(gate.z)); ctx.stroke();
    ctx.setLineDash([]);
  }
  for (const t of THERMALS) {
    const used = g.thermalsUsed.has(t.name);
    ctx.strokeStyle = used ? '#2f9e6e' : '#2f7fc4'; ctx.lineWidth = 2;
    ctx.fillStyle = used ? 'rgba(47,158,110,.25)' : 'rgba(47,127,196,.18)';
    ctx.beginPath(); ctx.arc(mx(t.x), mz(t.z), 9, 0, 7); ctx.fill(); ctx.stroke();
    text(ctx, `+${t.lift.toFixed(0)}`, mx(t.x), mz(t.z) + 3.5, 9.5, 900, used ? '#1d7a4d' : '#1d5f9e', 'center');
  }
  for (const s of STRIPS) {
    ctx.fillStyle = '#2c343c';
    ctx.save(); ctx.translate(mx(s.x), mz(s.z)); ctx.rotate((s.hdg * Math.PI) / 180);
    ctx.fillRect(-3, -10, 6, 20);
    ctx.fillStyle = GOLD; ctx.fillRect(-1, -10, 2, 20);
    ctx.restore();
  }
  GATES.slice(g.gatesHit, g.gatesHit + 4).forEach((gt, i) => {
    ctx.fillStyle = i === 0 ? GOLD : '#8aa0b0';
    ctx.strokeStyle = '#12222f'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(mx(gt.x), mz(gt.z), i === 0 ? 6.5 : 4.5, 0, 7); ctx.fill(); ctx.stroke();
  });
  ctx.restore();
  // Glider arrow with halo.
  ctx.save(); ctx.translate(mx(g.x), mz(g.z));
  ctx.fillStyle = 'rgba(255,106,85,.3)'; ctx.beginPath(); ctx.arc(0, 0, 15, 0, 7); ctx.fill();
  ctx.rotate((g.hdg * Math.PI) / 180);
  ctx.fillStyle = RED; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(8, 9); ctx.lineTo(0, 4.5); ctx.lineTo(-8, 9);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}

export function drawMissionCard(ctx, g, windKt) {
  const s = SORTIES[g.sortie];
  panel(ctx, 1006, 118, 258, 256);
  text(ctx, 'MISSION', 1024, 144, 14, 900, RED);
  text(ctx, `${windKt} kt wind`, 1246, 144, 13, 800, TEAL, 'right');
  ctx.font = `900 23px ${SERIF}`; ctx.textAlign = 'left'; ctx.fillStyle = INK; ctx.fillText(s.name, 1024, 174);
  const words = s.task.split(' '); let line = '', y = 198;
  for (const w of words) {
    if ((line + w).length > 27) { text(ctx, line, 1024, y, 14.5, 600, DIM); y += 19; line = ''; }
    line += w + ' ';
  }
  text(ctx, line, 1024, y, 14.5, 600, DIM);
  const rows = [
    ['Gates threaded', `${g.gatesHit} / 24`, g.gatesHit / 24, GOLD],
    ['Thermals used', `${g.thermalsUsed.size} / 9`, g.thermalsUsed.size / 9, TEAL],
    ['Ballast', `${Math.round(g.ballast)} L`, g.ballast / 100, '#7fd4ff'],
    ['Wing stress', `${Math.round(g.stress)}%`, g.stress / 100, g.stress > 78 ? RED : '#ffb04d'],
  ];
  rows.forEach(([k, v, frac, col], i) => {
    const ry = 246 + i * 31;
    text(ctx, k, 1024, ry, 13.5, 700, DIM);
    text(ctx, v, 1246, ry, 14, 900, k === 'Wing stress' && g.stress > 78 ? RED : INK, 'right');
    bar(ctx, 1024, ry + 6, 222, frac, col);
  });
  text(ctx, 'Sortie time', 1024, 366, 13.5, 700, DIM);
  text(ctx, `${Math.floor(g.time / 60)}:${String(Math.floor(g.time % 60)).padStart(2, '0')}`,
    1246, 366, 14, 900, INK, 'right');
}

function gauge(ctx, x, y, r, label, value, unit, frac, color) {
  frac = Math.max(0, Math.min(1, frac));
  // Bezel + face.
  const bez = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
  bez.addColorStop(0, '#5a6a78'); bez.addColorStop(0.5, '#222e3a'); bez.addColorStop(1, '#485664');
  ctx.beginPath(); ctx.arc(x, y, r + 4, 0, 7); ctx.fillStyle = bez; ctx.fill();
  const face = ctx.createRadialGradient(x - r * 0.3, y - r * 0.4, r * 0.2, x, y, r);
  face.addColorStop(0, '#24384c'); face.addColorStop(1, '#0d1a28');
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = face; ctx.fill();
  // Coloured arc to current value.
  ctx.strokeStyle = color; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(x, y, r - 7, Math.PI * 0.75, Math.PI * 0.75 + frac * Math.PI * 1.5); ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + i * Math.PI * 1.5 / 10;
    ctx.strokeStyle = i > 8 ? RED : 'rgba(230,238,244,.85)'; ctx.lineWidth = i % 5 ? 1.6 : 2.6;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * (r - 15), y + Math.sin(a) * (r - 15));
    ctx.lineTo(x + Math.cos(a) * (r - 11), y + Math.sin(a) * (r - 11)); ctx.stroke();
  }
  const a = Math.PI * 0.75 + frac * Math.PI * 1.5;
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 3.6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x - Math.cos(a) * 8, y - Math.sin(a) * 8);
  ctx.lineTo(x + Math.cos(a) * (r - 16), y + Math.sin(a) * (r - 16)); ctx.stroke();
  ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, 5.5, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, 2.2, 0, 7); ctx.fill();
  // Glass reflection.
  ctx.fillStyle = 'rgba(255,255,255,.10)';
  ctx.beginPath(); ctx.ellipse(x - r * 0.34, y - r * 0.48, r * 0.5, r * 0.24, -0.6, 0, 7); ctx.fill();
  text(ctx, label, x, y + r + 20, 11.5, 900, DIM, 'center');
  text(ctx, `${value}`, x, y + 27, 16, 900, '#fff', 'center');
}

export function drawInstruments(ctx, g) {
  panel(ctx, 252, 596, 776, 114, 18);
  gauge(ctx, 338, 648, 38, 'ALTITUDE m', Math.round(g.alt), '', g.alt / 2000, GOLD);
  gauge(ctx, 488, 648, 38, 'AIRSPEED kt', Math.round(g.speed), '', g.speed / 120, '#7fd4ff');
  gauge(ctx, 638, 648, 38, 'VARIO m/s', g.vario.toFixed(1), '', (g.vario + 4) / 9,
    g.vario > 0 ? '#63d68a' : RED);
  gauge(ctx, 788, 648, 38, 'HEADING °', String(Math.round(g.hdg)).padStart(3, '0'), '', g.hdg / 360, '#e8eef4');
  gauge(ctx, 938, 648, 38, 'STRESS %', Math.round(g.stress), '', g.stress / 100,
    g.stress > 78 ? RED : '#ffb04d');
  if (g.brake > 0.1) {
    ctx.fillStyle = 'rgba(214,58,47,.92)';
    ctx.beginPath(); ctx.roundRect(574, 556, 132, 26, 8); ctx.fill();
    text(ctx, 'AIRBRAKE', 640, 574, 14, 900, '#fff', 'center');
  } else if (g.vario > 1.2) {
    ctx.fillStyle = 'rgba(23,110,60,.92)';
    ctx.beginPath(); ctx.roundRect(516, 556, 248, 26, 8); ctx.fill();
    text(ctx, `LIFT +${g.vario.toFixed(1)} — CIRCLE TO CLIMB`, 640, 574, 14, 900, '#fff', 'center');
  }
}

export function drawMissionBoard(ctx, g) {
  ctx.fillStyle = 'rgba(10,30,42,.55)'; ctx.fillRect(0, 0, 1280, 720);
  ctx.save();
  ctx.shadowColor = 'rgba(20,24,16,.5)'; ctx.shadowBlur = 26; ctx.shadowOffsetY = 8;
  ctx.beginPath(); ctx.roundRect(176, 70, 928, 580, 18);
  const paper = ctx.createLinearGradient(0, 70, 0, 650);
  paper.addColorStop(0, '#fbf2da'); paper.addColorStop(1, '#f1dfba');
  ctx.fillStyle = paper; ctx.fill(); ctx.restore();
  ctx.beginPath(); ctx.roundRect(176, 70, 928, 580, 18);
  ctx.strokeStyle = '#a85a36'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.beginPath(); ctx.roundRect(190, 84, 900, 552, 12);
  ctx.strokeStyle = 'rgba(168,90,54,.45)'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.font = `900 36px ${SERIF}`; ctx.textAlign = 'left'; ctx.fillStyle = '#17384f';
  ctx.fillText('Saltline — 12 Sorties', 216, 128);
  text(ctx, 'No engine. Altitude is money: spend it on gates, earn it in thermals, land dead-stick.',
    216, 156, 15.5, 600, '#5c6a62');
  text(ctx, '9 THERMALS · 24 GATES · 6 PANS', 1064, 128, 13, 900, '#a85a36', 'right');
  SORTIES.forEach((s, i) => {
    const col = i < 6 ? 0 : 1, row = i % 6;
    const x = 216 + col * 452, y = 182 + row * 58;
    const active = i === g.sortie, done = i < g.sortie;
    ctx.beginPath(); ctx.roundRect(x, y, 432, 50, 11);
    ctx.fillStyle = active ? 'rgba(214,58,47,.13)' : 'rgba(255,252,240,.72)'; ctx.fill();
    ctx.strokeStyle = active ? '#d63a2f' : 'rgba(92,106,98,.35)'; ctx.lineWidth = active ? 2 : 1; ctx.stroke();
    // Number chip.
    ctx.fillStyle = active ? '#d63a2f' : done ? '#2f7a5e' : 'rgba(23,56,79,.14)';
    ctx.beginPath(); ctx.arc(x + 26, y + 25, 15, 0, 7); ctx.fill();
    text(ctx, done ? '✓' : `${i + 1}`, x + 26, y + 31, 15, 900, active || done ? '#fdf6e0' : '#17384f', 'center');
    text(ctx, s.name, x + 52, y + 23, 17, 900, active ? '#b0281e' : '#17384f');
    text(ctx, s.task, x + 52, y + 42, 13, 600, '#5c6a62');
    text(ctx, `${s.wind} kt`, x + 414, y + 23, 13, 900, '#1d7a6e', 'right');
    text(ctx, s.kind.toUpperCase(), x + 414, y + 42, 10.5, 800, '#8a7a5c', 'right');
  });
  text(ctx, 'REFITS BETWEEN SORTIES', 216, 552, 13, 900, '#b0281e');
  REFITS.forEach((r, i) => {
    const x = 216 + (i % 2) * 452, y = 566 + Math.floor(i / 2) * 34;
    ctx.fillStyle = 'rgba(29,122,110,.14)';
    ctx.beginPath(); ctx.roundRect(x, y, 432, 28, 8); ctx.fill();
    text(ctx, `${r.name} — ${r.note}`, x + 14, y + 19, 13.5, 700, '#17384f');
  });
}

export function drawLandingCard(ctx, g, grade) {
  if (!grade) return;
  // Compact card parked right of centre, so the glider on final and the
  // strip threshold stay in frame beside it instead of behind it.
  const cx = 668, cy = 116, cw = 312, ch = 232, mid = cx + cw / 2;
  ctx.save();
  ctx.shadowColor = 'rgba(20,24,16,.45)'; ctx.shadowBlur = 22; ctx.shadowOffsetY = 7;
  ctx.beginPath(); ctx.roundRect(cx, cy, cw, ch, 16);
  const lp = ctx.createLinearGradient(0, cy, 0, cy + ch);
  lp.addColorStop(0, '#fbf2da'); lp.addColorStop(1, '#f1dfba');
  ctx.fillStyle = lp; ctx.fill(); ctx.restore();
  ctx.beginPath(); ctx.roundRect(cx, cy, cw, ch, 16);
  ctx.strokeStyle = '#a85a36'; ctx.lineWidth = 2.2; ctx.stroke();
  ctx.font = `900 21px ${SERIF}`; ctx.textAlign = 'center'; ctx.fillStyle = '#17384f';
  ctx.fillText(g.crashed ? 'Rough Arrival' : 'Dead-Stick Landing', mid, cy + 38);
  const col = grade.grade === 'S' ? '#63d68a' : grade.grade === 'A' ? GOLD : RED;
  ctx.fillStyle = col; ctx.beginPath(); ctx.arc(mid, cy + 86, 34, 0, 7);
  ctx.globalAlpha = 0.18; ctx.fill(); ctx.globalAlpha = 1;
  ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.stroke();
  text(ctx, grade.grade, mid, cy + 104, 48, 900, col, 'center');
  text(ctx, grade.note, mid, cy + 144, 14.5, 700, '#5c6a62', 'center');
  const stats = [
    ['Touchdown', `${Math.round(g.speed)} kt`],
    ['Sink', `${g.vario.toFixed(1)} m/s`],
    ['Gates', `${g.gatesHit}/24`],
  ];
  stats.forEach(([k, v], i) => {
    const x = cx + 62 + i * 94;
    text(ctx, k.toUpperCase(), x, cy + 172, 10.5, 900, '#8a7a5c', 'center');
    text(ctx, v, x, cy + 192, 16, 900, '#17384f', 'center');
  });
  text(ctx, 'R — next sortie', mid, cy + 218, 13, 800, '#b0281e', 'center');
}

export function drawHud(ctx, g, windKt, opts = {}) {
  drawTopBar(ctx, g);
  drawMinimap(ctx, g);
  drawMissionCard(ctx, g, windKt);
  drawInstruments(ctx, g);
  if (opts.board) drawMissionBoard(ctx, g);
  if (opts.grade) drawLandingCard(ctx, g, opts.grade);
}
