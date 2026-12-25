// Kartografer Kabut — entry point: keyboard/mouse input, the game loop and
// the staged screenshot scenes (?shot=cover|map|skiff|summit). Each scene
// drives the real world rules to a named moment, so screenshots are honest
// renders of the game a player gets.
import { chartChime, splash, winFanfare } from './audio.js';
import { cameraFor, drawGame } from './render.js';
import {
  LANDMARKS, chartNearest, createWorld, say, stepWorld, toggleSkiff,
} from './world.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const ctx = canvas.getContext('2d');
let world = createWorld();
const keys = new Set();

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
}
window.addEventListener('resize', resize);
resize();

function announce() {
  status.textContent = `${world.message} Charted ${world.charted.size} of 5 landmarks.`;
}

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  keys.add(key);
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
  if (key === 'e') {
    const before = world.charted.size;
    const lm = chartNearest(world);
    if (lm && world.charted.size > before) {
      if (world.won) winFanfare(); else chartChime(world.charted.size);
    }
    announce();
  }
  if (key === 'f' && toggleSkiff(world)) { splash(); announce(); }
  if (key === 'm') world.showMap = !world.showMap;
  if (key === 'r' && world.won) { world = createWorld(); announce(); }
});
window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));

canvas.addEventListener('click', (event) => {
  const cam = cameraFor(world, canvas.width, canvas.height);
  const rect = canvas.getBoundingClientRect();
  const sx = (event.clientX - rect.left) * (canvas.width / rect.width);
  const sy = (event.clientY - rect.top) * (canvas.height / rect.height);
  world.waypoint = { x: cam.x + sx / cam.scale, y: cam.y + sy / cam.scale };
  say(world, 'Waypoint pinned. The compass still points to your next landmark.');
  announce();
});

function readInput() {
  const x = (keys.has('d') || keys.has('arrowright') ? 1 : 0)
    - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
  const y = (keys.has('s') || keys.has('arrowdown') ? 1 : 0)
    - (keys.has('w') || keys.has('arrowup') ? 1 : 0);
  const len = Math.hypot(x, y) || 1;
  return { x: x / len, y: y / len, sprint: keys.has('shift') };
}

/** Walk the real rules toward a target for `seconds` (screenshot staging). */
function walkToward(target, seconds, sprint = true) {
  const dt = 1 / 30;
  for (let t = 0; t < seconds; t += dt) {
    const dx = target.x - world.player.x; const dy = target.y - world.player.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d < 60) break;
    stepWorld(world, dt, { x: dx / d, y: dy / d, sprint });
  }
}

function chartAt(id) {
  const lm = LANDMARKS.find((l) => l.id === id);
  world.player.x = lm.x - 120; world.player.y = lm.y + 90;
  world.ink = 100;
  chartNearest(world);
}

/**
 * Stage a screenshot scene by playing: cover = arriving at the lighthouse
 * with the route behind you; map = mid-journey with the big parchment open;
 * skiff = sailing the river past the harbor; summit = the crystal, 4/5 done.
 */
function stageShot(name) {
  world = createWorld();
  if (name === 'map') {
    chartAt('lantern'); chartAt('windmill');
    world.player.x = 1560; world.player.y = 1420; world.player.facing = -0.4;
    walkToward({ x: 1900, y: 1760 }, 3);
    world.showMap = true;
    say(world, 'Two landmarks stamped. The fog retreats where your boots have been.');
  } else if (name === 'skiff') {
    chartAt('lantern'); chartAt('windmill');
    world.player.x = world.skiff.x; world.player.y = world.skiff.y;
    toggleSkiff(world);
    walkToward({ x: 2320, y: 1660 }, 4);
    say(world, 'Sailing the fog skiff down the ink river toward the observatory.');
  } else if (name === 'summit') {
    chartAt('lantern'); chartAt('windmill'); chartAt('harbor'); chartAt('observatory');
    // Approach from the east so the crystal stands clear of the map panel.
    world.player.x = 3420; world.player.y = 2260;
    walkToward({ x: 3310, y: 2150 }, 4);
    world.player.facing = Math.PI + 0.5;
    world.ink = 74;
    say(world, 'The Singing Crystal — press E to chart the final landmark (4/5).');
  } else { // cover: approach the lighthouse from the north-west meadow
    world.player.x = 330; world.player.y = 1800;
    walkToward({ x: 450, y: 1910 }, 6);
    world.player.facing = 0.65;
    world.waypoint = { x: 1180, y: 980 };
    say(world, 'Chart the five landmarks. Follow the dotted route — or trust your lantern.');
  }
  world.time = 12.5; // a lively windmill, beacon and fog phase for every shot
  announce();
}

const shot = new URLSearchParams(window.location.search).get('shot');
if (shot) stageShot(shot);

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shot) stepWorld(world, dt, readInput());
  else world.time += dt; // staged scenes still breathe: sails, fog, beacons
  drawGame(ctx, world, canvas.width, canvas.height);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
announce();
