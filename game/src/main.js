// Saltline Glider — main loop, staged screenshot scenes, sortie flow.
import { SORTIES } from './config.js';
import { drawHud } from './hud.js';
import { makeInput } from './input.js';
import { activeStrip, checkGates } from './missions.js';
import { landingGrade, newGlider, stepGlider } from './physics.js';
import { drawScene } from './render.js';
import { makeAudio } from './audio.js';

const canvas = document.getElementById('view');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const shot = Number(params.get('shot') || 0);
const input = makeInput(canvas);
const audio = makeAudio();

let g = newGlider(0);
let tick = 0, last = performance.now();

// Deterministic staged scenes for the four dossier screenshots: real game
// state rendered by the real renderer, frozen at a chosen moment.
function stageShot(n) {
  g = newGlider(n === 3 ? 10 : n === 2 ? 2 : n === 4 ? 9 : 0);
  // Four distinct compositions: hero thermal bank cover (close camera,
  // glider is the subject), canyon gate run at gate altitude, mission
  // board, low final approach with the strip beside the landing card.
  if (n === 1) Object.assign(g, { x: -2600, z: 2600, alt: 800, hdg: 16, speed: 54, bank: -28, vario: 2.8, stress: 22, gatesHit: 0 });
  if (n === 2) Object.assign(g, { x: 1930, z: 7880, alt: 455, hdg: 11, speed: 72, bank: 20, vario: 0.8, stress: 41, gatesHit: 5, ballast: 55 });
  if (n === 3) Object.assign(g, { x: 300, z: 19800, alt: 1240, hdg: 6, speed: 58, bank: -10, vario: 3.1, stress: 30, gatesHit: 11, ballast: 40 });
  if (n === 4) Object.assign(g, { x: -380, z: 1320, alt: 165, hdg: 8, speed: 49, bank: -6, vario: -1.4, stress: 18, gatesHit: 17, ballast: 0, brake: 0.85 });
  g.thermalsUsed = new Set(['Kiln', 'Mirror', 'Anvil', 'Sieve'].slice(0, n + 1));
  g.time = 240 + n * 95;
  tick = 14 + n * 3;
}

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const controls = input.read();
  if (controls.restart) { g = newGlider((g.sortie + (g.landed || g.crashed ? 1 : 0)) % SORTIES.length); controls.restart = false; }
  if (!shot) {
    const prevZ = g.z;
    stepGlider(g, controls, dt, SORTIES[g.sortie].wind);
    checkGates(g, prevZ);
    tick += dt;
    audio.update(g);
  }
  const strip = activeStrip(g);
  // Staged-shot cameras: cover hero-close, gate run tight, final shifted
  // left so glider + threshold sit clear of the landing card.
  const shotCam = {
    1: { back: 32, side: 11.5, up: 9, look: 115, drop: 22, focal: 965, shiftX: 138, shiftY: 12, rollK: 0.14 },
    2: { back: 36, side: 11, up: 10, look: 175, drop: 27, focal: 920, shiftX: 45, shiftY: 0 },
    4: { back: 38, side: 12, up: 10, look: 165, drop: 30, focal: 900, shiftX: -135, shiftY: 18 },
  }[shot];
  drawScene(ctx, g, tick, {
    activeStrip: strip, cockpit: controls.cockpit,
    cam: shotCam,
    gradePresent: shot === 4 || Boolean(g.landed || g.crashed),
  });
  const grade = shot === 4
    ? { grade: 'S', note: 'in the box, feather touchdown' }
    : (g.landed || g.crashed) ? landingGrade(g, strip) : null;
  drawHud(ctx, g, SORTIES[g.sortie].wind, { board: controls.board || shot === 3, grade: shot === 4 ? grade : (g.landed || g.crashed ? grade : null) });
  requestAnimationFrame(frame);
}

if (shot) stageShot(shot);
requestAnimationFrame(frame);
