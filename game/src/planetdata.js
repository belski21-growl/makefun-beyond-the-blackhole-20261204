// planetdata.js - Rich planet + landing zone data for the Galaxy Map (M3).
// Single source of truth for planet briefings, zones and the Hollowveil
// unlock rule. Flight markers in flight.js keep using their own light
// PLANETS list; this module owns the map-facing detail.

export const UNLOCK_RULE_TEXT = 'Land on Nexus Prime and Donutopia to reveal Hollowveil coordinates.';

// Visited planets, persisted so an unlock survives a page reload.
const VISITED_KEY = 'bbh-visited-planets';
let visited = new Set();
try {
  const saved = JSON.parse(localStorage.getItem(VISITED_KEY) || '[]');
  if (Array.isArray(saved)) visited = new Set(saved.filter((v) => typeof v === 'string'));
} catch (e) { /* storage unavailable, session-only */ }

export function markLanded(planetId) {
  visited.add(planetId);
  try { localStorage.setItem(VISITED_KEY, JSON.stringify([...visited])); } catch (e) { /* ignore */ }
}
export function hasLanded(planetId) { return visited.has(planetId); }
export function getVisited() { return [...visited]; }

// Hollowveil unlocks once the player has landed on both starter planets.
export function isHollowUnlocked() {
  return visited.has('nexus') && visited.has('donut');
}
export function getUnlockProgress() {
  return {
    nexus: visited.has('nexus'),
    donut: visited.has('donut'),
    unlocked: isHollowUnlocked(),
  };
}

export const PLANET_DATA = {
  nexus: {
    id: 'nexus',
    name: 'Nexus Prime',
    category: 'Civilization Hub',
    color: '#2fae5f',
    colorHex: 0x2fae5f,
    desc: 'Civilization hub and trading center of the Blackhole Universe. Spaceport, markets and ship upgrades.',
    env: 'Temperate urban, breathable air',
    hazard: 'Low: busy traffic lanes',
    discovery: 12,
    resources: ['Trade goods', 'Ship parts', 'Holo-tech'],
    equipment: 'None required',
    zones: [
      {
        id: 'central', name: 'Central Spaceport', landmark: 'Grand Departure Ring',
        env: 'Urban spaceport, paved pads', hazard: 'Low: busy traffic lanes',
        difficulty: 'Easy', discovery: 'Arrival plaza, trade row',
        desc: 'The beating heart of Nexus Prime. Landing pads ring the Grand Departure Ring, traders shout prices and ships come and go all day.',
        spawn: { x: 0, z: 8, yaw: 0 },
      },
      {
        id: 'holo', name: 'Holo Gardens', landmark: 'Floating Holo Tree',
        env: 'Bioluminescent gardens', hazard: 'Low: drifting pollen spores',
        difficulty: 'Easy', discovery: 'Holo Tree, light pools',
        desc: 'A quiet garden district where a giant holographic tree floats above glowing pools. Locals come here to think, and to hide small things.',
        spawn: { x: 8, z: -6, yaw: 0.32 },
      },
    ],
  },
  donut: {
    id: 'donut',
    name: 'Donutopia',
    category: 'Food World',
    color: '#ff9ecb',
    colorHex: 0xff9ecb,
    desc: 'A whimsical food world of frosting hills, chocolate rivers and sprinkle valleys.',
    env: 'Sweet air, frosting hills',
    hazard: 'Moderate: sticky terrain',
    discovery: 0,
    resources: ['Sugar crystals', 'Cocoa ore', 'Sprinkle shards'],
    equipment: 'Grip boots recommended',
    zones: [
      {
        id: 'harbor', name: 'Chocolate Harbor', landmark: 'Cocoa River docks',
        env: 'Chocolate riverfront', hazard: 'Moderate: slippery cocoa banks',
        difficulty: 'Moderate', discovery: 'River docks, cocoa falls',
        desc: 'Wooden docks along a slow river of liquid chocolate. Boats made of wafer drift past; the banks are delicious and treacherous.',
        spawn: { x: -6, z: 4, yaw: -0.17 },
      },
      {
        id: 'sprinkle', name: 'Sprinkle Valley', landmark: 'Rainbow Sprinkle Fields',
        env: 'Candy hills', hazard: 'Low: sugar gusts',
        difficulty: 'Easy', discovery: 'Sprinkle fields, candy rocks',
        desc: 'Rolling hills covered in rainbow sprinkles that crunch underfoot. On a clear day you can see the whole valley glitter.',
        spawn: { x: 6, z: -8, yaw: 0.27 },
      },
    ],
  },
  hollow: {
    id: 'hollow',
    name: 'Hollowveil',
    category: 'Ghost World',
    color: '#8a6fd6',
    colorHex: 0x8a6fd6,
    desc: 'A mysterious abandoned ghost world. Ruined towers, fog and glowing plants hide old signals.',
    env: 'Cold fog, ruined ground',
    hazard: 'High: unstable structures, toxic fog',
    discovery: 0,
    resources: ['Ancient components', 'Glow spores', 'Signal fragments'],
    equipment: 'Suit lamp and scanner advised',
    zones: [
      {
        id: 'spire', name: 'Ruined Spire', landmark: 'Broken Signal Tower',
        env: 'Foggy ruins', hazard: 'High: unstable structures',
        difficulty: 'Hard', discovery: 'Signal Tower, old beacon',
        desc: 'A broken tower that still blinks a signal nobody can explain. The ground is cracked, the fog is thick, and something hums below.',
        spawn: { x: -5, z: 6, yaw: -0.14 },
      },
      {
        id: 'glowfen', name: 'Glowfen Hollow', landmark: 'Glowing Fen Pools',
        env: 'Glowing wetlands', hazard: 'Moderate: toxic fog pockets',
        difficulty: 'Moderate', discovery: 'Fen pools, glow flora',
        desc: 'Shallow pools that glow violet in the dark, ringed by plants that light up when touched. Beautiful, and best not breathed in.',
        spawn: { x: 7, z: -4, yaw: 0.26 },
      },
    ],
  },
  toon: {
    id: 'toon',
    name: 'Toonworld',
    category: 'Cartoon World',
    color: '#ffb020',
    colorHex: 0xffb020,
    desc: 'A playful cartoon world of mushroom villages, round trees, rainbow bridges and a river that is always blue.',
    env: 'Sunny cartoon meadows, clean air',
    hazard: 'Low: oversized flowers',
    discovery: 0,
    resources: ['Toon petals', 'Mushroom caps', 'Rainbow shards'],
    equipment: 'None required',
    zones: [
      {
        id: 'village', name: 'Mushroom Village', landmark: 'Giant Mushroom House',
        env: 'Cartoon village, mushroom cottages', hazard: 'Low: oversized flowers',
        difficulty: 'Easy', discovery: 'Mushroom House, windmill, rainbow bridge',
        desc: 'A village of mushroom cottages under a giant orange mushroom house. A windmill turns slowly and a rainbow bridge crosses the blue river.',
        spawn: { x: 0, z: 8, yaw: 0 },
      },
      {
        id: 'riverside', name: 'Rainbow Riverside', landmark: 'Rainbow Bridge',
        env: 'River bend meadows', hazard: 'Low: slippery river banks',
        difficulty: 'Easy', discovery: 'River bend, windmill, mushroom house',
        desc: 'A wide bend of the blue river with a rainbow bridge, a windmill on the far bank and mushroom cottages on the near one.',
        spawn: { x: 10, z: 2, yaw: 0.75 },
      },
    ],
  },
  letter: {
    id: 'letter',
    name: 'Letterverse',
    category: 'Alphabet World',
    color: '#d9a441',
    colorHex: 0xd9a441,
    desc: 'A surreal world built from giant letters. A stone A the size of a building watches over fields of carved glyphs.',
    env: 'Warm stone plains, floating letters',
    hazard: 'Low: falling letter cubes are rare',
    discovery: 0,
    resources: ['Glyph shards', 'Gold leaf', 'Alphabet artifacts'],
    equipment: 'None required',
    zones: [
      {
        id: 'alpha', name: 'Alpha Plaza', landmark: 'Giant Stone A',
        env: 'Stone plaza, letter slabs', hazard: 'Low: uneven stone',
        difficulty: 'Easy', discovery: 'Giant A, letter slabs, floating cubes',
        desc: 'A plaza built around a giant stone letter A, fifteen meters tall. Letter slabs spell the approach and cubes float overhead.',
        spawn: { x: 0, z: 8, yaw: 0 },
      },
      {
        id: 'glyph', name: 'Glyph Fields', landmark: 'Ring of Eight Slabs',
        env: 'Open glyph fields', hazard: 'Low: uneven stone',
        difficulty: 'Easy', discovery: 'Slab ring, stone arches, floating cubes',
        desc: 'An open field of standing letter slabs, with a ring of eight tall glyphs glowing gold in the middle and stone arches at both entrances.',
        spawn: { x: 6, z: -8, yaw: 0.27 },
      },
    ],
  },
  astra: {
    id: 'astra',
    name: 'Astra Anime',
    category: 'Future Expansion',
    color: '#ff8fb3',
    colorHex: 0xff8fb3,
    desc: 'A future expansion: pagoda spires under falling sakura petals. The route is charted but the landing window is not open yet.',
    env: 'Unknown: pagoda spires, sakura groves',
    hazard: 'Unknown',
    discovery: 0,
    resources: ['Unknown'],
    equipment: 'Not yet available',
    zones: [
      {
        id: 'pagoda', name: 'Pagoda Spires', landmark: 'Five-Storey Pagoda',
        env: 'Sakura groves', hazard: 'Unknown',
        difficulty: 'Unknown', discovery: 'Not yet available',
        desc: 'Pagoda spires under falling sakura petals. This landing zone opens in a future update.',
        spawn: { x: 0, z: 8, yaw: 0 },
      },
      {
        id: 'sakura', name: 'Sakura Gardens', landmark: 'Great Sakura Tree',
        env: 'Sakura gardens', hazard: 'Unknown',
        difficulty: 'Unknown', discovery: 'Not yet available',
        desc: 'Gardens of pink sakura under a red torii gate. This landing zone opens in a future update.',
        spawn: { x: 6, z: -8, yaw: 0.27 },
      },
    ],
  },
};

export function getPlanetData(id) { return PLANET_DATA[id] || null; }
export function getZone(planetId, zoneId) {
  const p = PLANET_DATA[planetId];
  if (!p) return null;
  return p.zones.find((z) => z.id === zoneId) || null;
}
