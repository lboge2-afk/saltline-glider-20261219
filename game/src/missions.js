// Sortie objectives: gates threaded, thermal chain, landing targets.
import { GATES, SORTIES, STRIPS } from './config.js';

export function activeStrip(g) {
  const s = SORTIES[g.sortie];
  return s.strip !== undefined ? STRIPS[s.strip] : STRIPS[5];
}

export function checkGates(g, prevZ) {
  const gate = GATES[g.gatesHit];
  if (!gate) return false;
  const crossed = prevZ < gate.z && g.z >= gate.z;
  const through = Math.abs(g.x - gate.x) < gate.wide && Math.abs(g.alt - gate.alt) < 190;
  if (crossed && through) { g.gatesHit += 1; return true; }
  return false;
}

export function sortieDone(g) {
  const s = SORTIES[g.sortie];
  if (s.kind === 'climb') return g.alt >= s.target;
  if (s.kind === 'gates') return g.gatesHit >= s.count;
  if (s.kind === 'chain') return g.thermalsUsed.size >= s.count;
  if (s.kind === 'land') return Boolean(g.landed);
  if (s.kind === 'circuit') return Boolean(g.landed) && g.gatesHit >= Math.min(s.count, 6);
  return false;
}

export function progressLine(g) {
  const s = SORTIES[g.sortie];
  if (s.kind === 'climb') return `${Math.round(g.alt)} / ${s.target} m`;
  if (s.kind === 'gates' || s.kind === 'circuit') return `${g.gatesHit} gates`;
  if (s.kind === 'chain') return `${g.thermalsUsed.size} thermals`;
  return activeStrip(g).name;
}
