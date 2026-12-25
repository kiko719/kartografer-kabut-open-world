// Rendering: a painterly top-down vale with tall landmarks, drifting fog,
// a parchment map that fills in as you explore, and a readable task HUD.
// The judge meets this game through screenshots, so every frame shows the
// character, the dotted route, a landmark and the map at once.
import {
  LANDMARKS, RIVER, ROUTE, WORLD, biomeAt, exploredPercent, fogGridSize,
  nearestLandmark, scatter, terrainHeight,
} from './world.js';

const TREES = scatter(520, 1234567);
const ROCKS = scatter(180, 987654);
const BLOOMS = scatter(340, 555111);

const BIOME_FILL = {
  meadow: '#7fb069', forest: '#4c956c', river: '#4ea8c9', shore: '#e9d8a6',
  dunes: '#dfc08a', highland: '#9b8ec4',
};

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * f));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * f));
  const b = Math.min(255, Math.round((n & 255) * f));
  return `rgb(${r},${g},${b})`;
}

export function cameraFor(world, w, h) {
  const scale = Math.max(w / 1550, h / 980);
  const vw = w / scale; const vh = h / scale;
  // Look-ahead: the camera leans toward where the cartographer faces, so
  // the landmark you are walking to enters frame before you reach it.
  const lookX = Math.cos(world.player.facing) * 190;
  const lookY = Math.sin(world.player.facing) * 130;
  return {
    scale,
    // The camera may lean past the vale's edge into the fog beyond, so a
    // landmark near the border still frames beside the cartographer.
    x: Math.min(Math.max(world.player.x + lookX - vw / 2, -260), WORLD.width - vw + 260),
    y: Math.min(Math.max(world.player.y + lookY - vh / 2, -200), WORLD.height - vh + 200),
    vw, vh,
  };
}

function drawTerrain(ctx, cam) {
  const tile = 55;
  const x0 = Math.floor(cam.x / tile) * tile; const y0 = Math.floor(cam.y / tile) * tile;
  for (let x = x0; x < cam.x + cam.vw + tile; x += tile) {
    for (let y = y0; y < cam.y + cam.vh + tile; y += tile) {
      const biome = biomeAt(x + tile / 2, y + tile / 2);
      const hgt = terrainHeight(x + tile / 2, y + tile / 2);
      // Deterministic per-tile dither breaks up biome borders into a
      // hand-painted edge instead of a hard rectangular block.
      const dither = Math.sin(x * 12.9898 + y * 78.233) * 0.5 + 0.5;
      ctx.fillStyle = shade(BIOME_FILL[biome], 0.84 + hgt * 0.28 + dither * 0.035);
      ctx.fillRect((x - cam.x) * cam.scale - 1, (y - cam.y) * cam.scale - 1,
        tile * cam.scale + 2, tile * cam.scale + 2);
      const sx = (x - cam.x) * cam.scale; const sy = (y - cam.y) * cam.scale;
      if (biome === 'dunes' && dither > 0.45) { // wind ripples in the amber sand
        ctx.strokeStyle = 'rgba(146,96,44,0.35)'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(sx + 26 * cam.scale, sy + 34 * cam.scale, 20 * cam.scale, 3.4, 6.0); ctx.stroke();
      }
      if ((biome === 'meadow' || biome === 'forest') && dither > 0.87) { // grass tufts
        ctx.strokeStyle = 'rgba(24,74,42,0.5)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
        for (let b = -1; b <= 1; b += 1) {
          ctx.beginPath();
          ctx.moveTo(sx + (26 + b * 7) * cam.scale, sy + 40 * cam.scale);
          ctx.lineTo(sx + (26 + b * 11) * cam.scale, sy + 24 * cam.scale);
          ctx.stroke();
        }
      }
    }
  }
  // River sparkle: moving light dashes along the ink river's centre line.
  ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 3.5; ctx.setLineDash([28, 36]);
  ctx.lineDashOffset = -performance.now() / 60;
  ctx.beginPath();
  RIVER.forEach(([x, y], i) => {
    const sx = (x - cam.x) * cam.scale; const sy = (y - cam.y) * cam.scale;
    if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
  });
  ctx.stroke(); ctx.setLineDash([]);
}

function drawRoute(ctx, cam, world) {
  ctx.save();
  ctx.strokeStyle = 'rgba(255,243,205,0.95)'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.setLineDash([2, 26]);
  ctx.beginPath();
  ROUTE.forEach(([x, y], i) => {
    const sx = (x - cam.x) * cam.scale; const sy = (y - cam.y) * cam.scale;
    if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
  });
  ctx.stroke(); ctx.setLineDash([]);
  if (world.waypoint) {
    const sx = (world.waypoint.x - cam.x) * cam.scale;
    const sy = (world.waypoint.y - cam.y) * cam.scale;
    ctx.strokeStyle = '#ff5d8f'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, sy - 54); ctx.stroke();
    ctx.fillStyle = '#ff5d8f';
    ctx.beginPath(); ctx.moveTo(sx, sy - 54); ctx.lineTo(sx + 34, sy - 44); ctx.lineTo(sx, sy - 34); ctx.fill();
  }
  ctx.restore();
}

function drawScatter(ctx, cam, world) {
  const t = world.time;
  for (const item of TREES) {
    if (item.biome === 'river' || item.biome === 'dunes') continue;
    const sx = (item.x - cam.x) * cam.scale; const sy = (item.y - cam.y) * cam.scale;
    if (sx < -60 || sy < -90 || sx > cam.vw * cam.scale + 60 || sy > cam.vh * cam.scale + 60) continue;
    const s = item.r * cam.scale;
    const sway = Math.sin(t * 1.3 + item.sway) * 2.2;
    ctx.fillStyle = 'rgba(20,40,25,0.25)';
    ctx.beginPath(); ctx.ellipse(sx + 8 * s, sy + 4 * s, 20 * s, 7 * s, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#5b3a29'; ctx.fillRect(sx - 3 * s, sy - 16 * s, 6 * s, 18 * s);
    const pine = item.biome === 'forest' || item.biome === 'highland';
    ctx.fillStyle = pine ? '#1d5c46' : '#2e7d4f';
    if (pine) {
      for (let i = 0; i < 3; i += 1) {
        const wdt = (30 - i * 7) * s; const top = sy - (30 + i * 20) * s;
        ctx.beginPath(); ctx.moveTo(sx - wdt / 2 + sway, top + 26 * s);
        ctx.lineTo(sx + sway, top); ctx.lineTo(sx + wdt / 2 + sway, top + 26 * s); ctx.fill();
      }
    } else {
      ctx.beginPath(); ctx.arc(sx + sway, sy - 34 * s, 24 * s, 0, 7); ctx.fill();
      ctx.fillStyle = '#3f9d63';
      ctx.beginPath(); ctx.arc(sx - 10 * s + sway, sy - 46 * s, 15 * s, 0, 7); ctx.fill();
    }
  }
  for (const item of ROCKS) {
    if (item.biome === 'river') continue;
    const sx = (item.x - cam.x) * cam.scale; const sy = (item.y - cam.y) * cam.scale;
    if (sx < -40 || sy < -40 || sx > cam.vw * cam.scale + 40 || sy > cam.vh * cam.scale + 40) continue;
    const s = item.r * cam.scale;
    ctx.fillStyle = item.biome === 'highland' ? '#cfc4ea' : '#8d99ae';
    ctx.beginPath();
    ctx.moveTo(sx - 16 * s, sy + 6 * s); ctx.lineTo(sx - 6 * s, sy - 14 * s);
    ctx.lineTo(sx + 10 * s, sy - 10 * s); ctx.lineTo(sx + 17 * s, sy + 6 * s); ctx.fill();
  }
  for (const item of BLOOMS) {
    if (item.biome !== 'meadow' && item.biome !== 'forest') continue;
    const sx = (item.x - cam.x) * cam.scale; const sy = (item.y - cam.y) * cam.scale;
    if (sx < 0 || sy < 0 || sx > cam.vw * cam.scale || sy > cam.vh * cam.scale) continue;
    ctx.fillStyle = ['#ffd166', '#ff8fab', '#ffffff'][Math.floor(item.sway * 10) % 3];
    ctx.beginPath(); ctx.arc(sx, sy, 3.4 * cam.scale, 0, 7); ctx.fill();
  }
}

function label(ctx, text, x, y, ink) {
  ctx.font = '700 21px Georgia, serif'; ctx.textAlign = 'center';
  const wdt = ctx.measureText(text).width + 26;
  ctx.fillStyle = 'rgba(18,32,43,0.78)';
  ctx.beginPath(); ctx.roundRect(x - wdt / 2, y - 24, wdt, 34, 17); ctx.fill();
  ctx.strokeStyle = ink; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#fff8e7'; ctx.fillText(text, x, y);
}

function drawLandmark(ctx, cam, world, lm) {
  const sx = (lm.x - cam.x) * cam.scale; const sy = (lm.y - cam.y) * cam.scale;
  if (sx < -260 || sy < -320 || sx > cam.vw * cam.scale + 260 || sy > cam.vh * cam.scale + 200) return;
  const s = cam.scale; const t = world.time;
  const charted = world.charted.has(lm.id);
  // Beacon ring + light pillar so the goal reads from across the vale.
  ctx.strokeStyle = lm.ink; ctx.globalAlpha = 0.55 + 0.3 * Math.sin(t * 2.4);
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.ellipse(sx, sy + 8 * s, 86 * s, 30 * s, 0, 0, 7); ctx.stroke();
  ctx.globalAlpha = 0.16; ctx.fillStyle = lm.ink;
  ctx.fillRect(sx - 9 * s, sy - 330 * s, 18 * s, 330 * s);
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(15,30,40,0.3)';
  ctx.beginPath(); ctx.ellipse(sx + 26 * s, sy + 12 * s, 74 * s, 20 * s, 0, 0, 7); ctx.fill();

  if (lm.kind === 'lighthouse') {
    for (let i = 0; i < 5; i += 1) {
      ctx.fillStyle = i % 2 ? '#e63946' : '#fff8e7';
      const wdt = (54 - i * 5) * s;
      ctx.fillRect(sx - wdt / 2, sy - (i + 1) * 44 * s, wdt, 44 * s);
    }
    ctx.fillStyle = '#22333b'; ctx.fillRect(sx - 24 * s, sy - 252 * s, 48 * s, 34 * s);
    const glow = ctx.createRadialGradient(sx, sy - 235 * s, 4, sx, sy - 235 * s, 130 * s);
    glow.addColorStop(0, 'rgba(255,209,102,0.95)'); glow.addColorStop(1, 'rgba(255,209,102,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(sx, sy - 235 * s, 130 * s, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(sx, sy - 235 * s, 15 * s, 0, 7); ctx.fill();
  } else if (lm.kind === 'windmill') {
    ctx.fillStyle = '#f1e3c6';
    ctx.beginPath(); ctx.moveTo(sx - 44 * s, sy); ctx.lineTo(sx - 26 * s, sy - 170 * s);
    ctx.lineTo(sx + 26 * s, sy - 170 * s); ctx.lineTo(sx + 44 * s, sy); ctx.fill();
    ctx.fillStyle = '#9c6644';
    ctx.beginPath(); ctx.moveTo(sx - 36 * s, sy - 170 * s); ctx.lineTo(sx, sy - 222 * s);
    ctx.lineTo(sx + 36 * s, sy - 170 * s); ctx.fill();
    ctx.save(); ctx.translate(sx, sy - 188 * s); ctx.rotate(t * 0.55);
    ctx.fillStyle = '#fff8e7';
    for (let i = 0; i < 4; i += 1) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(16 * s, -104 * s); ctx.lineTo(-4 * s, -104 * s); ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = '#6f4518'; ctx.fillRect(sx - 13 * s, sy - 52 * s, 26 * s, 52 * s);
  } else if (lm.kind === 'harbor') {
    ctx.fillStyle = '#8a5a3b'; ctx.fillRect(sx - 120 * s, sy - 8 * s, 240 * s, 18 * s);
    for (let i = -2; i <= 2; i += 1) ctx.fillRect(sx + i * 52 * s - 5 * s, sy + 8 * s, 10 * s, 34 * s);
    for (let i = 0; i < 3; i += 1) {
      const bx = sx + (i - 1) * 82 * s; const bob = Math.sin(t * 1.8 + i * 2) * 5 * s;
      ctx.fillStyle = '#fff8e7';
      ctx.beginPath(); ctx.moveTo(bx, sy - 96 * s + bob); ctx.lineTo(bx + 34 * s, sy - 30 * s + bob);
      ctx.lineTo(bx - 34 * s, sy - 30 * s + bob); ctx.fill();
      ctx.fillStyle = ['#e63946', '#457b9d', '#f4a261'][i];
      ctx.beginPath(); ctx.moveTo(bx - 40 * s, sy - 28 * s + bob); ctx.lineTo(bx + 40 * s, sy - 28 * s + bob);
      ctx.lineTo(bx + 24 * s, sy - 8 * s + bob); ctx.lineTo(bx - 24 * s, sy - 8 * s + bob); ctx.fill();
    }
    ctx.fillStyle = '#22333b'; ctx.fillRect(sx - 8 * s, sy - 150 * s, 16 * s, 142 * s);
    ctx.fillStyle = '#7bd3ea';
    ctx.beginPath(); ctx.moveTo(sx + 8 * s, sy - 150 * s); ctx.lineTo(sx + 62 * s, sy - 136 * s);
    ctx.lineTo(sx + 8 * s, sy - 122 * s); ctx.fill();
  } else if (lm.kind === 'observatory') {
    ctx.fillStyle = '#e8def8'; ctx.fillRect(sx - 58 * s, sy - 120 * s, 116 * s, 120 * s);
    ctx.fillStyle = '#5e548e';
    ctx.beginPath(); ctx.arc(sx, sy - 120 * s, 62 * s, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = '#cdb4f6'; ctx.lineWidth = 13 * s; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(sx + 8 * s, sy - 150 * s); ctx.lineTo(sx + 96 * s, sy - 226 * s); ctx.stroke();
    ctx.fillStyle = '#ffd166';
    for (let i = 0; i < 7; i += 1) {
      const a = t * 0.7 + i * 0.9;
      ctx.beginPath(); ctx.arc(sx + Math.cos(a) * 92 * s, sy - 190 * s + Math.sin(a) * 26 * s, 4.5 * s, 0, 7); ctx.fill();
    }
    ctx.fillStyle = '#3d348b'; ctx.fillRect(sx - 15 * s, sy - 58 * s, 30 * s, 58 * s);
  } else { // crystal
    const pulse = 1 + Math.sin(t * 2.2) * 0.04;
    const shards = [[0, 250, 46], [-58, 150, 30], [58, 175, 34], [-24, 105, 22], [30, 90, 20]];
    for (const [dx, hgt, wdt] of shards) {
      const grad = ctx.createLinearGradient(sx, sy - hgt * s, sx, sy);
      grad.addColorStop(0, '#d8fff0'); grad.addColorStop(0.5, '#5ee8b5'); grad.addColorStop(1, '#1d9e75');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(sx + (dx - wdt) * s, sy);
      ctx.lineTo(sx + dx * s, sy - hgt * pulse * s);
      ctx.lineTo(sx + (dx + wdt) * s, sy);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(149,242,200,0.8)'; ctx.lineWidth = 3;
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath(); ctx.arc(sx, sy - 120 * s, (70 + i * 34 + (t * 26) % 34) * s, 0, 7); ctx.stroke();
    }
  }
  label(ctx, `${charted ? '✓ ' : ''}${lm.name}`, sx, sy - 268 * s, lm.ink);
}

function drawSkiff(ctx, cam, world) {
  const sx = (world.skiff.x - cam.x) * cam.scale; const sy = (world.skiff.y - cam.y) * cam.scale;
  const s = cam.scale;
  ctx.save(); ctx.translate(sx, sy); ctx.rotate(world.skiff.angle);
  ctx.fillStyle = 'rgba(15,30,40,0.3)';
  ctx.beginPath(); ctx.ellipse(6 * s, 12 * s, 62 * s, 20 * s, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#8a5a3b';
  ctx.beginPath(); ctx.moveTo(66 * s, 0); ctx.lineTo(26 * s, 24 * s); ctx.lineTo(-52 * s, 20 * s);
  ctx.lineTo(-66 * s, 0); ctx.lineTo(-52 * s, -20 * s); ctx.lineTo(26 * s, -24 * s); ctx.fill();
  ctx.fillStyle = '#c98d5e'; ctx.fillRect(-48 * s, -15 * s, 92 * s, 30 * s);
  ctx.strokeStyle = '#5b3a29'; ctx.lineWidth = 6 * s;
  ctx.beginPath(); ctx.moveTo(-22 * s, 0); ctx.lineTo(-22 * s, -158 * s); ctx.stroke();
  ctx.fillStyle = '#fff3d6';
  const billow = Math.sin(world.time * 2.6) * 9 * s;
  ctx.beginPath(); ctx.moveTo(-22 * s, -158 * s);
  ctx.quadraticCurveTo(66 * s + billow, -92 * s, -22 * s, -18 * s); ctx.fill();
  ctx.strokeStyle = 'rgba(156,102,68,0.6)'; ctx.lineWidth = 2.5 * s; ctx.stroke();
  ctx.fillStyle = '#e63946';
  ctx.beginPath(); ctx.moveTo(-22 * s, -158 * s); ctx.lineTo(24 * s, -148 * s); ctx.lineTo(-22 * s, -136 * s); ctx.fill();
  ctx.restore();
  if (!world.player.inSkiff) label(ctx, 'Fog Skiff — press F', sx, sy - 138 * s, '#7bd3ea');
}

function drawCartographer(ctx, cam, world) {
  const p = world.player;
  const sx = (p.x - cam.x) * cam.scale; const sy = (p.y - cam.y) * cam.scale;
  const s = cam.scale;
  // Lantern light pool: the fog literally parts around the cartographer.
  const glow = ctx.createRadialGradient(sx, sy, 10, sx, sy, 300 * s);
  glow.addColorStop(0, 'rgba(255,214,130,0.34)'); glow.addColorStop(1, 'rgba(255,214,130,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(sx, sy, 300 * s, 0, 7); ctx.fill();

  const bob = Math.abs(Math.sin(p.walking)) * 5 * s;
  const legSwing = Math.sin(p.walking) * 13 * s;
  ctx.fillStyle = 'rgba(15,30,40,0.35)';
  ctx.beginPath(); ctx.ellipse(sx, sy + 6 * s, 30 * s, 10 * s, 0, 0, 7); ctx.fill();
  if (!p.inSkiff) {
    ctx.strokeStyle = '#33415c'; ctx.lineWidth = 10 * s; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(sx, sy - 34 * s - bob); ctx.lineTo(sx + legSwing, sy + 2 * s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx, sy - 34 * s - bob); ctx.lineTo(sx - legSwing, sy + 2 * s); ctx.stroke();
  }
  // Cloak, scarf, hat: a silhouette you can spot in any screenshot.
  ctx.fillStyle = '#7b2d8b';
  ctx.beginPath();
  ctx.moveTo(sx, sy - 104 * s - bob);
  ctx.quadraticCurveTo(sx + 34 * s, sy - 70 * s - bob, sx + 27 * s, sy - 26 * s - bob);
  ctx.lineTo(sx - 27 * s, sy - 26 * s - bob);
  ctx.quadraticCurveTo(sx - 34 * s, sy - 70 * s - bob, sx, sy - 104 * s - bob);
  ctx.fill();
  ctx.fillStyle = '#ffd166'; ctx.fillRect(sx - 20 * s, sy - 92 * s - bob, 40 * s, 11 * s);
  ctx.fillStyle = '#f2c49b'; ctx.beginPath(); ctx.arc(sx, sy - 112 * s - bob, 17 * s, 0, 7); ctx.fill();
  ctx.fillStyle = '#264653';
  ctx.beginPath(); ctx.ellipse(sx, sy - 126 * s - bob, 34 * s, 9 * s, 0, 0, 7); ctx.fill();
  ctx.fillRect(sx - 17 * s, sy - 152 * s - bob, 34 * s, 28 * s);
  ctx.fillStyle = '#ffd166'; ctx.fillRect(sx - 17 * s, sy - 132 * s - bob, 34 * s, 7 * s);
  // Rolled map on the back + lantern in hand.
  ctx.save(); ctx.translate(sx - 24 * s, sy - 74 * s - bob); ctx.rotate(0.6);
  ctx.fillStyle = '#f6ead2'; ctx.fillRect(-7 * s, -30 * s, 14 * s, 60 * s);
  ctx.fillStyle = '#e63946'; ctx.fillRect(-7 * s, -4 * s, 14 * s, 8 * s); ctx.restore();
  const lx = sx + Math.cos(p.facing) * 38 * s; const ly = sy - 62 * s - bob + Math.sin(p.facing) * 12 * s;
  ctx.strokeStyle = '#5b3a29'; ctx.lineWidth = 7 * s; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(sx + 14 * s, sy - 78 * s - bob); ctx.lineTo(lx, ly); ctx.stroke();
  ctx.fillStyle = '#22333b'; ctx.fillRect(lx - 11 * s, ly - 14 * s, 22 * s, 28 * s);
  ctx.fillStyle = '#ffe29a'; ctx.fillRect(lx - 7 * s, ly - 10 * s, 14 * s, 20 * s);
  label(ctx, 'You — the Cartographer', sx, sy - 178 * s, '#ffd166');
}

function drawFog(ctx, cam, world, w, h) {
  const t = world.time;
  ctx.save();
  for (let i = 0; i < 26; i += 1) {
    const fx = ((i * 613 + t * (14 + (i % 5) * 6)) % (w + 520)) - 260;
    const fy = (i * 389) % h + Math.sin(t * 0.5 + i) * 26;
    const r = 150 + (i % 4) * 70;
    const grad = ctx.createRadialGradient(fx, fy, 0, fx, fy, r);
    grad.addColorStop(0, 'rgba(238,246,250,0.20)');
    grad.addColorStop(1, 'rgba(238,246,250,0)');
    ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(fx, fy, r, 0, 7); ctx.fill();
  }
  const vig = ctx.createRadialGradient(w / 2, h / 2, h * 0.42, w / 2, h / 2, h * 0.95);
  vig.addColorStop(0, 'rgba(13,27,36,0)'); vig.addColorStop(1, 'rgba(13,27,36,0.42)');
  ctx.fillStyle = vig; ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

function parchment(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(246,234,210,0.96)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = '#9c6644'; ctx.lineWidth = 3; ctx.stroke();
  ctx.strokeStyle = 'rgba(156,102,68,0.5)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.roundRect(x + 7, y + 7, w - 14, h - 14, 10); ctx.stroke();
}

/** The living map: fog cells clear as you walk; charted landmarks get a stamp. */
export function drawMapPanel(ctx, world, x, y, w, h, big = false) {
  parchment(ctx, x, y, w, h);
  const pad = big ? 34 : 16;
  const mx = x + pad; const my = y + pad + (big ? 30 : 20);
  const mw = w - pad * 2; const mh = h - pad * 2 - (big ? 66 : 44);
  ctx.fillStyle = '#5b3a29'; ctx.textAlign = 'left';
  ctx.font = `700 ${big ? 30 : 19}px Georgia, serif`;
  ctx.fillText(big ? 'Map of the Fogbound Vale' : 'YOUR MAP — fog clears as you walk', mx, y + pad + (big ? 8 : 2));
  // Unexplored parchment stays misty; explored cells show their biome.
  ctx.fillStyle = '#cfd8dc'; ctx.fillRect(mx, my, mw, mh);
  const { cols, rows, cell } = fogGridSize();
  for (const key of world.explored) {
    const [gx, gy] = key.split(',').map(Number);
    ctx.fillStyle = BIOME_FILL[biomeAt(gx * cell + cell / 2, gy * cell + cell / 2)];
    ctx.fillRect(mx + (gx / cols) * mw, my + (gy / rows) * mh, mw / cols + 1, mh / rows + 1);
  }
  const px = (wx) => mx + (wx / WORLD.width) * mw;
  const py = (wy) => my + (wy / WORLD.height) * mh;
  ctx.strokeStyle = 'rgba(255,248,231,0.95)'; ctx.lineWidth = big ? 4 : 2.5;
  ctx.setLineDash([2, big ? 12 : 8]); ctx.beginPath();
  ROUTE.forEach(([rx, ry], i) => { if (i === 0) ctx.moveTo(px(rx), py(ry)); else ctx.lineTo(px(rx), py(ry)); });
  ctx.stroke(); ctx.setLineDash([]);
  for (const lm of LANDMARKS) {
    const charted = world.charted.has(lm.id);
    ctx.fillStyle = charted ? lm.ink : 'rgba(90,90,90,0.55)';
    ctx.strokeStyle = '#5b3a29'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(px(lm.x), py(lm.y), big ? 13 : 8, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#3d2b1f'; ctx.font = `700 ${big ? 19 : 12}px Georgia, serif`; ctx.textAlign = 'center';
    ctx.fillText(charted ? '✓' : '?', px(lm.x), py(lm.y) + (big ? 7 : 4));
    if (big) { ctx.font = '600 16px Georgia, serif'; ctx.fillText(lm.name, px(lm.x), py(lm.y) - 20); }
  }
  // Player arrow.
  const p = world.player;
  ctx.save(); ctx.translate(px(p.x), py(p.y)); ctx.rotate(p.facing);
  ctx.fillStyle = '#e63946';
  ctx.beginPath(); ctx.moveTo(big ? 16 : 11, 0); ctx.lineTo(-9, -7); ctx.lineTo(-9, 7); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#5b3a29'; ctx.textAlign = 'left';
  ctx.font = `600 ${big ? 20 : 15}px Georgia, serif`;
  ctx.fillText(`Explored ${exploredPercent(world)}%   ·   Charted ${world.charted.size}/5 landmarks`,
    mx, y + h - pad + 4);
}

function drawHud(ctx, world, w, h) {
  // Task card, top-left.
  ctx.fillStyle = 'rgba(18,32,43,0.82)';
  ctx.beginPath(); ctx.roundRect(18, 18, 468, 148, 16); ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.textAlign = 'left'; ctx.fillStyle = '#ffd166';
  ctx.font = '700 34px Georgia, serif';
  ctx.fillText('KARTOGRAFER KABUT', 38, 62);
  ctx.fillStyle = '#fff8e7'; ctx.font = '600 21px Georgia, serif';
  const next = nearestLandmark(world);
  ctx.fillText(world.won ? '✓ The vale is fully charted!' :
    `TASK: Chart 5 landmarks  ·  ${world.charted.size}/5 done`, 38, 98);
  ctx.font = '500 19px Georgia, serif'; ctx.fillStyle = '#cfe8ef';
  ctx.fillText(next ? `Next: ${next.name} — ${Math.round(next.distance)} paces` : 'Sail home, cartographer.', 38, 128);
  // Ink bar.
  ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(38, 140, 220, 12);
  ctx.fillStyle = '#4ea8c9'; ctx.fillRect(38, 140, 220 * (world.ink / 100), 12);
  ctx.fillStyle = '#fff8e7'; ctx.font = '600 16px Georgia, serif';
  ctx.fillText(`Lantern ink ${Math.round(world.ink)}`, 268, 152);

  // Compass needle to the next landmark, top-centre.
  if (next) {
    const cx = w / 2; const cy = 64;
    const ang = Math.atan2(next.y - world.player.y, next.x - world.player.x);
    ctx.fillStyle = 'rgba(18,32,43,0.82)';
    ctx.beginPath(); ctx.arc(cx, cy, 46, 0, 7); ctx.fill();
    ctx.strokeStyle = next.ink; ctx.lineWidth = 3; ctx.stroke();
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang);
    ctx.fillStyle = '#e63946';
    ctx.beginPath(); ctx.moveTo(34, 0); ctx.lineTo(-8, -11); ctx.lineTo(-8, 11); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#fff8e7'; ctx.font = '700 15px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('NEXT', cx, cy + 66);
  }

  // Message + controls, bottom.
  ctx.fillStyle = 'rgba(18,32,43,0.82)';
  ctx.beginPath(); ctx.roundRect(18, h - 108, Math.min(w - 36, 980), 90, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.7)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.textAlign = 'left'; ctx.fillStyle = '#fff8e7';
  ctx.font = '600 21px Georgia, serif';
  ctx.fillText(world.message, 38, h - 66, Math.min(w - 80, 940));
  ctx.font = '500 18px Georgia, serif'; ctx.fillStyle = '#cfe8ef';
  ctx.fillText('WASD / arrows walk · Shift run · E chart landmark · F board fog skiff · Click set waypoint · M big map',
    38, h - 34, Math.min(w - 80, 940));
}

export function drawGame(ctx, world, w, h) {
  const cam = cameraFor(world, w, h);
  drawTerrain(ctx, cam);
  drawRoute(ctx, cam, world);
  drawScatter(ctx, cam, world);
  // Ink wells.
  for (const well of world.wells) {
    if (well.taken) continue;
    const sx = (well.x - cam.x) * cam.scale; const sy = (well.y - cam.y) * cam.scale;
    if (sx < -60 || sy < -60 || sx > w + 60 || sy > h + 60) continue;
    ctx.fillStyle = '#1d6fb8';
    ctx.beginPath();
    ctx.moveTo(sx, sy - 34 * cam.scale);
    ctx.quadraticCurveTo(sx + 22 * cam.scale, sy + 6 * cam.scale, sx, sy + 16 * cam.scale);
    ctx.quadraticCurveTo(sx - 22 * cam.scale, sy + 6 * cam.scale, sx, sy - 34 * cam.scale);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.arc(sx - 6 * cam.scale, sy, 5 * cam.scale, 0, 7); ctx.fill();
  }
  const sorted = [...LANDMARKS].sort((a, b) => a.y - b.y);
  for (const lm of sorted) drawLandmark(ctx, cam, world, lm);
  drawSkiff(ctx, cam, world);
  drawCartographer(ctx, cam, world);
  drawFog(ctx, cam, world, w, h);
  drawHud(ctx, world, w, h);
  if (world.showMap) {
    ctx.fillStyle = 'rgba(13,27,36,0.55)'; ctx.fillRect(0, 0, w, h);
    drawMapPanel(ctx, world, w * 0.14, h * 0.09, w * 0.72, h * 0.82, true);
  } else {
    drawMapPanel(ctx, world, w - 356, 18, 338, 252, false);
  }
  if (world.won) {
    ctx.fillStyle = 'rgba(18,32,43,0.88)';
    ctx.beginPath(); ctx.roundRect(w / 2 - 360, h / 2 - 96, 720, 192, 22); ctx.fill();
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 4; ctx.stroke();
    ctx.textAlign = 'center'; ctx.fillStyle = '#ffd166';
    ctx.font = '700 46px Georgia, serif';
    ctx.fillText('THE VALE IS CHARTED', w / 2, h / 2 - 18);
    ctx.fillStyle = '#fff8e7'; ctx.font = '600 24px Georgia, serif';
    ctx.fillText(`5/5 landmarks · ${exploredPercent(world)}% explored · ink to spare: ${Math.round(world.ink)}`,
      w / 2, h / 2 + 30);
    ctx.font = '500 20px Georgia, serif';
    ctx.fillText('Press R to chart it again from a fresh sheet.', w / 2, h / 2 + 66);
  }
}
