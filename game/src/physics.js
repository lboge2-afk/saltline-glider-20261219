// Glider flight model: energy polar, thermal lift, wing stress, ballast.
import { THERMALS } from './config.js';
import { mesaHeight, thermalAt } from './world.js';

export function newGlider(sortie = 0) {
  return {
    x: 0, z: 900, alt: 640, hdg: 0, speed: 46, bank: 0, pitch: 0,
    vario: 0, stress: 12, ballast: 80, brake: 0, sortie,
    gatesHit: 0, thermalsUsed: new Set(), landed: null, crashed: false,
    time: 0, distance: 0,
  };
}

// Sink polar in m/s at a given indicated speed (kt), ballast and brake.
export function sinkRate(speedKt, ballast, brake, bankDeg) {
  const v = speedKt;
  let sink = 0.55 + Math.pow(Math.max(0, v - 42) / 38, 2) * 2.6;
  sink += Math.max(0, 40 - v) * 0.045;
  sink *= 1 + ballast / 900;
  sink *= 1 + Math.abs(bankDeg) / 160;
  sink += brake * 2.4;
  return sink;
}

export function stepGlider(g, input, dt, windKt) {
  if (g.landed || g.crashed) return g;
  g.time += dt;
  const bankTarget = input.bank * 52;
  g.bank += (bankTarget - g.bank) * Math.min(1, dt * 3.2);
  g.pitch += (input.pitch - g.pitch) * Math.min(1, dt * 2.6);
  g.brake += ((input.brake ? 1 : 0) - g.brake) * Math.min(1, dt * 4);
  if (input.dump && g.ballast > 0) g.ballast = Math.max(0, g.ballast - dt * 55);

  // Speed trades against pitch; stall mushes below 34 kt.
  g.speed += (-g.pitch * 16 - g.brake * 7 + (g.ballast / 80) * 1.6) * dt;
  g.speed = Math.max(30, Math.min(118, g.speed));
  const turnRate = (Math.tan((g.bank * Math.PI) / 180) * 1091) / Math.max(34, g.speed);
  g.hdg = (g.hdg + turnRate * dt + 360) % 360;

  const th = thermalAt(g.x, g.z, THERMALS);
  if (th.inside && th.lift > 0.6) g.thermalsUsed.add(th.inside.name);
  const sink = sinkRate(g.speed, g.ballast, g.brake, g.bank);
  g.vario = th.lift - sink + g.pitch * 1.1;
  g.alt += g.vario * dt;

  const rad = (g.hdg * Math.PI) / 180;
  const groundKt = g.speed + windKt * Math.cos(rad);
  const mps = groundKt * 0.514;
  g.x += Math.sin(rad) * mps * dt;
  g.z += Math.cos(rad) * mps * dt;
  g.distance += mps * dt;

  // Wing stress: fast + banked + turbulent thermal edges load the spar.
  const load = Math.max(0, (g.speed - 72) / 46) * (0.5 + Math.abs(g.bank) / 52);
  g.stress = Math.max(4, Math.min(100, g.stress + (load * 9 - 1.7) * dt));

  const ground = mesaHeight(g.x, g.z);
  if (g.alt <= ground + 2) {
    g.alt = ground + 2;
    if (g.speed > 62 || Math.abs(g.bank) > 24 || g.vario < -3.4) g.crashed = true;
    else g.landed = { speed: g.speed, vario: g.vario, bank: g.bank };
  }
  return g;
}

export function landingGrade(g, strip) {
  if (g.crashed) return { grade: '—', note: 'airframe bent, sortie void' };
  if (!g.landed) return null;
  const along = Math.abs(g.z - strip.z), across = Math.abs(g.x - strip.x);
  const box = along < strip.len / 2 && across < 130;
  const soft = g.landed.vario > -1.1, slow = g.landed.speed < 52;
  if (box && soft && slow) return { grade: 'S', note: 'in the box, feather touchdown' };
  if (box && soft) return { grade: 'A', note: 'in the box, firm arrival' };
  if (box) return { grade: 'B', note: 'on the pan, long float' };
  return { grade: 'C', note: 'safe on salt, off the strip' };
}
