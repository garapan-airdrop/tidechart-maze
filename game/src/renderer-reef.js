// Reef renderer: animated water with caustics, raised coral walls, glowing
// bells and gate, the boat and crabs. Everything procedural on Canvas 2D.
import { cellKey, isWall } from './maze-generator.js';
import { shakeOffset } from './particles-and-juice.js';

export const VIEW = { width: 1280, height: 800 };
export const HUD_HEIGHT = 66;
export const REEF_FRAME = { x: 14, y: 78, w: 884, h: 708 };
export const PANEL_FRAME = { x: 910, y: 78, w: 356, h: 708 };

export const PALETTE = {
  deepSea: '#06222e', inkNavy: '#0a2e3d',
  waterBright: '#1b9aaa', waterMid: '#14707e', waterDeep: '#0d4f63',
  coralWall: '#e4572e', coralTop: '#f4845f', coralShade: '#b23a1d',
  sand: '#f2d492', parchment: '#f7e8c3', parchmentEdge: '#d9b878',
  bellGold: '#ffc93c', exitGreen: '#2ee6a8', dangerRed: '#ff5a5f',
  cream: '#fff6e0',
};

// Tile size and origin that centre this maze inside the reef frame.
export function mazeGeometry(maze) {
  const tile = Math.floor(Math.min(REEF_FRAME.w / maze.w, REEF_FRAME.h / maze.h));
  return {
    tile,
    originX: REEF_FRAME.x + (REEF_FRAME.w - tile * maze.w) / 2,
    originY: REEF_FRAME.y + (REEF_FRAME.h - tile * maze.h) / 2,
  };
}

export function cellCentrePx(geo, cx, cy) {
  return { x: geo.originX + (cx + 0.5) * geo.tile, y: geo.originY + (cy + 0.5) * geo.tile };
}

// Stable per-cell pseudo-random in [0,1) for texture variation.
function cellHash(x, y, salt = 0) {
  let n = (x * 374761393 + y * 668265263 + salt * 974634211) >>> 0;
  n = (n ^ (n >> 13)) * 1274126177 >>> 0;
  return ((n ^ (n >> 16)) >>> 0) / 4294967296;
}

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawBackdrop(ctx, now) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, '#0a3444');
  grad.addColorStop(0.55, PALETTE.deepSea);
  grad.addColorStop(1, '#04161f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Slow god-ray bands drifting over the deep.
  ctx.save();
  ctx.globalAlpha = 0.05;
  ctx.fillStyle = '#9fe8ff';
  for (let i = 0; i < 5; i++) {
    const x = ((i * 331 + now * 14) % (VIEW.width + 360)) - 180;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 90, 0);
    ctx.lineTo(x + 230, VIEW.height);
    ctx.lineTo(x + 60, VIEW.height);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawWaterCell(ctx, game, geo, x, y, now) {
  const { tile } = geo;
  const px = geo.originX + x * tile, py = geo.originY + y * tile;
  const shimmer = 0.5 + 0.5 * Math.sin(now * 1.7 + x * 0.9 + y * 1.3);
  const base = cellHash(x, y) > 0.5 ? PALETTE.waterMid : '#126a7a';
  ctx.fillStyle = base;
  ctx.fillRect(px, py, tile + 1, tile + 1);
  // Sandy shallows showing through in patches.
  if (cellHash(x, y, 7) > 0.62) {
    ctx.fillStyle = 'rgba(242,212,146,0.20)';
    ctx.beginPath();
    ctx.ellipse(px + tile * (0.3 + cellHash(x, y, 8) * 0.4), py + tile * 0.62,
      tile * 0.34, tile * 0.20, cellHash(x, y, 9), 0, 6.29);
    ctx.fill();
  }
  // Caustic light web: two crossing sine strokes, brighter as they breathe.
  ctx.strokeStyle = `rgba(170,240,255,${0.10 + shimmer * 0.16})`;
  ctx.lineWidth = Math.max(1, tile * 0.045);
  ctx.beginPath();
  const wave = Math.sin(now * 2.2 + x * 1.7 + y) * tile * 0.07;
  ctx.moveTo(px + tile * 0.08, py + tile * 0.34 + wave);
  ctx.quadraticCurveTo(px + tile * 0.5, py + tile * 0.18 - wave, px + tile * 0.92, py + tile * 0.36 + wave);
  ctx.moveTo(px + tile * 0.12, py + tile * 0.74 - wave);
  ctx.quadraticCurveTo(px + tile * 0.52, py + tile * 0.58 + wave, px + tile * 0.9, py + tile * 0.76 - wave);
  ctx.stroke();
  if (game.tideHigh) {
    ctx.fillStyle = 'rgba(20,90,160,0.22)';
    ctx.fillRect(px, py, tile + 1, tile + 1);
  }
}

function drawCoralWall(ctx, maze, geo, x, y, now) {
  const { tile } = geo;
  const px = geo.originX + x * tile, py = geo.originY + y * tile;
  const openBelow = !isWall(maze, x, y + 1);
  // Drop shadow into the water below, then the raised coral block.
  ctx.fillStyle = 'rgba(2,20,28,0.45)';
  roundedRect(ctx, px + 1, py + tile * 0.16, tile - 1, tile * 0.92, tile * 0.22);
  ctx.fill();
  const hueRoll = cellHash(x, y, 41);
  const topColour = hueRoll > 0.82 ? '#f2a0b5' : hueRoll > 0.64 ? '#f6b17a' : PALETTE.coralTop;
  const midColour = hueRoll > 0.82 ? '#d96c8a' : hueRoll > 0.64 ? '#e88a4e' : PALETTE.coralWall;
  const grad = ctx.createLinearGradient(px, py, px, py + tile);
  grad.addColorStop(0, topColour);
  grad.addColorStop(0.45, midColour);
  grad.addColorStop(1, openBelow ? PALETTE.coralShade : '#c94a28');
  ctx.fillStyle = grad;
  ctx.fillRect(px, py, tile + 1, tile + 1);
  ctx.fillStyle = 'rgba(255,235,210,0.16)';
  roundedRect(ctx, px + tile * 0.06, py + tile * 0.05, tile * 0.88, tile * 0.86, tile * 0.2);
  ctx.fill();
  // Sunlit top face.
  ctx.fillStyle = 'rgba(255,214,170,0.5)';
  roundedRect(ctx, px + tile * 0.10, py + tile * 0.07, tile * 0.8, tile * 0.30, tile * 0.14);
  ctx.fill();
  // Coral polyps: little cream and pink knobs, seeded per cell.
  const knobs = 2 + ((cellHash(x, y, 3) * 3) | 0);
  for (let i = 0; i < knobs; i++) {
    const kx = px + tile * (0.18 + cellHash(x, y, 10 + i) * 0.64);
    const ky = py + tile * (0.30 + cellHash(x, y, 20 + i) * 0.55);
    const kr = tile * (0.05 + cellHash(x, y, 30 + i) * 0.055);
    ctx.fillStyle = i % 2 ? '#ffd9c2' : '#ff9e9e';
    ctx.beginPath(); ctx.arc(kx, ky, kr, 0, 6.29); ctx.fill();
    ctx.fillStyle = 'rgba(120,30,10,0.55)';
    ctx.beginPath(); ctx.arc(kx, ky, kr * 0.42, 0, 6.29); ctx.fill();
  }
  // A waving anemone tuft on some walls.
  if (cellHash(x, y, 5) > 0.78) {
    const ax = px + tile * 0.5, ay = py + tile * 0.34;
    ctx.strokeStyle = '#c084fc';
    ctx.lineWidth = Math.max(1.2, tile * 0.05);
    ctx.lineCap = 'round';
    for (let i = -2; i <= 2; i++) {
      const sway = Math.sin(now * 2.4 + x + i) * tile * 0.05;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.quadraticCurveTo(ax + i * tile * 0.09 + sway, ay - tile * 0.16,
        ax + i * tile * 0.13 + sway * 1.6, ay - tile * 0.27);
      ctx.stroke();
    }
  }
}

function drawDecor(ctx, geo, x, y, decor, now) {
  const { tile } = geo;
  const c = cellCentrePx(geo, x, y);
  if (decor.kind === 'kelp') {
    ctx.strokeStyle = 'rgba(46,204,140,0.85)';
    ctx.lineWidth = Math.max(1.6, tile * 0.07);
    ctx.lineCap = 'round';
    for (let i = -1; i <= 1; i++) {
      const sway = Math.sin(now * 1.9 + decor.phase + i * 1.3) * tile * 0.10;
      ctx.beginPath();
      ctx.moveTo(c.x + i * tile * 0.16, c.y + tile * 0.34);
      ctx.quadraticCurveTo(c.x + i * tile * 0.16 + sway, c.y,
        c.x + i * tile * 0.16 + sway * 1.8, c.y - tile * (0.34 + decor.lean * 0.14));
      ctx.stroke();
    }
  } else if (decor.kind === 'star') {
    ctx.save();
    ctx.translate(c.x + tile * 0.18, c.y + tile * 0.2);
    ctx.rotate(decor.phase);
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? tile * 0.09 : tile * 0.21;
      const a = (i / 10) * 6.283 - 1.57;
      ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath(); ctx.fill();
    ctx.restore();
  } else {
    ctx.save();
    ctx.translate(c.x - tile * 0.2, c.y + tile * 0.24);
    ctx.rotate(decor.phase);
    ctx.fillStyle = '#ffd6e8';
    ctx.beginPath();
    ctx.arc(0, 0, tile * 0.15, 3.14, 0);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(200,110,150,0.8)';
    ctx.lineWidth = 1.2;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath(); ctx.moveTo(0, 0);
      ctx.lineTo(Math.sin(i * 0.5) * tile * 0.15, -Math.cos(i * 0.5) * tile * 0.15);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawCurrentArrows(ctx, geo, x, y, dir, now, strong) {
  const { tile } = geo;
  const c = cellCentrePx(geo, x, y);
  const angle = Math.atan2(dir[1], dir[0]);
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.rotate(angle);
  for (let i = 0; i < 2; i++) {
    const slide = ((now * (strong ? 1.5 : 0.9) + i * 0.5) % 1) - 0.5;
    ctx.strokeStyle = `rgba(190,250,255,${strong ? 0.95 : 0.75})`;
    ctx.lineWidth = Math.max(2, tile * 0.09);
    ctx.lineCap = 'round';
    ctx.beginPath();
    const ox = slide * tile * 0.7;
    ctx.moveTo(ox - tile * 0.16, -tile * 0.20);
    ctx.lineTo(ox + tile * 0.10, 0);
    ctx.lineTo(ox - tile * 0.16, tile * 0.20);
    ctx.stroke();
  }
  ctx.restore();
}

function drawWhirlpool(ctx, geo, pool, now) {
  const { tile } = geo;
  const c = cellCentrePx(geo, pool.x, pool.y);
  ctx.save();
  ctx.translate(c.x, c.y);
  for (let arm = 0; arm < 3; arm++) {
    ctx.strokeStyle = arm % 2 ? 'rgba(150,230,255,0.9)' : 'rgba(240,255,255,0.95)';
    ctx.lineWidth = Math.max(2, tile * 0.08);
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let s = 0; s <= 14; s++) {
      const t = s / 14;
      const a = now * 3.4 + arm * 2.09 + t * 3.6;
      const r = tile * 0.06 + t * tile * 0.38;
      const px = Math.cos(a) * r, py = Math.sin(a) * r * 0.82;
      ctx[s ? 'lineTo' : 'moveTo'](px, py);
    }
    ctx.stroke();
  }
  ctx.fillStyle = '#e8fbff';
  ctx.beginPath(); ctx.arc(0, 0, tile * 0.07, 0, 6.29); ctx.fill();
  ctx.restore();
}

// Golden tide bell with a pulsing halo; also used by the HUD and title.
export function drawTideBell(ctx, x, y, r, glow, now) {
  if (glow > 0) {
    const pulse = 0.75 + 0.25 * Math.sin(now * 3.2);
    const halo = ctx.createRadialGradient(x, y, r * 0.2, x, y, r * 2.6 * pulse);
    halo.addColorStop(0, `rgba(255,205,70,${0.55 * glow})`);
    halo.addColorStop(1, 'rgba(255,205,70,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(x, y, r * 2.6 * pulse, 0, 6.29); ctx.fill();
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(now * 2.1 + x) * 0.08);
  const grad = ctx.createLinearGradient(-r, -r, r, r);
  grad.addColorStop(0, '#ffe08a');
  grad.addColorStop(0.55, PALETTE.bellGold);
  grad.addColorStop(1, '#e08a00');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.quadraticCurveTo(r * 0.78, -r * 0.72, r * 0.72, r * 0.28);
  ctx.lineTo(r * 0.95, r * 0.62);
  ctx.quadraticCurveTo(0, r * 0.86, -r * 0.95, r * 0.62);
  ctx.lineTo(-r * 0.72, r * 0.28);
  ctx.quadraticCurveTo(-r * 0.78, -r * 0.72, 0, -r);
  ctx.fill();
  ctx.fillStyle = '#8a5200';
  ctx.beginPath(); ctx.arc(0, r * 0.78, r * 0.20, 0, 6.29); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.34, -r * 0.30, r * 0.16, r * 0.34, 0.4, 0, 6.29);
  ctx.fill();
  ctx.restore();
}

function drawExitGate(ctx, game, geo, now) {
  const { tile } = geo;
  const maze = game.maze;
  const c = cellCentrePx(geo, maze.exit.x, maze.exit.y);
  const open = game.bellsRung >= 3;
  // Beacon of light so the way out is findable through fog.
  const beam = ctx.createLinearGradient(c.x, c.y - tile * 2.6, c.x, c.y);
  beam.addColorStop(0, 'rgba(46,230,168,0)');
  beam.addColorStop(1, `rgba(46,230,168,${open ? 0.5 : 0.28})`);
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(c.x - tile * 0.16, c.y - tile * 2.6);
  ctx.lineTo(c.x + tile * 0.16, c.y - tile * 2.6);
  ctx.lineTo(c.x + tile * 0.52, c.y + tile * 0.4);
  ctx.lineTo(c.x - tile * 0.52, c.y + tile * 0.4);
  ctx.closePath(); ctx.fill();
  // Two coral pillars and a lintel; the portcullis lifts when open.
  const lift = open ? tile * 0.52 : 0;
  ctx.fillStyle = '#0b3d2e';
  roundedRect(ctx, c.x - tile * 0.46, c.y - tile * 0.52, tile * 0.92, tile * 1.02, tile * 0.16);
  ctx.fill();
  ctx.fillStyle = open ? 'rgba(46,230,168,0.85)' : 'rgba(20,120,95,0.55)';
  roundedRect(ctx, c.x - tile * 0.34, c.y - tile * 0.40, tile * 0.68, tile * 0.9, tile * 0.3);
  ctx.fill();
  ctx.strokeStyle = '#123f31';
  ctx.lineWidth = Math.max(2, tile * 0.07);
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.moveTo(c.x + i * tile * 0.2, c.y - tile * 0.42 - lift);
    ctx.lineTo(c.x + i * tile * 0.2, c.y + tile * 0.46 - lift);
    ctx.stroke();
  }
  ctx.fillStyle = '#f4845f';
  for (const side of [-1, 1]) {
    roundedRect(ctx, c.x + side * tile * 0.52 - tile * 0.11, c.y - tile * 0.58, tile * 0.22, tile * 1.1, tile * 0.09);
    ctx.fill();
  }
  roundedRect(ctx, c.x - tile * 0.62, c.y - tile * 0.72, tile * 1.24, tile * 0.24, tile * 0.1);
  ctx.fill();
  if (!open) {
    // Padlock with the bell count still needed.
    ctx.fillStyle = PALETTE.bellGold;
    roundedRect(ctx, c.x - tile * 0.17, c.y - tile * 0.02, tile * 0.34, tile * 0.3, tile * 0.07);
    ctx.fill();
    ctx.strokeStyle = PALETTE.bellGold;
    ctx.lineWidth = Math.max(2, tile * 0.07);
    ctx.beginPath(); ctx.arc(c.x, c.y - tile * 0.02, tile * 0.13, 3.14, 0); ctx.stroke();
  }
  // EXIT sign, readable at a glance even shrunk.
  const label = open ? 'EXIT →' : `EXIT ${game.bellsRung}/3`;
  ctx.font = `900 ${Math.max(13, tile * 0.42)}px Georgia, serif`;
  const wLabel = ctx.measureText(label).width + 16;
  ctx.fillStyle = open ? '#0b6e4f' : '#7a2d12';
  roundedRect(ctx, c.x - wLabel / 2, c.y - tile * 1.28, wLabel, Math.max(20, tile * 0.58), 8);
  ctx.fill();
  ctx.strokeStyle = PALETTE.cream;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = PALETTE.cream;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, c.x, c.y - tile * 1.28 + Math.max(20, tile * 0.58) / 2 + 1);
}

// The coral key glimmers through fog; the vault door and chest stay hidden
// until charted, so they are drawn before the fog pass.
function drawCoralKey(ctx, game, geo, now) {
  const { tile } = geo;
  const maze = game.maze;
  if (maze.key && !maze.key.taken) {
    const c = cellCentrePx(geo, maze.key.x, maze.key.y);
    const bob = Math.sin(now * 3 + 1) * tile * 0.06;
    const halo = ctx.createRadialGradient(c.x, c.y + bob, 2, c.x, c.y + bob, tile * 0.85);
    halo.addColorStop(0, 'rgba(255,120,220,0.5)');
    halo.addColorStop(1, 'rgba(255,120,220,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(c.x, c.y + bob, tile * 0.85, 0, 6.29); ctx.fill();
    ctx.save();
    ctx.translate(c.x, c.y + bob);
    ctx.rotate(-0.6);
    ctx.strokeStyle = '#ff6fd8';
    ctx.lineWidth = Math.max(3, tile * 0.11);
    ctx.beginPath(); ctx.arc(-tile * 0.16, 0, tile * 0.17, 0, 6.29); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(tile * 0.38, 0);
    ctx.moveTo(tile * 0.26, 0); ctx.lineTo(tile * 0.26, tile * 0.16);
    ctx.moveTo(tile * 0.38, 0); ctx.lineTo(tile * 0.38, tile * 0.20);
    ctx.stroke();
    ctx.restore();
  }
}

function drawVaultDoorAndChest(ctx, game, geo, now) {
  const { tile } = geo;
  const maze = game.maze;
  if (maze.door) {
    const c = cellCentrePx(geo, maze.door.x, maze.door.y);
    if (!maze.door.open) {
      ctx.fillStyle = '#7c2d6e';
      roundedRect(ctx, c.x - tile * 0.44, c.y - tile * 0.48, tile * 0.88, tile * 0.96, tile * 0.12);
      ctx.fill();
      ctx.strokeStyle = '#ff6fd8';
      ctx.lineWidth = Math.max(2, tile * 0.06);
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(c.x + i * tile * 0.24, c.y - tile * 0.44);
        ctx.lineTo(c.x + i * tile * 0.24, c.y + tile * 0.44);
        ctx.stroke();
      }
      ctx.fillStyle = '#ff6fd8';
      ctx.beginPath(); ctx.arc(c.x, c.y, tile * 0.11, 0, 6.29); ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(255,111,216,0.25)';
      roundedRect(ctx, c.x - tile * 0.44, c.y - tile * 0.48, tile * 0.88, tile * 0.96, tile * 0.12);
      ctx.fill();
    }
  }
  if (maze.chest && !maze.chest.opened) {
    const c = cellCentrePx(geo, maze.chest.x, maze.chest.y);
    ctx.fillStyle = '#8a5a2b';
    roundedRect(ctx, c.x - tile * 0.36, c.y - tile * 0.18, tile * 0.72, tile * 0.44, tile * 0.08);
    ctx.fill();
    ctx.fillStyle = '#a9713a';
    ctx.beginPath();
    ctx.arc(c.x, c.y - tile * 0.16, tile * 0.36, 3.14, 0);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = PALETTE.bellGold;
    roundedRect(ctx, c.x - tile * 0.08, c.y - tile * 0.2, tile * 0.16, tile * 0.22, 3);
    ctx.fill();
    const sparkle = 0.5 + 0.5 * Math.sin(now * 5);
    ctx.fillStyle = `rgba(255,240,180,${sparkle})`;
    ctx.beginPath(); ctx.arc(c.x + tile * 0.3, c.y - tile * 0.42, tile * 0.06, 0, 6.29); ctx.fill();
  }
}

export function drawBoat(ctx, x, y, tile, face, now, invulnerable) {
  ctx.save();
  ctx.translate(x, y + Math.sin(now * 3.1) * tile * 0.03);
  ctx.scale(1.28, 1.28);
  if (invulnerable && Math.floor(now * 9) % 2 === 0) ctx.globalAlpha = 0.45;
  // Soft shadow on the water.
  ctx.fillStyle = 'rgba(2,25,35,0.4)';
  ctx.beginPath();
  ctx.ellipse(0, tile * 0.20, tile * 0.42, tile * 0.16, 0, 0, 6.29);
  ctx.fill();
  ctx.rotate(face);
  // Hull.
  const hull = ctx.createLinearGradient(0, -tile * 0.3, 0, tile * 0.3);
  hull.addColorStop(0, '#b06a35');
  hull.addColorStop(1, '#7c4520');
  ctx.fillStyle = hull;
  ctx.beginPath();
  ctx.moveTo(tile * 0.52, 0);
  ctx.quadraticCurveTo(tile * 0.18, tile * 0.34, -tile * 0.42, tile * 0.26);
  ctx.lineTo(-tile * 0.34, 0);
  ctx.lineTo(-tile * 0.42, -tile * 0.26);
  ctx.quadraticCurveTo(tile * 0.18, -tile * 0.34, tile * 0.52, 0);
  ctx.fill();
  ctx.strokeStyle = '#5d3416';
  ctx.lineWidth = Math.max(1.4, tile * 0.045);
  ctx.stroke();
  // Deck + chart table with a tiny parchment.
  ctx.fillStyle = '#d9a05b';
  ctx.beginPath();
  ctx.ellipse(-tile * 0.02, 0, tile * 0.30, tile * 0.19, 0, 0, 6.29);
  ctx.fill();
  ctx.fillStyle = PALETTE.parchment;
  ctx.fillRect(-tile * 0.30, -tile * 0.11, tile * 0.2, tile * 0.22);
  // Mast and striped sail, billowing.
  const billow = Math.sin(now * 4.2) * tile * 0.05;
  ctx.strokeStyle = '#5d3416';
  ctx.lineWidth = Math.max(2, tile * 0.06);
  ctx.beginPath(); ctx.moveTo(tile * 0.06, 0); ctx.lineTo(tile * 0.06, -tile * 0.62); ctx.stroke();
  ctx.fillStyle = '#fff6e0';
  ctx.beginPath();
  ctx.moveTo(tile * 0.06, -tile * 0.62);
  ctx.quadraticCurveTo(tile * 0.34 + billow, -tile * 0.34, tile * 0.10, -tile * 0.04);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e4572e';
  ctx.beginPath();
  ctx.moveTo(tile * 0.06, -tile * 0.62);
  ctx.quadraticCurveTo(tile * 0.22 + billow * 0.6, -tile * 0.46, tile * 0.08, -tile * 0.34);
  ctx.closePath(); ctx.fill();
  // Cartographer's hat at the stern.
  ctx.fillStyle = '#14707e';
  ctx.beginPath(); ctx.arc(-tile * 0.26, 0, tile * 0.11, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#f2d492';
  ctx.lineWidth = Math.max(2, tile * 0.07);
  ctx.beginPath(); ctx.arc(-tile * 0.26, 0, tile * 0.15, 0, 6.29); ctx.stroke();
  // Bow lantern.
  const lamp = ctx.createRadialGradient(tile * 0.48, 0, 1, tile * 0.48, 0, tile * 0.5);
  lamp.addColorStop(0, 'rgba(255,220,130,0.8)');
  lamp.addColorStop(1, 'rgba(255,220,130,0)');
  ctx.fillStyle = lamp;
  ctx.beginPath(); ctx.arc(tile * 0.48, 0, tile * 0.5, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#ffe08a';
  ctx.beginPath(); ctx.arc(tile * 0.48, 0, tile * 0.07, 0, 6.29); ctx.fill();
  ctx.restore();
}

export function drawCrab(ctx, x, y, tile, phase, now) {
  ctx.save();
  ctx.translate(x, y);
  const snap = 0.5 + 0.5 * Math.sin(now * 6 + phase);
  ctx.fillStyle = 'rgba(2,25,35,0.35)';
  ctx.beginPath(); ctx.ellipse(0, tile * 0.2, tile * 0.4, tile * 0.14, 0, 0, 6.29); ctx.fill();
  // Scuttling legs.
  ctx.strokeStyle = '#c93b2e';
  ctx.lineWidth = Math.max(2, tile * 0.07);
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const wiggle = Math.sin(now * 11 + phase + i * 1.7 + side) * tile * 0.07;
      ctx.beginPath();
      ctx.moveTo(side * tile * 0.22, tile * (0.02 + i * 0.1));
      ctx.lineTo(side * tile * 0.46, tile * (0.14 + i * 0.12) + wiggle);
      ctx.stroke();
    }
  }
  // Shell.
  const shell = ctx.createRadialGradient(-tile * 0.1, -tile * 0.12, tile * 0.05, 0, 0, tile * 0.42);
  shell.addColorStop(0, '#ff8a5c');
  shell.addColorStop(1, '#d63c2a');
  ctx.fillStyle = shell;
  ctx.beginPath(); ctx.ellipse(0, 0, tile * 0.36, tile * 0.28, 0, 0, 6.29); ctx.fill();
  ctx.strokeStyle = 'rgba(120,20,10,0.5)';
  ctx.lineWidth = Math.max(1.2, tile * 0.04);
  ctx.beginPath(); ctx.ellipse(0, -tile * 0.02, tile * 0.24, tile * 0.17, 0, 3.4, 6.0); ctx.stroke();
  // Claws, snapping.
  for (const side of [-1, 1]) {
    const cx = side * tile * 0.42, cy = -tile * 0.30;
    ctx.strokeStyle = '#c93b2e';
    ctx.lineWidth = Math.max(2.4, tile * 0.09);
    ctx.beginPath(); ctx.moveTo(side * tile * 0.2, -tile * 0.14); ctx.lineTo(cx, cy); ctx.stroke();
    ctx.fillStyle = '#e84a30';
    ctx.beginPath(); ctx.arc(cx, cy, tile * 0.15, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#0d4f63';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, tile * 0.16, side > 0 ? -0.5 - snap * 0.5 : 3.64 + snap * 0.5,
      side > 0 ? 0.5 + snap * 0.5 : 2.64 - snap * 0.5, side < 0);
    ctx.closePath(); ctx.fill();
  }
  // Eye stalks.
  for (const side of [-1, 1]) {
    ctx.strokeStyle = '#a52a1c';
    ctx.lineWidth = Math.max(1.6, tile * 0.05);
    ctx.beginPath();
    ctx.moveTo(side * tile * 0.1, -tile * 0.2);
    ctx.lineTo(side * tile * 0.13, -tile * 0.4);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(side * tile * 0.13, -tile * 0.42, tile * 0.09, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#1a1a2e';
    ctx.beginPath(); ctx.arc(side * tile * 0.13, -tile * 0.43, tile * 0.045, 0, 6.29); ctx.fill();
  }
  ctx.restore();
}

// The whole reef scene inside its frame.
export function drawReef(ctx, game, now) {
  const maze = game.maze;
  const geo = mazeGeometry(maze);
  const { tile } = geo;
  const shake = shakeOffset(game.juice, now);

  ctx.save();
  // Frame backing: deep water with a brass edge.
  ctx.fillStyle = '#04202c';
  roundedRect(ctx, REEF_FRAME.x - 4, REEF_FRAME.y - 4, REEF_FRAME.w + 8, REEF_FRAME.h + 8, 18);
  ctx.fill();
  ctx.strokeStyle = '#c99b4a';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.beginPath();
  roundedRect(ctx, REEF_FRAME.x, REEF_FRAME.y, REEF_FRAME.w, REEF_FRAME.h, 14);
  ctx.clip();
  ctx.translate(shake.x, shake.y);

  for (let y = 0; y < maze.h; y++)
    for (let x = 0; x < maze.w; x++)
      if (!isWall(maze, x, y)) drawWaterCell(ctx, game, geo, x, y, now);
  for (const [k, dir] of maze.currents) {
    const [x, y] = k.split(',').map(Number);
    drawCurrentArrows(ctx, geo, x, y, dir, now, game.tideHigh);
  }
  for (const [k, decor] of maze.decor) {
    const [x, y] = k.split(',').map(Number);
    drawDecor(ctx, geo, x, y, decor, now);
  }
  for (const pool of maze.whirlpools) drawWhirlpool(ctx, geo, pool, now);
  for (let y = 0; y < maze.h; y++)
    for (let x = 0; x < maze.w; x++)
      if (isWall(maze, x, y)) drawCoralWall(ctx, maze, geo, x, y, now);

  // Harbour flag at the start.
  const home = cellCentrePx(geo, maze.start.x, maze.start.y);
  ctx.strokeStyle = '#f7e8c3';
  ctx.lineWidth = Math.max(2, tile * 0.06);
  ctx.beginPath(); ctx.moveTo(home.x - tile * 0.3, home.y + tile * 0.34);
  ctx.lineTo(home.x - tile * 0.3, home.y - tile * 0.42); ctx.stroke();
  ctx.fillStyle = '#2ee6a8';
  ctx.beginPath();
  ctx.moveTo(home.x - tile * 0.3, home.y - tile * 0.42);
  ctx.lineTo(home.x + tile * 0.08, home.y - tile * 0.30);
  ctx.lineTo(home.x - tile * 0.3, home.y - tile * 0.18);
  ctx.closePath(); ctx.fill();

  drawVaultDoorAndChest(ctx, game, geo, now);

  // Fog of war: uncharted water is a dim silhouette, charted water is bright.
  for (let y = 0; y < maze.h; y++) {
    for (let x = 0; x < maze.w; x++) {
      if (game.chart.inked.has(cellKey(x, y))) continue;
      const px = geo.originX + x * tile, py = geo.originY + y * tile;
      ctx.fillStyle = 'rgba(4,26,40,0.62)';
      ctx.fillRect(px, py, tile + 1, tile + 1);
    }
  }
  // Mist banks drifting over the uncharted deep.
  ctx.fillStyle = 'rgba(190,230,245,0.05)';
  for (let i = 0; i < 7; i++) {
    const mx = REEF_FRAME.x + ((i * 173 + now * (6 + i * 2)) % (REEF_FRAME.w + 240)) - 120;
    const my = REEF_FRAME.y + 60 + ((i * 211) % (REEF_FRAME.h - 120));
    ctx.beginPath();
    ctx.ellipse(mx, my, 130, 30, 0, 0, 6.29);
    ctx.fill();
  }

  // Bells, gate and key are drawn after fog: their beacons stay findable.
  // Tide bells with labels; uncharted bells still glimmer through fog.
  for (const bell of maze.bells) {
    const c = cellCentrePx(geo, bell.x, bell.y);
    if (bell.rung) {
      ctx.globalAlpha = 0.55;
      drawTideBell(ctx, c.x, c.y, tile * 0.30, 0, now);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#2ee6a8';
      ctx.lineWidth = Math.max(2.2, tile * 0.08);
      ctx.beginPath(); ctx.arc(c.x, c.y, tile * 0.46, 0, 6.29); ctx.stroke();
      ctx.fillStyle = '#2ee6a8';
      ctx.font = `900 ${Math.max(13, tile * 0.44)}px Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('✓', c.x, c.y - tile * 0.62);
    } else {
      drawTideBell(ctx, c.x, c.y, tile * 0.34, 1, now + bell.x);
      ctx.font = `900 ${Math.max(10, tile * 0.30)}px Georgia, serif`;
      const labelW = ctx.measureText('BELL').width + 10;
      ctx.fillStyle = 'rgba(90,50,0,0.85)';
      roundedRect(ctx, c.x - labelW / 2, c.y - tile * 0.86, labelW, Math.max(15, tile * 0.42), 6);
      ctx.fill();
      ctx.fillStyle = '#ffe9a8';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('BELL', c.x, c.y - tile * 0.86 + Math.max(15, tile * 0.42) / 2 + 1);
    }
  }
  drawExitGate(ctx, game, geo, now);
  drawCoralKey(ctx, game, geo, now);

  // Plotted course: dashed cream line from boat to destination flag.
  if (game.boat.path.length) {
    ctx.strokeStyle = '#fff3c4';
    ctx.lineWidth = Math.max(2.4, tile * 0.09);
    ctx.setLineDash([tile * 0.22, tile * 0.16]);
    ctx.lineDashOffset = -now * tile * 0.9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(geo.originX + game.boat.px * tile, geo.originY + game.boat.py * tile);
    if (game.boat.targetX !== null)
      ctx.lineTo(geo.originX + (game.boat.targetX + 0.5) * tile, geo.originY + (game.boat.targetY + 0.5) * tile);
    for (const step of game.boat.path) {
      const c = cellCentrePx(geo, step.x, step.y);
      ctx.lineTo(c.x, c.y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    const goal = game.boat.path[game.boat.path.length - 1];
    const gc = cellCentrePx(geo, goal.x, goal.y);
    ctx.fillStyle = '#ff5a5f';
    ctx.beginPath(); ctx.arc(gc.x, gc.y, tile * 0.13 + Math.sin(now * 6) * 1.6, 0, 6.29); ctx.fill();
    ctx.strokeStyle = '#fff3c4';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Sonar ring sweeping out from the ping.
  if (game.chart.sonarRing) {
    const age = now - game.chart.sonarRing.bornAt;
    if (age < 1.1) {
      const c = cellCentrePx(geo, game.chart.sonarRing.x, game.chart.sonarRing.y);
      for (let i = 0; i < 3; i++) {
        const r = Math.max(0, (age - i * 0.14)) * tile * 6.2;
        if (r <= 0) continue;
        ctx.strokeStyle = `rgba(120,240,255,${0.75 - i * 0.2 - age * 0.45})`;
        ctx.lineWidth = 3.5 - i;
        ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, 6.29); ctx.stroke();
      }
    }
  }

  // Plankton motes, bubbles, rings.
  ctx.fillStyle = 'rgba(200,245,255,0.5)';
  for (const mote of game.juice.ambient) {
    ctx.beginPath();
    ctx.arc(geo.originX + mote.x * tile, geo.originY + mote.y * tile,
      Math.max(1, mote.r * tile), 0, 6.29);
    ctx.fill();
  }
  for (const ring of game.juice.rings) {
    if (ring.born < 0) continue;
    const t = ring.born / ring.ttl;
    ctx.strokeStyle = ring.colour + (0.75 * (1 - t)) + ')';
    ctx.lineWidth = ring.width;
    ctx.beginPath();
    ctx.arc(geo.originX + ring.x * tile, geo.originY + ring.y * tile,
      ring.maxR * tile * (0.25 + t * 0.75), 0, 6.29);
    ctx.stroke();
  }
  for (const p of game.juice.particles) {
    const t = p.life / p.ttl;
    ctx.globalAlpha = 1 - t * t;
    ctx.fillStyle = p.colour;
    ctx.beginPath();
    ctx.arc(geo.originX + p.x * tile, geo.originY + p.y * tile,
      Math.max(1.2, p.r * tile), 0, 6.29);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  for (const crab of game.crabs)
    drawCrab(ctx, geo.originX + crab.px * tile, geo.originY + crab.py * tile, tile, crab.phase, now);
  const boatPx = geo.originX + game.boat.px * tile;
  const boatPy = geo.originY + game.boat.py * tile;
  ctx.strokeStyle = 'rgba(255,243,196,0.9)';
  ctx.lineWidth = Math.max(2, tile * 0.07);
  ctx.setLineDash([tile * 0.16, tile * 0.11]);
  ctx.lineDashOffset = -now * tile * 0.55;
  ctx.beginPath();
  ctx.arc(boatPx, boatPy, tile * (0.58 + Math.sin(now * 3.4) * 0.045), 0, 6.29);
  ctx.stroke();
  ctx.setLineDash([]);
  drawBoat(ctx, geo.originX + game.boat.px * tile, geo.originY + game.boat.py * tile,
    tile, game.boat.face, now, now < game.boat.invulnerableUntil);

  // Floating score text.
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const f of game.juice.floaters) {
    const t = f.life / f.ttl;
    ctx.globalAlpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
    ctx.font = `900 ${Math.max(15, f.size * tile)}px Georgia, serif`;
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(4,26,40,0.85)';
    const fx = geo.originX + f.x * tile, fy = geo.originY + f.y * tile;
    ctx.strokeText(f.text, fx, fy);
    ctx.fillStyle = f.colour;
    ctx.fillText(f.text, fx, fy);
    ctx.globalAlpha = 1;
  }

  if (game.juice.flashRed > 0) {
    ctx.fillStyle = `rgba(255,60,60,${game.juice.flashRed * 0.28})`;
    ctx.fillRect(REEF_FRAME.x, REEF_FRAME.y, REEF_FRAME.w, REEF_FRAME.h);
  }
  // Vignette to seat the reef in the deep.
  const vig = ctx.createRadialGradient(
    REEF_FRAME.x + REEF_FRAME.w / 2, REEF_FRAME.y + REEF_FRAME.h / 2, REEF_FRAME.h * 0.42,
    REEF_FRAME.x + REEF_FRAME.w / 2, REEF_FRAME.y + REEF_FRAME.h / 2, REEF_FRAME.h * 0.86);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(2,14,22,0.42)');
  ctx.fillStyle = vig;
  ctx.fillRect(REEF_FRAME.x, REEF_FRAME.y, REEF_FRAME.w, REEF_FRAME.h);
  ctx.restore();
  return geo;
}
