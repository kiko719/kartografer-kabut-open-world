// The fogbound vale: terrain, landmarks, the charting task and movement rules.
// Everything here is deterministic, so a screenshot scene and a fresh player
// meet exactly the same world.

export const WORLD = { width: 3600, height: 2600 };

// Five charting targets, spread so the route crosses every biome: meadow,
// pine forest, the river, the amber dunes and the crystal highland.
export const LANDMARKS = [
  { id: 'lantern', name: 'Lantern Lighthouse', x: 620, y: 2050, kind: 'lighthouse', ink: '#ffd166',
    lore: 'Its lamp burns through fog that swallows every other light.' },
  { id: 'windmill', name: 'Windmill of the Nine Breezes', x: 1180, y: 980, kind: 'windmill', ink: '#f4a261',
    lore: 'Nine sails, one for each wind that crosses the vale.' },
  { id: 'harbor', name: 'Harbor of Paper Boats', x: 1900, y: 1760, kind: 'harbor', ink: '#7bd3ea',
    lore: 'Folded boats leave at dawn and return with the tide of ink.' },
  { id: 'observatory', name: 'Observatory of Low Stars', x: 2680, y: 760, kind: 'observatory', ink: '#cdb4f6',
    lore: 'The stars here hang so low the astronomers polish them by hand.' },
  { id: 'crystal', name: 'The Singing Crystal', x: 3180, y: 1980, kind: 'crystal', ink: '#95f2c8',
    lore: 'Touch it and the whole vale hums the note of your journey.' },
];

// The old cartographers' road: a dotted route the player may follow or ignore.
export const ROUTE = [
  [420, 2240], [620, 2050], [880, 1560], [1180, 980], [1520, 1280],
  [1900, 1760], [2260, 1240], [2680, 760], [2960, 1380], [3180, 1980],
];

// Ink wells refill the lantern and reward detours off the route.
export const INK_WELLS = [
  [900, 1980], [1450, 720], [1750, 2150], [2350, 1650], [2850, 1100], [700, 650], [3300, 900],
].map(([x, y], i) => ({ id: i, x, y, taken: false }));

export const SKIFF_DOCK = { x: 1840, y: 1845 };

/** Smooth deterministic height field; high in the north-east highland. */
export function terrainHeight(x, y) {
  const ridge = Math.max(0, (x - 2100) / 1500) * Math.max(0, (1500 - y) / 1500);
  return 0.5
    + 0.22 * Math.sin(x / 420 + 1.7) * Math.cos(y / 380)
    + 0.14 * Math.sin((x + y) / 260)
    + 0.45 * ridge;
}

/** The ink river: a polyline through the harbor, so the skiff route is real. */
export const RIVER = [
  [-100, 1180], [650, 1400], [1300, 1630], [1900, 1780],
  [2500, 1600], [3150, 1780], [3700, 1660],
];

export function riverDistance(x, y) {
  let best = Infinity;
  for (let i = 0; i < RIVER.length - 1; i += 1) {
    const [ax, ay] = RIVER[i]; const [bx, by] = RIVER[i + 1];
    const dx = bx - ax; const dy = by - ay;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    best = Math.min(best, Math.hypot(x - (ax + dx * t), y - (ay + dy * t)));
  }
  return best;
}

export function biomeAt(x, y) {
  if (riverDistance(x, y) < 105) return 'river';
  if (terrainHeight(x, y) > 0.86) return 'highland';
  if (x > 2720 && y > 1580) return 'dunes';
  if (x < 1550 && y < 1280) return 'forest';
  if (y > 2340 || x < 300) return 'shore';
  return 'meadow';
}

/** Seeded scatter (trees, rocks, flowers) so the vale is stable between visits. */
export function scatter(count, seed) {
  let s = seed >>> 0;
  const next = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const items = [];
  for (let i = 0; i < count; i += 1) {
    const x = 80 + next() * (WORLD.width - 160);
    const y = 80 + next() * (WORLD.height - 160);
    items.push({ x, y, r: 0.6 + next() * 0.9, sway: next() * Math.PI * 2, biome: biomeAt(x, y) });
  }
  return items;
}

export function createWorld() {
  return {
    time: 0,
    player: { x: 420, y: 2240, vx: 0, vy: 0, facing: -0.6, walking: 0, inSkiff: false },
    skiff: { x: SKIFF_DOCK.x, y: SKIFF_DOCK.y, angle: 0.4 },
    charted: new Set(),
    explored: new Set(),       // "gx,gy" fog cells the lantern has cleared
    ink: 60,                   // lantern ink; charting and sailing spend it
    waypoint: null,
    message: 'Chart the five landmarks. Follow the dotted route — or trust your lantern.',
    messageAt: 0,
    won: false,
    wells: INK_WELLS.map((w) => ({ ...w })),
  };
}

const CELL = 120;
export function fogKey(x, y) { return `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`; }
export function fogGridSize() {
  return { cols: Math.ceil(WORLD.width / CELL), rows: Math.ceil(WORLD.height / CELL), cell: CELL };
}

function clearFogAround(world, radius) {
  const p = world.player;
  for (let gx = Math.floor((p.x - radius) / CELL); gx <= Math.floor((p.x + radius) / CELL); gx += 1) {
    for (let gy = Math.floor((p.y - radius) / CELL); gy <= Math.floor((p.y + radius) / CELL); gy += 1) {
      const cx = gx * CELL + CELL / 2; const cy = gy * CELL + CELL / 2;
      if (Math.hypot(cx - p.x, cy - p.y) < radius) world.explored.add(`${gx},${gy}`);
    }
  }
}

export function exploredPercent(world) {
  const { cols, rows } = fogGridSize();
  return Math.min(100, Math.round((world.explored.size / (cols * rows)) * 100));
}

export function nearestLandmark(world) {
  let best = null;
  for (const lm of LANDMARKS) {
    if (world.charted.has(lm.id)) continue;
    const d = Math.hypot(lm.x - world.player.x, lm.y - world.player.y);
    if (!best || d < best.distance) best = { ...lm, distance: d };
  }
  return best;
}

/**
 * Advance the world. `input` is {x, y} in -1..1 plus sprint; movement has
 * weight (acceleration + friction), the skiff is faster but only on water
 * and shore, and deep river slows a swimmer to a wade.
 */
export function stepWorld(world, dt, input) {
  world.time += dt;
  const p = world.player;
  const biome = biomeAt(p.x, p.y);
  let top = p.inSkiff ? 430 : 235;
  if (input.sprint && !p.inSkiff) top = 340;
  if (!p.inSkiff && biome === 'river') top = 105;          // wading
  if (!p.inSkiff && biome === 'highland') top *= 0.78;     // climbing
  const accel = p.inSkiff ? 260 : 900;
  p.vx += input.x * accel * dt;
  p.vy += input.y * accel * dt;
  const friction = Math.pow(p.inSkiff ? 0.35 : 0.0001, dt);
  if (!input.x) p.vx *= friction;
  if (!input.y) p.vy *= friction;
  const speed = Math.hypot(p.vx, p.vy);
  if (speed > top) { p.vx *= top / speed; p.vy *= top / speed; }
  p.x = Math.min(WORLD.width - 40, Math.max(40, p.x + p.vx * dt));
  p.y = Math.min(WORLD.height - 40, Math.max(40, p.y + p.vy * dt));
  if (speed > 12) {
    p.facing = Math.atan2(p.vy, p.vx);
    p.walking += dt * speed / 26;
  }
  if (p.inSkiff) {
    world.skiff.x = p.x; world.skiff.y = p.y; world.skiff.angle = p.facing;
    world.ink = Math.max(0, world.ink - dt * 0.55);
  }
  clearFogAround(world, p.inSkiff ? 430 : 350);

  for (const well of world.wells) {
    if (!well.taken && Math.hypot(well.x - p.x, well.y - p.y) < 70) {
      well.taken = true;
      world.ink = Math.min(100, world.ink + 34);
      say(world, 'Ink well! Your lantern drinks deep (+34 ink).');
    }
  }
  return biome;
}

export function say(world, text) {
  world.message = text;
  world.messageAt = world.time;
}

/** E near a landmark: spend ink, stamp it on the map, clear a wide fog ring. */
export function chartNearest(world) {
  const p = world.player;
  for (const lm of LANDMARKS) {
    if (world.charted.has(lm.id)) continue;
    if (Math.hypot(lm.x - p.x, lm.y - p.y) < 190) {
      if (world.ink < 12) { say(world, 'Not enough ink to chart — find an ink well (blue droplet).'); return null; }
      world.ink -= 12;
      world.charted.add(lm.id);
      const saved = { x: p.x, y: p.y };
      p.x = lm.x; p.y = lm.y; clearFogAround(world, 620); p.x = saved.x; p.y = saved.y;
      if (world.charted.size === LANDMARKS.length) {
        world.won = true;
        say(world, 'The vale is charted. Every road home is drawn in your hand.');
      } else {
        say(world, `Charted: ${lm.name} (${world.charted.size}/5). ${lm.lore}`);
      }
      return lm;
    }
  }
  say(world, 'No landmark within reach — follow the compass needle to the next one.');
  return null;
}

/** F boards/leaves the fog skiff when it is close; sailing needs water or shore. */
export function toggleSkiff(world) {
  const p = world.player;
  if (p.inSkiff) {
    p.inSkiff = false;
    say(world, 'You step ashore. The skiff waits, patient as paper.');
    return true;
  }
  if (Math.hypot(world.skiff.x - p.x, world.skiff.y - p.y) < 150) {
    p.inSkiff = true;
    p.x = world.skiff.x; p.y = world.skiff.y;
    say(world, 'Aboard the fog skiff — fast on the river, thirsty for ink.');
    return true;
  }
  say(world, 'The fog skiff is moored at the Harbor of Paper Boats (follow the route).');
  return false;
}
