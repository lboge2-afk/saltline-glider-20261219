// Scene renderer v4: real perspective chase camera over a heightfield
// salt basin. The glider is a shaded polygon mesh projected through the
// same camera as the terrain, gates, thermals and strips — foreshortening,
// horizon and distance falloff come from the projection, not from tricks.
// Pure canvas 2D, deterministic, no assets.
import { GATES, STRIPS, THERMALS } from './config.js';
import { hash2, stripFrame } from './world.js';

export const VIEW = { w: 1280, h: 720, focal: 880 };

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
function mixc(a, b, t) { return [0, 1, 2].map((i) => Math.round(lerp(a[i], b[i], t))); }
function css(c, a = 1) { return a >= 1 ? `rgb(${c[0]},${c[1]},${c[2]})` : `rgba(${c[0]},${c[1]},${c[2]},${a})`; }
const HAZE = [208, 219, 204];
const SUN = (() => { const v = [0.52, 0.82, 0.3]; const l = Math.hypot(...v); return v.map((n) => n / l); })();

// ---------- terrain heightfield (render-only; physics keeps mesaHeight) ----------
// Plateau buttes: [x, z, radiusX, radiusZ, height]. The pair at z~9300
// flanks gate 6 as a canyon; the rest ring the basin at varied depth.
const BUTTES = [
  [650, 9300, 1250, 1700, 690], [3650, 9300, 1300, 1800, 740],
  [-5400, 4600, 1900, 2400, 780], [5600, 5200, 1800, 2200, 700],
  [-5800, 11800, 2100, 2600, 860], [5900, 14200, 2000, 2500, 820],
  [-5600, 19600, 1900, 2400, 800], [5700, 22800, 2100, 2600, 880],
  [-5200, 26800, 1800, 2200, 760], [5400, 28600, 1900, 2300, 800],
  [-900, 32200, 4200, 2400, 920], [4300, 31800, 3000, 2200, 840],
  [-4550, 8200, 900, 1500, 300], [4700, 17800, 950, 1600, 330],
  [-4650, 23800, 900, 1500, 310],
];
export function terrainH(x, z) {
  let h = 0;
  // Basin walls rising beyond the pan edges, ridged along z.
  const edge = smooth(4300, 7800, Math.abs(x));
  if (edge > 0) {
    const ridge = 0.72 + 0.28 * Math.sin(z * 0.00038 + Math.sign(x) * 1.7)
      + 0.16 * Math.sin(z * 0.0011 + x * 0.0004);
    h = Math.max(h, edge * 640 * ridge);
  }
  for (const [bx, bz, rx, rz, bh] of BUTTES) {
    const dx = (x - bx) / rx, dz = (z - bz) / rz;
    const r2 = dx * dx + dz * dz;
    if (r2 > 1.44) continue;
    const r = Math.sqrt(r2);
    // Flat cap, steep flank: plateau profile.
    let bh2 = bh * (1 - smooth(0.52, 1.12, r));
    // Sediment terracing on the flank.
    if (bh2 > 30 && bh2 < bh - 30) bh2 = Math.floor(bh2 / 78) * 78 + (bh2 % 78) * 0.32;
    if (bh2 > h) h = bh2;
  }
  return h;
}

// ---------- camera ----------
// opts stages the shot: closer hero framing for the cover, a shifted
// principal point so the glider/strip sit clear of the HUD panels.
export function makeCamera(g, cockpit = false, opts = {}) {
  const rad = (g.hdg * Math.PI) / 180;
  const F = [Math.sin(rad), 0, Math.cos(rad)];        // glider forward (x, up, z)
  const R = [Math.cos(rad), 0, -Math.sin(rad)];       // glider right
  const back = opts.back ?? (cockpit ? 31 : 40);
  const side = opts.side ?? (cockpit ? 7.5 : 9.5);
  const up = opts.up ?? (cockpit ? 10 : 12.5);
  const focal = opts.focal ?? VIEW.focal;
  const shiftX = opts.shiftX ?? 0, shiftY = opts.shiftY ?? 0;
  const cam = [
    g.x - F[0] * back + R[0] * side,
    g.alt + up,
    g.z - F[2] * back + R[2] * side,
  ];
  const lookD = opts.look ?? 175, drop = opts.drop ?? 34;
  const look = [g.x + F[0] * lookD, g.alt - drop, g.z + F[2] * lookD];
  let fwd = [look[0] - cam[0], look[1] - cam[1], look[2] - cam[2]];
  const fl = Math.hypot(...fwd); fwd = fwd.map((v) => v / fl);
  // right = up x fwd ; camUp = fwd x right
  let right = [fwd[2], 0, -fwd[0]];
  const rl = Math.hypot(right[0], right[2]) || 1; right = [right[0] / rl, 0, right[2] / rl];
  let camUp = [
    fwd[1] * right[2] - fwd[2] * right[1],
    fwd[2] * right[0] - fwd[0] * right[2],
    fwd[0] * right[1] - fwd[1] * right[0],
  ];
  // Partial roll with bank: horizon tilts a little, glider banks a lot.
  const roll = (-g.bank * Math.PI / 180) * (opts.rollK ?? 0.20);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const r2 = right.map((v, i) => v * cr + camUp[i] * sr);
  const u2 = camUp.map((v, i) => v * cr - right[i] * sr);
  right = r2; camUp = u2;
  const project = (x, y, z) => {
    const dx = x - cam[0], dy = y - cam[1], dz = z - cam[2];
    const cz = dx * fwd[0] + dy * fwd[1] + dz * fwd[2];
    if (cz < 2.5) return null;
    const cx = dx * right[0] + dy * right[1] + dz * right[2];
    const cy = dx * camUp[0] + dy * camUp[1] + dz * camUp[2];
    const s = focal / cz;
    return { x: VIEW.w / 2 + shiftX + cx * s, y: VIEW.h / 2 + shiftY - cy * s, s, dz: cz };
  };
  // Screen y of the true horizon (far ground point straight ahead).
  const far = project(g.x + F[0] * 16000, 0, g.z + F[2] * 16000);
  return { project, cam, F, R, horizonY: far ? far.y : 250 };
}

function poly(ctx, pts, fill, stroke, strokeW = 1) {
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = strokeW; ctx.stroke(); }
}
function line(ctx, a, b, style, width) {
  ctx.strokeStyle = style; ctx.lineWidth = width; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
}

// HUD rects world labels must never sit under (hud.js layout).
const HUD_RECTS = [
  [0, 0, 1280, 74],        // top bar
  [458, 70, 364, 48],      // compass tape
  [10, 120, 214, 274],     // minimap
  [1000, 120, 270, 274],   // mission card
  [230, 582, 820, 138],    // instruments
];
function labelSpot(x, y, gradePresent) {
  const rects = gradePresent ? [...HUD_RECTS, [660, 108, 328, 248]] : HUD_RECTS;
  for (const [rx, ry, rw, rh] of rects) {
    if (x > rx - 46 && x < rx + rw + 46 && y > ry - 14 && y < ry + rh + 14) {
      // Side panels: hide rather than drag the label across the scene.
      if (rw < 300) return null;
      y = ry + rh + 30; // top bar / compass / landing card: drop below
    }
  }
  if (x < 60 || x > 1220 || y < 96 || y > 566) return null;
  return { x, y };
}
// World labels queue up and draw after the glider, so a wing can never
// slice through text; labelSpot keeps them out from under HUD panels.
const LABELS = [];
function worldLabel(ctx, txt, x, y, size, color, gradePresent) {
  const spot = labelSpot(x, y, gradePresent);
  if (spot) LABELS.push({ txt, x: spot.x, y: spot.y, size, color });
}
function flushLabels(ctx) {
  for (const l of LABELS) {
    ctx.font = `800 ${l.size}px system-ui`; ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(13,30,46,.85)'; ctx.lineWidth = 4.5;
    ctx.strokeText(l.txt, l.x, l.y);
    ctx.fillStyle = l.color; ctx.fillText(l.txt, l.x, l.y);
  }
  LABELS.length = 0;
}

// ---------- sky ----------
function cumulus(ctx, cx, cy, w, alpha) {
  const puffs = [[0, 0, 1], [-0.45, 0.16, 0.62], [0.46, 0.14, 0.68], [-0.16, -0.3, 0.55], [0.22, -0.36, 0.5], [0.02, -0.52, 0.38]];
  for (const [ox, oy, s] of puffs) {
    const px = cx + ox * w, py = cy + oy * w * 0.42, r = w * 0.30 * s;
    const grd = ctx.createRadialGradient(px, py - r * 0.5, r * 0.1, px, py, r * 1.3);
    grd.addColorStop(0, `rgba(255,255,255,${0.92 * alpha})`);
    grd.addColorStop(0.55, `rgba(240,246,250,${0.82 * alpha})`);
    grd.addColorStop(0.85, `rgba(196,212,226,${0.38 * alpha})`);
    grd.addColorStop(1, 'rgba(196,212,226,0)');
    ctx.fillStyle = grd;
    ctx.beginPath(); ctx.ellipse(px, py, r * 1.4, r * 0.74, 0, 0, 7); ctx.fill();
  }
  // Flat shaded base — the thermal marker, grey-blue not cartoon white.
  const base = ctx.createLinearGradient(0, cy + w * 0.02, 0, cy + w * 0.2);
  base.addColorStop(0, `rgba(126,152,178,${0.34 * alpha})`);
  base.addColorStop(1, 'rgba(126,152,178,0)');
  ctx.fillStyle = base;
  ctx.beginPath(); ctx.ellipse(cx, cy + w * 0.11, w * 0.54, w * 0.085, 0, 0, 7); ctx.fill();
}

function skyline(ctx, g, baseY, amp, seed, col, hazeA) {
  const pts = [];
  for (let x = -60; x <= VIEW.w + 60; x += 46) {
    const idx = Math.floor((x + g.hdg * 6.5) / 46) + seed * 41;
    const n = hash2(idx, seed), n2 = hash2(idx + 1, seed);
    const top = baseY - 14 - Math.max(n, n2 * 0.92) * amp; // plateau tops
    pts.push([x, top]);
  }
  ctx.beginPath(); ctx.moveTo(-60, baseY + 6);
  for (const [x, y] of pts) ctx.lineTo(x, y);
  ctx.lineTo(VIEW.w + 60, baseY + 6); ctx.closePath();
  const grd = ctx.createLinearGradient(0, baseY - amp, 0, baseY + 6);
  grd.addColorStop(0, col[0]); grd.addColorStop(1, col[1]);
  ctx.fillStyle = grd; ctx.fill();
  ctx.strokeStyle = 'rgba(255,230,196,.4)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
  if (hazeA > 0) { ctx.fillStyle = `rgba(219,230,222,${hazeA})`; ctx.fillRect(0, baseY - amp - 16, VIEW.w, amp + 24); }
}

export function drawSky(ctx, g, cam, tick = 0) {
  const hy = cam.horizonY;
  const sky = ctx.createLinearGradient(0, 0, 0, hy + 90);
  sky.addColorStop(0, '#0d3f74'); sky.addColorStop(0.38, '#2a6da8');
  sky.addColorStop(0.72, '#72a9cc'); sky.addColorStop(1, '#dbe6cb');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, VIEW.w, hy + 90);
  // Noon sun, drifting slowly against heading.
  const sx = 955 - ((g.hdg + 180) % 360 - 180) * 1.6, sy = 92;
  const halo = ctx.createRadialGradient(sx, sy, 4, sx, sy, 250);
  halo.addColorStop(0, 'rgba(255,250,218,.9)'); halo.addColorStop(0.18, 'rgba(255,242,186,.38)');
  halo.addColorStop(1, 'rgba(255,242,186,0)');
  ctx.fillStyle = halo; ctx.fillRect(sx - 270, 0, 540, 360);
  ctx.fillStyle = '#fffdf2'; ctx.beginPath(); ctx.arc(sx, sy, 16, 0, 7); ctx.fill();
  // Small soft cumulus streets, high and sparse.
  for (let i = 0; i < 4; i++) {
    const cx = (((i * 431 - g.hdg * 4.6) % 1620) + 1620) % 1620 - 170;
    cumulus(ctx, cx, 46 + (i % 3) * 36, 38 + (i % 4) * 11, 0.38);
  }
  // Distant ranges behind the heightfield, hazed by depth.
  skyline(ctx, g, hy + 4, 52, 3, ['#5d82a2', '#87987f'], 0.18);
  skyline(ctx, g, hy + 10, 84, 7, ['#9a5832', '#6c3d22'], 0.04);
  // Horizon heat haze.
  const hz = ctx.createLinearGradient(0, hy - 30, 0, hy + 52);
  hz.addColorStop(0, 'rgba(232,238,220,0)'); hz.addColorStop(0.55, 'rgba(232,238,220,.34)');
  hz.addColorStop(1, 'rgba(236,240,226,0)');
  ctx.fillStyle = hz; ctx.fillRect(0, hy - 30, VIEW.w, 82);
}

// ---------- terrain mesh ----------
function groundColor(wx, wz, h, slope) {
  if (h > 36) {
    // Strata bands by altitude, darkened on steep shadow faces.
    const band = Math.floor(h / 82) % 4;
    let c = [[136, 70, 38], [162, 92, 50], [114, 54, 30], [176, 108, 62]][band];
    if (h > 560) c = mixc(c, [142, 96, 58], 0.4);          // scrubby cap
    const shade = 1 - Math.min(0.42, slope * 0.55);
    return c.map((v) => Math.round(v * shade));
  }
  // Salt pan: per-plate tint (240 m cells) + broad mineral wash. Contrast
  // is deliberate — the v3 pan read as an empty pale void.
  const n = hash2(Math.floor(wx / 95), Math.floor(wz / 95));
  const wash = 0.5 + 0.5 * Math.sin(wx * 0.00031 + wz * 0.00017) * Math.sin(wz * 0.00023 - 1.2);
  let c;
  if (n > 0.955) c = [148, 182, 166];        // teal mineral plate
  else if (n > 0.84) c = [202, 160, 106];   // ochre plate
  else if (n > 0.58) c = [222, 188, 138];
  else if (n > 0.30) c = [234, 208, 164];
  else c = [243, 224, 186];
  c = mixc(c, [230, 206, 168], 0.22);
  c = mixc(c, [204, 168, 118], wash * 0.42);
  if (Math.abs(wx) > 3600) c = mixc(c, [186, 136, 90], smooth(3600, 4700, Math.abs(wx)) * 0.8);
  return c;
}

export function drawTerrain(ctx, g, cam) {
  const { project, F, R } = cam;
  // Base wash so no sky leaks below the mesh edge.
  const base = ctx.createLinearGradient(0, cam.horizonY, 0, VIEW.h);
  base.addColorStop(0, '#d6bf96'); base.addColorStop(1, '#e9d6a9');
  ctx.fillStyle = base; ctx.fillRect(0, cam.horizonY, VIEW.w, VIEW.h - cam.horizonY);

  // Rows denser near the camera, lanes widening with distance.
  const rows = [];
  let d = -90;
  while (d < 15500) { rows.push(d); d += Math.max(56, d * 0.23 + 50); }
  rows.push(16500);
  const LANES = 25;
  const grid = rows.map((dist) => {
    const half = 780 + Math.max(0, dist) * 0.98;
    const row = [];
    for (let i = 0; i <= LANES; i++) {
      const l = (i / LANES * 2 - 1) * half;
      const wx = g.x + F[0] * dist + R[0] * l;
      const wz = g.z + F[2] * dist + R[2] * l;
      const h = terrainH(wx, wz);
      row.push({ wx, wz, h, p: project(wx, h, wz) });
    }
    return row;
  });
  for (let r = grid.length - 2; r >= 0; r--) {
    const near = grid[r], far = grid[r + 1];
    const dist = rows[r + 1];
    const hazeT = clamp01((dist - 5200) / 9500) * 0.56;
    for (let i = 0; i < LANES; i++) {
      const a = near[i], b = near[i + 1], c = far[i + 1], e = far[i];
      if (!(a.p && b.p && c.p && e.p)) continue;
      if (Math.max(a.p.x, b.p.x, c.p.x, e.p.x) < -40 || Math.min(a.p.x, b.p.x, c.p.x, e.p.x) > VIEW.w + 40) continue;
      const hs = [a.h, b.h, c.h, e.h];
      const hAvg = (hs[0] + hs[1] + hs[2] + hs[3]) / 4;
      const slope = (Math.max(...hs) - Math.min(...hs)) / Math.max(60, dist * 0.16 + 46);
      let col = groundColor((a.wx + c.wx) / 2, (a.wz + c.wz) / 2, hAvg, slope);
      // Aspect shading from the quad normal: sun faces bright, shadow
      // faces dark — this is what gives mesas/canyon walls their depth.
      const ux = c.wx - a.wx, uy = c.h - a.h, uz = c.wz - a.wz;
      const vx = e.wx - a.wx, vy = e.h - a.h, vz = e.wz - a.wz;
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const nl = Math.hypot(nx, ny, nz) || 1;
      const lit = Math.abs((nx * SUN[0] + ny * SUN[1] + nz * SUN[2]) / nl);
      const jitter = 0.945 + hash2(Math.round(a.wx / 170), Math.round(a.wz / 170)) * 0.1;
      const shadeF = (hAvg > 36 ? 0.58 + lit * 0.6 : 0.92 + lit * 0.14) * jitter;
      col = col.map((w) => Math.min(255, Math.round(w * shadeF)));
      if (hazeT > 0.02) col = mixc(col, HAZE, hazeT);
      poly(ctx, [a.p, b.p, c.p, e.p], css(col));
    }
  }

  // Cracked salt polygons: jittered world grid seams, perspective-distorted.
  const cell = 240;
  const gx0 = Math.floor((g.x - 4800) / cell), gx1 = Math.floor((g.x + 4800) / cell);
  const gz0 = Math.floor((g.z - 600) / cell), gz1 = Math.floor((g.z + 6600) / cell);
  const nodes = new Map();
  const node = (ix, iz) => {
    const k = ix * 100003 + iz;
    if (!nodes.has(k)) {
      const wx = ix * cell + (hash2(ix, iz) - 0.5) * cell * 0.88;
      const wz = iz * cell + (hash2(iz, ix + 77) - 0.5) * cell * 0.88;
      nodes.set(k, Math.abs(wx) < 4400 && terrainH(wx, wz) < 30 ? project(wx, 1.5, wz) : null);
    }
    return nodes.get(k);
  };
  const crackSegs = new Map();
  const addSeg = (p, q, a, w) => {
    const k = `${Math.round(a * 8)}|${Math.round(w * 1.6)}`;
    if (!crackSegs.has(k)) crackSegs.set(k, { a, w, pts: [] });
    crackSegs.get(k).pts.push(p, q);
  };
  for (let iz = gz0; iz < gz1; iz++) {
    for (let ix = gx0; ix < gx1; ix++) {
      const p = node(ix, iz);
      if (!p || p.dz > 6800 || p.x < -60 || p.x > VIEW.w + 60) continue;
      const a = 0.68 * (1 - clamp01(p.dz / 6800)) + 0.08;
      const q = node(ix + 1, iz), r = node(ix, iz + 1);
      if (q) addSeg(p, q, a, Math.min(5, Math.max(0.8, p.s * 3)));
      if (r) addSeg(p, r, a * 0.85, Math.min(4.4, Math.max(0.8, p.s * 2.6)));
    }
  }
  ctx.lineCap = 'round';
  for (const { a, w, pts } of crackSegs.values()) {
    ctx.strokeStyle = `rgba(108,80,48,${a})`; ctx.lineWidth = w;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i += 2) { ctx.moveTo(pts[i].x, pts[i].y); ctx.lineTo(pts[i + 1].x, pts[i + 1].y); }
    ctx.stroke();
  }

  // Fine crack layer for the near field (landing / low passes).
  if (g.alt < 460) {
    const fc = 95;
    const fx0 = Math.floor((g.x - 1900) / fc), fx1 = Math.floor((g.x + 1900) / fc);
    const fz0 = Math.floor((g.z - 500) / fc), fz1 = Math.floor((g.z + 2600) / fc);
    const fnode = (ix, iz) => {
      const wx = ix * fc + (hash2(ix, iz + 31) - 0.5) * fc * 0.55;
      const wz = iz * fc + (hash2(iz, ix + 53) - 0.5) * fc * 0.55;
      return Math.abs(wx) < 4400 ? project(wx, 1.6, wz) : null;
    };
    const fineSegs = [];
    for (let iz = fz0; iz < fz1; iz++) {
      for (let ix = fx0; ix < fx1; ix++) {
        const p = fnode(ix, iz);
        if (!p || p.dz > 2800 || p.x < -40 || p.x > VIEW.w + 40) continue;
        const q = fnode(ix + 1, iz), r = fnode(ix, iz + 1);
        if (q) fineSegs.push(p, q);
        if (r) fineSegs.push(p, r);
      }
    }
    ctx.strokeStyle = 'rgba(108,80,48,.32)'; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < fineSegs.length; i += 2) {
      ctx.moveTo(fineSegs[i].x, fineSegs[i].y); ctx.lineTo(fineSegs[i + 1].x, fineSegs[i + 1].y);
    }
    ctx.stroke();
  }

  // Mineral pools: flat projected ellipses on the pan.
  for (let i = 0; i < 38; i++) {
    const wx = (hash2(i, 41) - 0.5) * 7600;
    const wz = Math.floor(g.z / 3000) * 3000 + hash2(i, 43) * 9000 - 800;
    if (terrainH(wx, wz) > 20) continue;
    const rx = 130 + hash2(i, 47) * 320, rz = rx * (0.4 + hash2(i, 49) * 0.3);
    const pts = [];
    for (let k = 0; k < 14; k++) {
      const t = (k / 14) * Math.PI * 2;
      pts.push(project(wx + Math.cos(t) * rx, 2, wz + Math.sin(t) * rz));
    }
    if (pts.some((p) => !p) || pts[0].dz > 9000) continue;
    poly(ctx, pts, i % 3 ? 'rgba(178,134,80,.44)' : 'rgba(88,142,132,.46)');
  }

  // Service road snaking up the basin, narrowing to the horizon.
  const roadPt = (z, off) => project(Math.sin(z * 0.00016) * 1500 + off, 2.5, z);
  for (const [off, wdt, col] of [[0, 52, 'rgba(148,114,74,.95)'], [-70, 8, 'rgba(100,76,46,.65)'], [70, 8, 'rgba(100,76,46,.65)']]) {
    let prev = null;
    for (let z = Math.floor((g.z - 700) / 420) * 420; z < g.z + 11500; z += 420) {
      const p = roadPt(z, off);
      if (p && prev && p.dz < 12000) line(ctx, prev, p, col, Math.max(1, p.s * wdt));
      prev = p;
    }
  }

  // Scrub + rocks, world-anchored in tiles, shrinking with distance.
  const scrubStrokes = [], scrubShadows = [];
  const tile = 240;
  const tx0 = Math.floor((g.x - 4800) / tile), tx1 = Math.floor((g.x + 4800) / tile);
  const tz0 = Math.floor((g.z - 700) / tile), tz1 = Math.floor((g.z + 7200) / tile);
  for (let tz = tz0; tz < tz1; tz++) {
    for (let tx = tx0; tx < tx1; tx++) {
      const h1 = hash2(tx, tz * 3 + 11);
      if (h1 > 0.62) continue;
      const wx = tx * tile + hash2(tx, tz + 5) * tile;
      const wz = tz * tile + hash2(tx + 9, tz) * tile;
      const th = terrainH(wx, wz);
      const p = project(wx, th, wz);
      if (!p || p.dz > 7600 || p.x < -40 || p.x > VIEW.w + 40) continue;
      if (th > 26 || Math.abs(wx) > 3450) {           // scrub on shelves/flanks
        const s = Math.min(22, Math.max(1.5, p.s * 26));
        scrubShadows.push([p.x + s * 0.9, p.y + 1, s * 1.2, s * 0.26]);
        for (let k = -2; k <= 2; k++)
          scrubStrokes.push([p.x, p.y, p.x + k * s * 0.5, p.y - s * 0.72, p.x + k * s * 0.88, p.y - s]);
      } else if (h1 < 0.4 && p.dz < 3400) {           // dry tuft on the pan
        const s2 = Math.min(11, Math.max(1.2, p.s * 11));
        scrubShadows.push([p.x + s2 * 0.8, p.y + 1, s2, s2 * 0.22]);
        for (let k = -1; k <= 1; k++)
          scrubStrokes.push([p.x, p.y, p.x + k * s2 * 0.4, p.y - s2 * 0.6, p.x + k * s2 * 0.75, p.y - s2 * 0.85]);
      } else if (h1 < 0.27) {                          // salt rock + shadow
        const s = Math.min(24, Math.max(1.3, p.s * (10 + h1 * 60)));
        ctx.fillStyle = 'rgba(88,68,44,.36)';
        ctx.beginPath(); ctx.ellipse(p.x + s * 1.1, p.y + s * 0.16, s * 1.55, s * 0.34, 0, 0, 7); ctx.fill();
        poly(ctx, [
          { x: p.x - s, y: p.y }, { x: p.x - s * 0.32, y: p.y - s * 0.92 },
          { x: p.x + s * 0.55, y: p.y - s * 0.6 }, { x: p.x + s, y: p.y },
        ], '#8a6a4e');
        poly(ctx, [
          { x: p.x - s * 0.32, y: p.y - s * 0.92 }, { x: p.x + s * 0.55, y: p.y - s * 0.6 },
          { x: p.x + s * 0.08, y: p.y - s * 0.18 },
        ], 'rgba(255,228,190,.55)');
      }
    }
  }
  ctx.fillStyle = 'rgba(80,62,38,.32)';
  ctx.beginPath();
  for (const [x, y, rx, ry] of scrubShadows) { ctx.moveTo(x + rx, y); ctx.ellipse(x, y, rx, ry, 0, 0, 7); }
  ctx.fill();
  ctx.strokeStyle = 'rgba(58,70,34,.85)'; ctx.lineWidth = 1.9; ctx.lineCap = 'round';
  ctx.beginPath();
  for (const [x0, y0, cx, cy, x1, y1] of scrubStrokes) { ctx.moveTo(x0, y0); ctx.quadraticCurveTo(cx, cy, x1, y1); }
  ctx.stroke();
}

// ---------- shared 3D box (hangars, gate pylons) ----------
function boxFaces(ctx, cam, cx, cz, hw, hd, y0, y1, cols, rot = 0) {
  const ca = Math.cos(rot), sa = Math.sin(rot);
  const corner = (dx, dz, y) => cam.project(cx + dx * ca + dz * sa, y, cz - dx * sa + dz * ca);
  const b = [corner(-hw, -hd, y0), corner(hw, -hd, y0), corner(hw, hd, y0), corner(-hw, hd, y0)];
  const t = [corner(-hw, -hd, y1), corner(hw, -hd, y1), corner(hw, hd, y1), corner(-hw, hd, y1)];
  if ([...b, ...t].some((p) => !p)) return;
  const faces = [
    { pts: [b[3], b[2], t[2], t[3]], col: cols[0], d: (b[3].dz + b[2].dz) / 2 },
    { pts: [b[1], b[2], t[2], t[1]], col: cols[1], d: (b[1].dz + b[2].dz) / 2 },
    { pts: [b[0], b[1], t[1], t[0]], col: cols[1], d: (b[0].dz + b[1].dz) / 2 },
    { pts: [b[0], b[3], t[3], t[0]], col: cols[0], d: (b[0].dz + b[3].dz) / 2 },
    { pts: [t[0], t[1], t[2], t[3]], col: cols[2], d: Math.min(t[0].dz, t[2].dz) - 1 },
  ];
  faces.sort((a, b2) => b2.d - a.d);
  for (const f of faces) poly(ctx, f.pts, f.col, 'rgba(40,26,16,.25)');
}

// ---------- strips ----------
export function drawStrip(ctx, g, cam, strip, active, tick, gradePresent) {
  const { project } = cam;
  const f = stripFrame(strip), hw = 95;
  const corner = (along, across, alt = 0) => project(
    strip.x + f.dx * along + f.px * across, alt,
    strip.z + f.dz * along + f.pz * across);
  const pts = [corner(-strip.len / 2, -hw), corner(-strip.len / 2, hw),
    corner(strip.len / 2, hw), corner(strip.len / 2, -hw)];
  if (pts.some((p) => !p) || pts[0].dz > 13500) return;
  const apron = [corner(-strip.len / 2 - 170, -hw - 160), corner(-strip.len / 2 - 170, hw + 160),
    corner(strip.len / 2 + 170, hw + 160), corner(strip.len / 2 + 170, -hw - 160)];
  if (apron.every(Boolean)) poly(ctx, apron, 'rgba(192,158,110,.92)');
  poly(ctx, pts, active ? '#2b323b' : '#454d56');
  const inner = [corner(-strip.len / 2, -hw * 0.55), corner(-strip.len / 2, hw * 0.55),
    corner(strip.len / 2, hw * 0.55), corner(strip.len / 2, -hw * 0.55)];
  if (inner.every(Boolean)) poly(ctx, inner, 'rgba(255,255,255,.08)');
  for (const side of [-1, 1]) {
    const a = corner(-strip.len / 2, side * hw), b = corner(strip.len / 2, side * hw);
    if (a && b) line(ctx, a, b, '#f7f3e6', Math.max(1.2, a.s * 6.5));
  }
  for (let i = -3; i <= 3; i++) {
    const a = corner(-strip.len / 2 + 40, i * 24), b = corner(-strip.len / 2 + 195, i * 24);
    if (a && b) line(ctx, a, b, 'rgba(247,243,230,.95)', Math.max(1.2, a.s * 12));
  }
  const boxPts = [corner(-strip.len / 2 + 265, -52), corner(-strip.len / 2 + 265, 52),
    corner(-strip.len / 2 + 565, 52), corner(-strip.len / 2 + 565, -52)];
  if (boxPts.every(Boolean)) {
    ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = Math.max(1.8, boxPts[0].s * 9);
    ctx.beginPath(); boxPts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath(); ctx.stroke();
  }
  for (let i = 0; i < 9; i++) {
    const a = corner(-strip.len / 2 + 645 + i * (strip.len - 770) / 9, 0);
    const b = corner(-strip.len / 2 + 705 + i * (strip.len - 770) / 9, 0);
    if (a && b) line(ctx, a, b, '#ffd94d', Math.max(1.2, a.s * 9));
  }
  // Tire marks in the touchdown zone + edge lights + PAPI beside threshold.
  for (const off of [-30, 30]) {
    const a = corner(-strip.len / 2 + 300, off), b = corner(-strip.len / 2 + 800, off);
    if (a && b) line(ctx, a, b, 'rgba(18,20,24,.4)', Math.max(1.4, a.s * 17));
  }
  for (let i = 0; i <= 10; i++) {
    for (const side of [-1, 1]) {
      const p = corner(-strip.len / 2 + (i / 10) * strip.len, side * (hw + 22), 7);
      if (!p || p.dz > 8000) continue;
      const r = Math.min(7, Math.max(1.6, p.s * 4.5));
      ctx.fillStyle = 'rgba(255,224,140,.25)';
      ctx.beginPath(); ctx.arc(p.x, p.y, r * 2.1, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.fill();
    }
  }
  for (let i = 0; i < 4; i++) {
    const p = corner(-strip.len / 2 + 130 + i * 42, -(hw + 78), 16);
    if (!p || p.dz > 8000) continue;
    const r = Math.min(9, Math.max(2.2, p.s * 9));
    ctx.fillStyle = '#222a33';
    ctx.beginPath(); ctx.roundRect(p.x - r, p.y - r * 0.8, r * 2, r * 1.6, 2); ctx.fill();
    ctx.fillStyle = i < 2 ? '#ff5a3c' : '#fff6e0';
    ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.55, 0, 7); ctx.fill();
  }
  // Cones, windsock, hangar cluster at the threshold.
  for (let i = 0; i < 8; i++) {
    const p = corner(-strip.len / 2 + i * strip.len / 7, hw + 48);
    if (!p || p.dz > 6500) continue;
    const s = Math.max(2.4, p.s * 31);
    ctx.fillStyle = 'rgba(88,68,44,.35)';
    ctx.beginPath(); ctx.ellipse(p.x + s * 0.7, p.y, s * 0.8, s * 0.18, 0, 0, 7); ctx.fill();
    poly(ctx, [{ x: p.x - s * 0.5, y: p.y }, { x: p.x, y: p.y - s }, { x: p.x + s * 0.5, y: p.y }], '#e4572e');
    ctx.fillStyle = '#fff'; ctx.fillRect(p.x - s * 0.26, p.y - s * 0.55, s * 0.52, s * 0.18);
  }
  const sockBase = corner(-strip.len / 2 + 130, -hw - 200, 0);
  const sockTop = corner(-strip.len / 2 + 130, -hw - 200, 135);
  if (sockBase && sockTop && sockBase.dz < 8000) {
    line(ctx, sockBase, sockTop, '#3c4652', Math.max(1.4, sockBase.s * 6));
    const sway = Math.sin(tick * 2.1 + strip.x) * 0.16;
    const len = Math.min(72, Math.max(12, sockTop.s * 200));
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 ? '#f4f1e6' : '#e4572e';
      const x0 = sockTop.x + i * len / 4, y0 = sockTop.y + sway * i * 7 + i * 2.4;
      const hh = Math.min(11, Math.max(2.5, sockTop.s * 22)) * (1 - i * 0.18);
      poly(ctx, [
        { x: x0, y: y0 - hh }, { x: x0 + len / 4, y: y0 - hh * 0.82 },
        { x: x0 + len / 4, y: y0 + hh * 0.82 }, { x: x0, y: y0 + hh },
      ], ctx.fillStyle);
    }
  }
  if (pts[0].dz < 9500) {
    const hx = strip.x + f.px * -(hw + 620), hz = strip.z + f.pz * -(hw + 620) - strip.len * 0.1;
    boxFaces(ctx, cam, hx, hz, 150, 108, 0, 64, ['#8c4a30', '#6b3520', '#c9c3b3'], strip.hdg * Math.PI / 180);
    boxFaces(ctx, cam, hx + 250, hz + 50, 70, 44, 0, 36, ['#d8d2c2', '#a89f88', '#e4572e']);
    boxFaces(ctx, cam, hx + 95, hz + 225, 52, 34, 0, 30, ['#31556e', '#223e52', '#d8d2c2']);
  }
  // Label beside the threshold, never under a HUD panel.
  const label = corner(-strip.len / 2 + 120, -(hw + 215), 8);
  if (label && label.dz < 7200) {
    worldLabel(ctx, strip.name.toUpperCase(), label.x, label.y + 6,
      Math.max(12, Math.min(19, label.s * 34)), active ? '#ffe45e' : '#ffffff', gradePresent);
  }
}

// ---------- thermals ----------
export function drawThermal(ctx, g, cam, t, tick, gradePresent) {
  const { project } = cam;
  const base = project(t.x, 0, t.z), top = project(t.x, 1020, t.z);
  if (!base || !top || base.dz > 13500) return;
  const w = Math.max(8, t.r * base.s * 0.92);
  const wTop = Math.max(6, t.r * top.s * 1.05);
  // Translucent dust column: two leaning planes + soft core.
  const col = ctx.createLinearGradient(base.x - w, 0, base.x + w, 0);
  col.addColorStop(0, 'rgba(232,170,102,0)');
  col.addColorStop(0.5, 'rgba(238,186,120,.29)');
  col.addColorStop(1, 'rgba(232,170,102,0)');
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(base.x - w, base.y); ctx.lineTo(top.x - wTop, top.y);
  ctx.lineTo(top.x + wTop, top.y); ctx.lineTo(base.x + w, base.y);
  ctx.closePath(); ctx.fill();
  // Spiral dust motes climbing, projected on the helix.
  const motes = base.dz < 4600 ? 44 : 14;
  for (let i = 0; i < motes; i++) {
    const ph = (tick * 0.14 + hash2(i, t.x)) % 1;
    const ang = ph * 10.5 + i * 2.4;
    const rr = t.r * (0.14 + 0.6 * ph) * (0.45 + hash2(i, 7) * 0.55);
    const p = project(t.x + Math.cos(ang) * rr, ph * 950, t.z + Math.sin(ang) * rr);
    if (!p) continue;
    const r = Math.max(1.3, p.s * (7 + ph * 20));
    ctx.fillStyle = `rgba(255,${196 - Math.round(ph * 56)},118,${0.5 * (1 - ph * 0.5)})`;
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.fill();
  }
  // Rising rings.
  ctx.strokeStyle = 'rgba(214,120,64,.32)';
  for (let i = 0; i < 5; i++) {
    const alt = ((tick * 95 + i * 300) % 920);
    const p = project(t.x, alt, t.z);
    if (!p) continue;
    ctx.lineWidth = Math.max(1.4, p.s * 5);
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, Math.max(5, t.r * p.s * 0.55), Math.max(2.5, t.r * p.s * 0.13), 0, 0.15, Math.PI - 0.15);
    ctx.stroke();
  }
  // Two helix ribbons winding up the column — the thermal reads at a glance.
  if (base.dz < 7000) {
    for (const phase of [0, Math.PI]) {
      ctx.strokeStyle = 'rgba(232,140,70,.24)'; ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(1.2, base.s * 6);
      ctx.beginPath();
      let started = false;
      for (let i = 0; i <= 42; i++) {
        const ph = i / 42;
        const ang = phase + ph * 10.5 + tick * 0.9;
        const rr = t.r * (0.2 + 0.52 * ph);
        const p = project(t.x + Math.cos(ang) * rr, ph * 960, t.z + Math.sin(ang) * rr);
        if (!p) { started = false; continue; }
        if (started) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y);
        started = true;
      }
      ctx.stroke();
    }
  }
  // Dust foot + cumulus cap + circling birds.
  ctx.fillStyle = 'rgba(206,168,116,.55)';
  ctx.beginPath(); ctx.ellipse(base.x, base.y, w * 0.85, Math.max(3, w * 0.12), 0, 0, 7); ctx.fill();
  if (base.dz < 9800) cumulus(ctx, top.x, top.y - 14, Math.min(148, wTop * 1.35), 0.9);
  ctx.strokeStyle = '#1e2c3a'; ctx.lineWidth = 2.1; ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const a = tick * 0.85 + i * 1.35;
    const bp = project(t.x + Math.cos(a) * t.r * 0.55, 830 + i * 70, t.z + Math.sin(a) * t.r * 0.55);
    if (!bp) continue;
    const bs = Math.max(4, bp.s * 26), flap = Math.sin(tick * 7 + i * 2) * bs * 0.4;
    ctx.beginPath(); ctx.moveTo(bp.x - bs, bp.y + flap);
    ctx.quadraticCurveTo(bp.x - bs * 0.3, bp.y - bs * 0.45, bp.x, bp.y);
    ctx.quadraticCurveTo(bp.x + bs * 0.3, bp.y - bs * 0.45, bp.x + bs, bp.y + flap); ctx.stroke();
  }
  if (base.dz < 8200 && !gradePresent) {
    worldLabel(ctx, `${t.name} +${t.lift.toFixed(1)}`,
      top.x + (top.x > 760 ? 1 : -1) * Math.min(150, wTop + 72), top.y + 52, 15, '#ffffff', gradePresent);
  }
}

// ---------- gates ----------
// A gate is a floating aperture, not a ground pole: two short, fat,
// banded pylons spanning only the window the glider threads, an inner
// light strip on each, a fine light curtain between them and a thin
// mooring tether to a ground pad. No top beam, nothing reaching the sky.
export function drawGate(ctx, g, cam, gate, index, next, tick, gradePresent) {
  const { project } = cam;
  const mid = project(gate.x, gate.alt, gate.z);
  if (!mid || mid.dz > 9500) return;
  const topY = gate.alt + 102, botY = gate.alt - 102;
  // Light curtain first (behind pylons): translucent plane + fine filaments.
  const tl = project(gate.x - gate.wide + 12, gate.alt + 88, gate.z);
  const tr = project(gate.x + gate.wide - 12, gate.alt + 88, gate.z);
  const bl = project(gate.x - gate.wide + 12, gate.alt - 88, gate.z);
  const br = project(gate.x + gate.wide - 12, gate.alt - 88, gate.z);
  if (tl && tr && bl && br) {
    const curt = ctx.createLinearGradient(0, tl.y, 0, bl.y);
    curt.addColorStop(0, next ? 'rgba(255,207,63,.17)' : 'rgba(150,200,235,.11)');
    curt.addColorStop(1, next ? 'rgba(255,207,63,.015)' : 'rgba(150,200,235,.015)');
    poly(ctx, [tl, tr, br, bl], curt);
    for (let i = 1; i < 7; i++) {
      const fx = gate.x - gate.wide + (i / 7) * gate.wide * 2;
      const a = project(fx, gate.alt + 88, gate.z), b = project(fx, gate.alt - 88, gate.z);
      if (a && b) line(ctx, a, b, next ? 'rgba(255,232,150,.12)' : 'rgba(190,222,245,.1)', Math.max(1, a.s * 2));
    }
    if (next) { // one small chevron, gently bobbing — a hint, not a banner
      const cy = gate.alt + 16 + Math.sin(tick * 3) * 5;
      const cw = Math.min(42, gate.wide * 0.15);
      const a = project(gate.x - cw, cy + 20, gate.z);
      const b = project(gate.x, cy - 18, gate.z);
      const c = project(gate.x + cw, cy + 20, gate.z);
      if (a && b && c) {
        ctx.strokeStyle = 'rgba(255,230,130,.6)'; ctx.lineCap = 'round';
        ctx.lineWidth = Math.max(1.8, Math.min(4.5, a.s * 4));
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.stroke();
      }
    }
  }
  // Pylon pair: four fat bands over the aperture only, rounded cap light
  // on top, tapered finial below, mooring tether to a ground pad.
  for (const dir of [-1, 1]) {
    const px = gate.x + dir * gate.wide;
    const foot = project(px, 0, gate.z);
    const finial = project(px, botY - 30, gate.z);
    if (foot && finial && foot.dz < 8000) {
      ctx.strokeStyle = 'rgba(70,56,38,.3)'; ctx.lineWidth = 1.3;
      ctx.setLineDash([5, 6]);
      ctx.beginPath(); ctx.moveTo(finial.x, finial.y); ctx.lineTo(foot.x, foot.y); ctx.stroke();
      ctx.setLineDash([]);
      const pr = Math.max(2.5, foot.s * 21);
      ctx.fillStyle = 'rgba(88,68,44,.4)';
      ctx.beginPath(); ctx.ellipse(foot.x + pr * 0.5, foot.y + 2, pr * 1.15, pr * 0.3, 0, 0, 7); ctx.fill();
      ctx.fillStyle = next ? '#b0281e' : '#31556e';
      ctx.beginPath(); ctx.ellipse(foot.x, foot.y, pr, pr * 0.34, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#f4f1e6';
      ctx.beginPath(); ctx.ellipse(foot.x, foot.y - 1, pr * 0.55, pr * 0.19, 0, 0, 7); ctx.fill();
    }
    const segs = 4;
    for (let i = 0; i < segs; i++) {
      const y0 = botY + ((topY - botY) / segs) * i, y1 = botY + ((topY - botY) / segs) * (i + 1);
      const hw = 31 - i * 2.6; // fat at the base, gently tapered
      const cols = i % 2
        ? ['#efe9da', '#cfc7b2', '#f7f3e8']
        : next ? ['#cf362b', '#9c261c', '#e4572e'] : ['#31556e', '#223e52', '#3d6a8a'];
      boxFaces(ctx, cam, px, gate.z, hw, hw * 0.82, y0, y1, cols);
    }
    // Tapered finial under the pylon.
    boxFaces(ctx, cam, px, gate.z, 11, 9, botY - 30, botY, next ? ['#cf362b', '#9c261c', '#e4572e'] : ['#31556e', '#223e52', '#3d6a8a']);
    // Inner light strip facing the aperture.
    const ls0 = project(px - dir * 34, botY + 12, gate.z);
    const ls1 = project(px - dir * 28, topY - 12, gate.z);
    if (ls0 && ls1) line(ctx, ls0, ls1, next ? 'rgba(255,217,77,.95)' : 'rgba(220,238,248,.85)', Math.max(1.6, ls0.s * 5));
    const cap = project(px, topY + 10, gate.z);
    if (cap) {
      const r = Math.min(11, Math.max(3.5, cap.s * 13));
      const glow = ctx.createRadialGradient(cap.x, cap.y, 1, cap.x, cap.y, r * 2.4);
      glow.addColorStop(0, next ? 'rgba(255,217,77,.8)' : 'rgba(220,235,245,.65)');
      glow.addColorStop(1, 'rgba(255,217,77,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cap.x, cap.y, r * 2.4, 0, 7); ctx.fill();
      ctx.fillStyle = next ? '#ffd94d' : '#d8dee4';
      ctx.beginPath(); ctx.arc(cap.x, cap.y, r, 0, 7); ctx.fill();
      ctx.fillStyle = '#d63a2f';
      ctx.beginPath(); ctx.arc(cap.x, cap.y, r * 0.44, 0, 7); ctx.fill();
    }
  }
  if (next && tl && tr) {
    const mx = (tl.x + tr.x) / 2, my = Math.min(tl.y, tr.y) - 34;
    const spot = labelSpot(mx, my, gradePresent);
    if (spot) {
      ctx.font = '900 18px system-ui'; ctx.textAlign = 'center';
      const txt = `GATE ${index + 1}`;
      const tw = ctx.measureText(txt).width + 24;
      ctx.fillStyle = 'rgba(13,30,46,.88)';
      ctx.beginPath(); ctx.roundRect(spot.x - tw / 2, spot.y - 21, tw, 29, 8); ctx.fill();
      ctx.strokeStyle = '#ffcf3f'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#ffe45e'; ctx.fillText(txt, spot.x, spot.y);
    }
  }
}

// ---------- glider mesh ----------
// Local frame: a = forward (nose +), b = right span, c = up. Faces are
// built in local space, banked/pitched, placed in the world and shaded
// per-face against the sun, then painter-sorted through the chase camera.
function gliderFaces(g) {
  const faces = [];
  const add = (pts, col, opts = {}) => faces.push({ pts, col, ...opts });
  const WHITE = [246, 244, 238], RED = [205, 52, 40], NAVY = [24, 56, 80];

  // Fuselage: tapered tube of rings, tail upswept.
  const stations = [
    [3.7, 0.04, 0.02], [3.1, 0.31, 0.06], [2.3, 0.49, 0.10], [1.3, 0.57, 0.13],
    [0.2, 0.52, 0.11], [-1.1, 0.38, 0.16], [-2.3, 0.22, 0.28], [-3.35, 0.08, 0.42],
  ];
  const SEG = 12;
  const ring = ([a, r, c]) => Array.from({ length: SEG }, (_, i) => {
    const t = (i / SEG) * Math.PI * 2;
    return [a, Math.cos(t) * r * 1.24, c + Math.sin(t) * r * 1.14];
  });
  const rings = stations.map(ring);
  for (let s = 0; s < rings.length - 1; s++) {
    for (let i = 0; i < SEG; i++) {
      const j = (i + 1) % SEG;
      // Red cheatline band on both flanks, aft of the canopy.
      const flank = Math.abs(Math.cos((i + 0.5) / SEG * Math.PI * 2)) > 0.76;
      const col = flank && s >= 2 && s <= 5 ? RED : WHITE;
      add([rings[s][i], rings[s][j], rings[s + 1][j], rings[s + 1][i]], col);
    }
  }
  // Canopy: glass dome over the forward fuselage.
  const canSt = [[2.9, 0.12, 0.34], [2.35, 0.41, 0.61], [1.7, 0.48, 0.70], [1.05, 0.43, 0.63], [0.5, 0.25, 0.43]];
  const CSEG = 8;
  const canRing = ([a, w, top]) => Array.from({ length: CSEG + 1 }, (_, i) => {
    const t = (i / CSEG) * Math.PI; // over the top, right to left
    return [a, Math.cos(t) * w, 0.14 + Math.sin(t) * (top - 0.14)];
  });
  const canRings = canSt.map(canRing);
  for (let s = 0; s < canRings.length - 1; s++) {
    for (let i = 0; i < CSEG; i++) {
      const sunSide = i >= 1 && i <= 3; // sky reflection facet
      add([canRings[s][i], canRings[s][i + 1], canRings[s + 1][i + 1], canRings[s + 1][i]],
        sunSide ? [50, 108, 156] : [10, 32, 54], { glass: true });
    }
  }

  // Pilot: helmeted head under the glass, visible in hero framing.
  {
    const hc = [1.62, 0, 0.5], hr = 0.19;
    const hp = [[hr,0,0],[-hr,0,0],[0,hr,0],[0,-hr,0],[0,0,hr],[0,0,-hr]]
      .map(([a,b,c]) => [hc[0]+a, hc[1]+b, hc[2]+c]);
    const hFaces = [[0,2,4],[2,1,4],[1,3,4],[3,0,4],[2,0,5],[1,2,5],[3,1,5],[0,3,5]];
    for (const f of hFaces) add(f.map((i) => hp[i]), f.includes(4) ? [240,240,236] : [30,44,58]);
  }

  // Wings: tapered, swept, dihedral, real thickness. Per-span sections.
  const span = [0.2, 2.4, 4.8, 7.2, 9.4];
  const chord = [1.8, 1.5, 1.16, 0.85, 0.57];
  const lead = [0.9, 0.76, 0.54, 0.27, -0.02];
  const dihed = [0.30, 0.42, 0.62, 0.88, 1.14];
  const thick = [0.18, 0.145, 0.105, 0.078, 0.052];
  for (const dir of [-1, 1]) {
    const sec = span.map((b, i) => ({
      leT: [lead[i], dir * b, dihed[i] + thick[i] / 2],
      teT: [lead[i] - chord[i], dir * b, dihed[i] + thick[i] / 2 - 0.03],
      leB: [lead[i], dir * b, dihed[i] - thick[i] / 2],
      teB: [lead[i] - chord[i], dir * b, dihed[i] - thick[i] / 2 - 0.03],
    }));
    for (let i = 0; i < sec.length - 1; i++) {
      const A = sec[i], B = sec[i + 1];
      const tip = i === sec.length - 2;
      add([A.leT, B.leT, B.teT, A.teT], tip ? RED : WHITE);                 // top
      add([A.teB, B.teB, B.leB, A.leB], tip ? RED : [196, 207, 216]);        // underside, sky-grey
      add([A.leB, B.leB, B.leT, A.leT], [238, 236, 230]);                    // leading edge
      add([A.teT, B.teT, B.teB, A.teB], [210, 212, 210]);                    // trailing edge
      { // navy spar stripe + red leading-edge band on top
        const at = (S, fr) => [lerp(S.leT[0], S.teT[0], fr), S.leT[1], lerp(S.leT[2], S.teT[2], fr) + 0.012];
        add([at(A, 0.3), at(B, 0.3), at(B, 0.56), at(A, 0.56)], NAVY, { decal: true });
        if (i >= 1) add([at(A, 0.04), at(B, 0.04), at(B, 0.17), at(A, 0.17)], RED, { decal: true });
      }
    }
    const tipS = sec[sec.length - 1];
    add([tipS.leT, tipS.teT, tipS.teB, tipS.leB], RED);                      // tip cap
    // Winglet: swept fin rising from the tip.
    const wb = dir * 9.4;
    add([[0.0, wb, 1.12], [-0.42, wb + dir * 0.14, 1.86], [-0.58, wb + dir * 0.16, 1.84], [-0.4, wb, 1.1]],
      RED, { flat: true });
    // Airbrake plate when deployed.
    if (g.brake > 0.1) {
      const bh = 0.18 + g.brake * 0.5;
      add([[0.28, dir * 2.7, 0.52], [0.28, dir * 4.1, 0.66],
        [0.28, dir * 4.1, 0.66 + bh], [0.28, dir * 2.7, 0.52 + bh]],
        [52, 64, 76], { flat: true });
    }
  }

  // T-tail: swept fin (extruded) + stabiliser with red tips.
  const finShape = [[-2.15, 0.34], [-3.05, 1.04], [-3.5, 1.06], [-3.38, 0.4]];
  for (const dir of [-1, 1]) {
    add(finShape.map(([a, c]) => [a, dir * 0.045, c]), dir > 0 ? WHITE : [232, 232, 228], { flat: true });
  }
  add([[-3.05, -0.045, 1.04], [-3.05, 0.045, 1.04], [-3.5, 0.045, 1.06], [-3.5, -0.045, 1.06]], RED);
  const stabSpan = [0.05, 1.05, 1.75];
  for (const dir of [-1, 1]) {
    for (let i = 0; i < stabSpan.length - 1; i++) {
      const b0 = dir * stabSpan[i], b1 = dir * stabSpan[i + 1];
      const col = i === 1 ? RED : WHITE;
      add([[-2.92, b0, 1.08], [-2.92, b1, 1.08], [-3.48, b1, 1.06], [-3.48, b0, 1.06]], col);
      add([[-3.48, b0, 1.02], [-3.48, b1, 1.02], [-2.92, b1, 1.04], [-2.92, b0, 1.04]], [222, 224, 222]);
    }
  }
  return faces;
}

export function drawGlider(ctx, g, cam) {
  const { project, F, R } = cam;
  // Cast shadow: planform on the ground, offset by the sun, fading with alt.
  const shA = clamp01(0.6 - g.alt / 2400);
  if (shA > 0.03) {
    const ox = g.alt * 0.26, oz = g.alt * 0.11;
    const plan = [[7.4, 0], [1.7, 12.6], [-0.9, 12.6], [-1.2, 0.7], [-6.9, 2.4], [-7.2, 0], [-6.9, -2.4], [-1.2, -0.7], [-0.9, -12.6], [1.7, -12.6]];
    for (const [grow, alpha] of [[1.25, shA * 0.35], [1, shA]]) {
      const pts = plan.map(([a, b]) => project(
        g.x + ox + F[0] * a * grow + R[0] * b * grow, 2.2,
        g.z + oz + F[2] * a * grow + R[2] * b * grow));
      if (pts.every(Boolean)) poly(ctx, pts, `rgba(66,50,34,${alpha})`);
    }
  }
  // Bank + pitch the mesh, place it in the world, shade and sort faces.
  const bankR = (g.bank * Math.PI) / 180;
  const pitchR = ((g.pitch || 0) * 7 - (g.vario < -1 ? 3 : 0)) * Math.PI / 180;
  const cb = Math.cos(bankR), sb = Math.sin(bankR);
  const cp = Math.cos(pitchR), sp = Math.sin(pitchR);
  // Hero scale vs inflated world units: length/chord/fuselage grow
  // more than span so the sailplane reads solid, not a stick.
  const toWorld = ([a0, b0, c0]) => {
    const a = a0 * 2.05, b = b0 * 1.34, c = c0 * 1.8;
    const a1 = a * cp - c * sp, c1 = a * sp + c * cp;      // pitch about span axis
    const b2 = b * cb - c1 * sb, c2 = b * sb + c1 * cb;    // bank about forward axis
    return [g.x + F[0] * a1 + R[0] * b2, g.alt + c2, g.z + F[2] * a1 + R[2] * b2];
  };
  const drawn = [];
  for (const face of gliderFaces(g)) {
    const world = face.pts.map(toWorld);
    const pts = world.map(([x, y, z]) => project(x, y, z));
    if (pts.some((p) => !p)) continue;
    // Face normal vs sun for flat shading.
    const u = world[1].map((v, i) => v - world[0][i]);
    const v = world[2].map((w, i) => w - world[0][i]);
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const nl = Math.hypot(...n) || 1; n = n.map((w) => w / nl);
    const lit = Math.abs(n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2]);
    let shade = face.glass ? 0.66 + lit * 0.42 : 0.52 + lit * 0.58;
    let col = face.col.map((w) => Math.min(255, Math.round(w * shade)));
    if (n[1] < -0.35 && !face.glass) col = mixc(col, [148, 166, 182], 0.4); // sky bounce under
    drawn.push({ pts, col, depth: pts.reduce((s, p) => s + p.dz, 0) / pts.length - (face.decal ? 0.9 : 0) });
  }
  drawn.sort((a, b) => b.depth - a.depth);
  for (const f of drawn) poly(ctx, f.pts, css(f.col), 'rgba(34,48,62,.5)', 1.1);
  // Wingtip vapour in hard turns / strong lift.
  if (Math.abs(g.bank) > 16 || g.vario > 2.2) {
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    for (const dir of [-1, 1]) {
      const tip = toWorld([-0.2, dir * 9.4, 1.15]);
      const p0 = project(tip[0], tip[1], tip[2]);
      const p1 = project(tip[0] - F[0] * 16, tip[1] - 1.5, tip[2] - F[2] * 16);
      const p2 = project(tip[0] - F[0] * 34, tip[1] - 4, tip[2] - F[2] * 34);
      if (p0 && p1 && p2) {
        ctx.beginPath(); ctx.moveTo(p0.x, p0.y);
        ctx.quadraticCurveTo(p1.x, p1.y, p2.x, p2.y); ctx.stroke();
      }
    }
  }
}

// ---------- scene ----------
export function drawScene(ctx, g, tick, opts = {}) {
  LABELS.length = 0;
  const cam = makeCamera(g, opts.cockpit, opts.cam);
  drawSky(ctx, g, cam, tick);
  drawTerrain(ctx, g, cam);
  // World objects painter-sorted far to near.
  const objs = [];
  for (const s of STRIPS) objs.push({
    d: Math.hypot(s.x - g.x, s.z - g.z),
    fn: () => drawStrip(ctx, g, cam, s, opts.activeStrip === s, tick, opts.gradePresent),
  });
  for (const t of THERMALS) objs.push({
    d: Math.hypot(t.x - g.x, t.z - g.z),
    fn: () => drawThermal(ctx, g, cam, t, tick, opts.gradePresent),
  });
  GATES.forEach((gate, i) => {
    if (i >= g.gatesHit && i < g.gatesHit + 4) objs.push({
      d: Math.hypot(gate.x - g.x, gate.z - g.z),
      fn: () => drawGate(ctx, g, cam, gate, i, i === g.gatesHit, tick, opts.gradePresent),
    });
  });
  objs.sort((a, b) => b.d - a.d);
  for (const o of objs) o.fn();
  drawGlider(ctx, g, cam);
  flushLabels(ctx);
  // Split-tone grade + gentle vignette.
  const grade = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  grade.addColorStop(0, 'rgba(110,170,220,.05)');
  grade.addColorStop(0.55, 'rgba(255,220,170,.02)');
  grade.addColorStop(1, 'rgba(255,190,120,.08)');
  ctx.fillStyle = grade; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const vg = ctx.createRadialGradient(640, 350, 460, 640, 360, 900);
  vg.addColorStop(0, 'rgba(26,18,8,0)'); vg.addColorStop(1, 'rgba(26,18,8,.26)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
}
