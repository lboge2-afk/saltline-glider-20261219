// Deterministic salt-basin terrain: white pan, crack polygons, red mesas.
export function hash2(x, z) {
  let h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return h - Math.floor(h);
}

export function mesaHeight(x, z) {
  const edge = Math.max(0, (Math.abs(x) - 5200) / 2600);
  const ridge = Math.max(0, Math.sin(z * 0.00042 + Math.sign(x) * 1.3)) * 260;
  return Math.min(1, edge) * (340 + ridge) + (Math.abs(x) > 7800 ? 180 : 0);
}

export function groundColor(x, z) {
  const crack = hash2(Math.floor(x / 420), Math.floor(z / 420));
  if (Math.abs(x) > 5200) return crack > 0.5 ? '#b4653f' : '#a35636';
  if (crack > 0.86) return '#e8ddc8';
  if (crack > 0.62) return '#f4efe2';
  return '#fbf8ef';
}

export function thermalAt(x, z, thermals) {
  let lift = 0, inside = null;
  for (const t of thermals) {
    const d = Math.hypot(x - t.x, z - t.z);
    if (d < t.r) {
      const core = Math.cos((d / t.r) * Math.PI * 0.5);
      lift += t.lift * core * core;
      inside = t;
    }
  }
  return { lift, inside };
}

export function stripFrame(strip) {
  const a = (strip.hdg * Math.PI) / 180;
  return { dx: Math.sin(a), dz: Math.cos(a), px: Math.cos(a), pz: -Math.sin(a) };
}
