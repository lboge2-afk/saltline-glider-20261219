// Saltline Glider — course data: 12 sorties over one salt basin.
export const BASIN = { width: 24000, depth: 30000, noonSun: 0.82 };

export const THERMALS = [
  { x: -2600, z: 4200, r: 620, lift: 3.4, name: 'Kiln' },
  { x: 1800, z: 6800, r: 540, lift: 2.8, name: 'Mirror' },
  { x: -900, z: 9800, r: 700, lift: 4.1, name: 'Anvil' },
  { x: 3400, z: 12400, r: 580, lift: 3.1, name: 'Sieve' },
  { x: -3800, z: 15200, r: 660, lift: 3.7, name: 'Chimney' },
  { x: 600, z: 18100, r: 520, lift: 2.6, name: 'Veil' },
  { x: 2900, z: 20900, r: 720, lift: 4.4, name: 'Furnace' },
  { x: -2200, z: 23800, r: 600, lift: 3.3, name: 'Needle' },
  { x: 900, z: 26600, r: 680, lift: 3.9, name: 'Crown' },
];

export const STRIPS = [
  { x: 0, z: 2600, hdg: 0, len: 1400, name: 'Pan 1 · Home Pan' },
  { x: -3100, z: 11200, hdg: 18, len: 1100, name: 'Pan 2 · West Crack' },
  { x: 3600, z: 16800, hdg: -14, len: 1000, name: 'Pan 3 · Red Shelf' },
  { x: -1400, z: 22100, hdg: 8, len: 900, name: 'Pan 4 · Short Pan' },
  { x: 2400, z: 27400, hdg: -6, len: 1200, name: 'Pan 5 · Far Pan' },
  { x: 0, z: 29600, hdg: 0, len: 1600, name: 'Pan 6 · Crown Pan' },
];

export const GATES = Array.from({ length: 24 }, (_, i) => ({
  x: Math.round(Math.sin(i * 1.7) * 2600),
  z: 3600 + i * 1080,
  alt: 420 + (i % 5) * 130,
  wide: 340 - (i % 3) * 40,
}));

export const SORTIES = [
  { name: 'First Lift', task: 'Climb in Kiln thermal to 900 m', kind: 'climb', target: 900, wind: 2 },
  { name: 'Pan to Pan', task: 'Land on Pan 2 · West Crack', kind: 'land', strip: 1, wind: 3 },
  { name: 'Canyon Thread', task: 'Thread 6 canyon gates in order', kind: 'gates', count: 6, wind: 4 },
  { name: 'High Crown', task: 'Top Crown thermal above 1,600 m', kind: 'climb', target: 1600, wind: 5 },
  { name: 'Ballast Run', task: 'Dump ballast, then land Pan 3', kind: 'land', strip: 2, wind: 6 },
  { name: 'Crosswind Pan', task: 'Land Pan 4 in a 9 kt crosswind', kind: 'land', strip: 3, wind: 9 },
  { name: 'Thermal Chain', task: 'Use 4 different thermals, no landing', kind: 'chain', count: 4, wind: 5 },
  { name: 'Gate Ladder', task: 'Thread 12 gates, stress under 80%', kind: 'gates', count: 12, wind: 7 },
  { name: 'Far Pan Ferry', task: 'Reach Pan 5 · Far Pan', kind: 'land', strip: 4, wind: 8 },
  { name: 'Dead-Stick Drill', task: 'Airbrake final, touch in the box', kind: 'land', strip: 0, wind: 4 },
  { name: 'Crown Circuit', task: 'Crown thermal, 6 gates, Crown Pan', kind: 'circuit', count: 6, wind: 9 },
  { name: 'Saltline Final', task: 'Full basin: 9 thermals, land Crown Pan', kind: 'circuit', count: 9, wind: 11 },
];

export const REFITS = [
  { name: 'Winglets', note: 'sink −8% in turns' },
  { name: 'Water ballast', note: '+18 kt cruise, faster sink' },
  { name: 'Audio vario', note: 'lift tone + needle damping' },
  { name: 'Gap seals', note: 'stress builds 25% slower' },
];
