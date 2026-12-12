// Tidechart rendering: every pixel is drawn with Canvas 2D paths. The reef is
// a deep-teal sea, parchment chart panel on the right, coral rock walls, gold
// tide bells and a pulsing exit gate. Fog of war dims charted water and hides
// water the cartographer has never seen.

import { cellKey, hashCell } from './maze.js';

export const VIEW = {
  width: 1280,
  height: 720,
  hudHeight: 66,
  mazeX: 22,
  mazeY: 82,
  mazeW: 876,
  mazeH: 616,
  panelX: 918,
  panelY: 82,
  panelW: 340,
  panelH: 616,
};

export const PALETTE = {
  deepSea: '#062a33',
  sea: '#0a3d47',
  waterBright: '#17707d',
  waterCharted: '#0d4a55',
  waterSand: '#c9b083',
  rock: '#24333a',
  rockLight: '#3b4f57',
  coral: '#ff7a5c',
  coralDark: '#d84f38',
  gold: '#f2c14e',
  goldLight: '#ffe29a',
  parchment: '#f3e5c3',
  parchmentDark: '#dcc491',
  ink: '#17323b',
  foam: '#cfeef0',
};

export function mazeGeometry(maze) {
  const cell = Math.floor(Math.min(VIEW.mazeW / maze.cols, VIEW.mazeH / maze.rows));
  const width = cell * maze.cols;
  const height = cell * maze.rows;
  return {
    cell,
    originX: VIEW.mazeX + Math.floor((VIEW.mazeW - width) / 2),
    originY: VIEW.mazeY + Math.floor((VIEW.mazeH - height) / 2),
    width,
    height,
  };
}

export function formatTime(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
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

function drawSeaBackdrop(ctx, now) {
  const gradient = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  gradient.addColorStop(0, '#0b4250');
  gradient.addColorStop(0.55, PALETTE.sea);
  gradient.addColorStop(1, PALETTE.deepSea);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  // Slow caustic arcs drifting under everything.
  ctx.save();
  ctx.globalAlpha = 0.1;
  ctx.strokeStyle = PALETTE.foam;
  ctx.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    const x = hashCell(i, 3, 41) * VIEW.width + Math.sin(now / 2600 + i) * 14;
    const y = hashCell(5, i, 42) * VIEW.height;
    const r = 26 + hashCell(i, i, 43) * 60;
    ctx.beginPath();
    ctx.arc(x, y, r, Math.PI * 0.15, Math.PI * 0.75);
    ctx.stroke();
  }
  ctx.restore();
}

function visibilityOf(state, x, y) {
  const dx = x - state.player.x;
  const dy = y - state.player.y;
  const dist = Math.hypot(dx, dy);
  if (dist <= state.sightRadius) return 'seen';
  if (state.explored.has(cellKey(x, y))) return 'charted';
  return 'hidden';
}

function drawWaterCells(ctx, state, geo, now) {
  const { maze } = state;
  for (const cell of maze.cells) {
    const vis = visibilityOf(state, cell.x, cell.y);
    const px = geo.originX + cell.x * geo.cell;
    const py = geo.originY + cell.y * geo.cell;
    const noise = hashCell(cell.x, cell.y, state.level * 13);
    if (vis === 'hidden') {
      ctx.fillStyle = noise > 0.5 ? '#07222b' : '#082630';
      ctx.fillRect(px, py, geo.cell, geo.cell);
      if (noise > 0.86) {
        ctx.fillStyle = 'rgba(207,238,240,0.10)';
        ctx.beginPath();
        ctx.arc(px + geo.cell * (0.25 + noise * 0.4), py + geo.cell * 0.55, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
      continue;
    }
    const base = vis === 'seen' ? PALETTE.waterBright : PALETTE.waterCharted;
    const cellGradient = ctx.createLinearGradient(px, py, px + geo.cell, py + geo.cell);
    cellGradient.addColorStop(0, base);
    cellGradient.addColorStop(1, vis === 'seen' ? '#0f5b68' : '#0a3d47');
    ctx.fillStyle = cellGradient;
    ctx.fillRect(px, py, geo.cell, geo.cell);
    // Sandy shallows speckled through the channels.
    if (noise > 0.62) {
      ctx.fillStyle = vis === 'seen' ? 'rgba(201,176,131,0.35)' : 'rgba(201,176,131,0.16)';
      ctx.beginPath();
      ctx.ellipse(
        px + geo.cell * (0.3 + noise * 0.35),
        py + geo.cell * (0.65 - noise * 0.25),
        geo.cell * 0.22,
        geo.cell * 0.1,
        noise * 2,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
    if (vis === 'seen') {
      const shimmer = 0.5 + 0.5 * Math.sin(now / 700 + (cell.x + cell.y) * 0.9);
      ctx.strokeStyle = `rgba(207,238,240,${0.05 + shimmer * 0.08})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(px + geo.cell * 0.18, py + geo.cell * (0.35 + noise * 0.3));
      ctx.quadraticCurveTo(
        px + geo.cell * 0.5,
        py + geo.cell * (0.28 + noise * 0.3),
        px + geo.cell * 0.82,
        py + geo.cell * (0.35 + noise * 0.3),
      );
      ctx.stroke();
    }
  }
}

function drawRockWalls(ctx, state, geo) {
  const { maze } = state;
  const wallWidth = Math.max(5, geo.cell * 0.2);
  ctx.lineCap = 'round';
  for (const cell of maze.cells) {
    const vis = visibilityOf(state, cell.x, cell.y);
    if (vis === 'hidden') continue;
    const px = geo.originX + cell.x * geo.cell;
    const py = geo.originY + cell.y * geo.cell;
    const segments = [];
    if (cell.walls.n) segments.push([px, py, px + geo.cell, py]);
    if (cell.walls.w) segments.push([px, py, px, py + geo.cell]);
    if (cell.y === maze.rows - 1 && cell.walls.s) segments.push([px, py + geo.cell, px + geo.cell, py + geo.cell]);
    if (cell.x === maze.cols - 1 && cell.walls.e) segments.push([px + geo.cell, py, px + geo.cell, py + geo.cell]);
    for (const [x1, y1, x2, y2] of segments) {
      ctx.strokeStyle = vis === 'seen' ? PALETTE.rock : '#1b2c33';
      ctx.lineWidth = wallWidth;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.strokeStyle = vis === 'seen' ? PALETTE.rockLight : '#2a3f47';
      ctx.lineWidth = Math.max(2, wallWidth * 0.42);
      ctx.beginPath();
      ctx.moveTo(x1, y1 - 1);
      ctx.lineTo(x2, y2 - 1);
      ctx.stroke();
    }
    // Coral polyps and seaweed clinging to charted rock.
    const noise = hashCell(cell.x, cell.y, 99 + state.level);
    if (noise > 0.72) {
      const cx = px + geo.cell * (0.15 + noise * 0.6);
      const cy = py + geo.cell * 0.14;
      ctx.fillStyle = vis === 'seen' ? PALETTE.coral : 'rgba(255,122,92,0.55)';
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(cx + (i - 1) * 4, cy + (i % 2) * 3, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (noise < 0.2) {
      const cx = px + geo.cell * 0.85;
      const cy = py + geo.cell * 0.9;
      ctx.strokeStyle = vis === 'seen' ? '#3f9e6e' : 'rgba(63,158,110,0.5)';
      ctx.lineWidth = 2;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(cx + i * 3, cy);
        ctx.quadraticCurveTo(cx + i * 5, cy - geo.cell * 0.22, cx + i * 2, cy - geo.cell * 0.38);
        ctx.stroke();
      }
    }
  }
}

function drawCurrents(ctx, state, geo, now) {
  for (const current of state.currents) {
    if (visibilityOf(state, current.x, current.y) === 'hidden') continue;
    const cx = geo.originX + (current.x + 0.5) * geo.cell;
    const cy = geo.originY + (current.y + 0.5) * geo.cell;
    const slide = ((now / 420) % 1) * geo.cell * 0.34 - geo.cell * 0.17;
    ctx.save();
    ctx.translate(cx + current.dx * slide, cy + current.dy * slide);
    ctx.rotate(Math.atan2(current.dy, current.dx));
    ctx.strokeStyle = 'rgba(140,230,240,0.9)';
    ctx.lineWidth = Math.max(2, geo.cell * 0.07);
    ctx.lineCap = 'round';
    for (const offset of [-geo.cell * 0.16, geo.cell * 0.1]) {
      ctx.beginPath();
      ctx.moveTo(offset - geo.cell * 0.12, -geo.cell * 0.16);
      ctx.lineTo(offset + geo.cell * 0.1, 0);
      ctx.lineTo(offset - geo.cell * 0.12, geo.cell * 0.16);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawRoute(ctx, state, geo) {
  if (!state.route || state.route.length === 0) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(255,226,154,0.95)';
  ctx.lineWidth = 3;
  ctx.setLineDash([7, 7]);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(geo.originX + (state.player.x + 0.5) * geo.cell, geo.originY + (state.player.y + 0.5) * geo.cell);
  for (const step of state.route) {
    ctx.lineTo(geo.originX + (step.x + 0.5) * geo.cell, geo.originY + (step.y + 0.5) * geo.cell);
  }
  ctx.stroke();
  const goal = state.route[state.route.length - 1];
  ctx.setLineDash([]);
  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath();
  ctx.arc(geo.originX + (goal.x + 0.5) * geo.cell, geo.originY + (goal.y + 0.5) * geo.cell, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawBellIcon(ctx, cx, cy, size, glow = 0) {
  if (glow > 0) {
    const halo = ctx.createRadialGradient(cx, cy, 2, cx, cy, size * 2.1);
    halo.addColorStop(0, `rgba(242,193,78,${0.5 * glow})`);
    halo.addColorStop(1, 'rgba(242,193,78,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 2.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = PALETTE.gold;
  ctx.strokeStyle = '#9a6b14';
  ctx.lineWidth = Math.max(1.2, size * 0.09);
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.85);
  ctx.quadraticCurveTo(size * 0.62, -size * 0.7, size * 0.58, size * 0.25);
  ctx.lineTo(size * 0.78, size * 0.55);
  ctx.lineTo(-size * 0.78, size * 0.55);
  ctx.lineTo(-size * 0.58, size * 0.25);
  ctx.quadraticCurveTo(-size * 0.62, -size * 0.7, 0, -size * 0.85);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PALETTE.goldLight;
  ctx.beginPath();
  ctx.ellipse(-size * 0.22, -size * 0.25, size * 0.16, size * 0.34, 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#9a6b14';
  ctx.beginPath();
  ctx.arc(0, size * 0.78, size * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, -size * 0.95, size * 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBells(ctx, state, geo, now) {
  for (const bell of state.bells) {
    if (bell.taken) continue;
    if (visibilityOf(state, bell.x, bell.y) === 'hidden') continue;
    const cx = geo.originX + (bell.x + 0.5) * geo.cell;
    const bob = Math.sin(now / 480 + bell.x) * 2.5;
    const cy = geo.originY + (bell.y + 0.5) * geo.cell + bob;
    drawBellIcon(ctx, cx, cy, geo.cell * 0.34, 0.75 + 0.25 * Math.sin(now / 300));
    ctx.fillStyle = 'rgba(255,226,154,0.95)';
    ctx.font = `700 ${Math.max(9, geo.cell * 0.3)}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.fillText('BELL', cx, bell.y >= state.maze.rows - 1 ? cy - geo.cell * 0.55 : cy + geo.cell * 0.52);
  }
}

function drawExitGate(ctx, state, geo, now) {
  const { exit } = state;
  if (visibilityOf(state, exit.x, exit.y) === 'hidden') return;
  // Clamp the gate inside the basin so an edge exit never draws half-clipped.
  const cx = Math.max(
    geo.originX + geo.cell * 0.62,
    Math.min(geo.originX + geo.width - geo.cell * 0.62, geo.originX + (exit.x + 0.5) * geo.cell),
  );
  const cy = geo.originY + (exit.y + 0.5) * geo.cell;
  const open = state.bellsCollected >= 3;
  const pulse = 0.5 + 0.5 * Math.sin(now / 280);
  const radius = geo.cell * (0.42 + pulse * 0.05);

  const halo = ctx.createRadialGradient(cx, cy, 2, cx, cy, radius * 2.4);
  halo.addColorStop(0, open ? 'rgba(242,193,78,0.65)' : 'rgba(255,122,92,0.4)');
  halo.addColorStop(1, 'rgba(242,193,78,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 2.4, 0, Math.PI * 2);
  ctx.fill();

  // Coral pillars either side of the gate.
  for (const side of [-1, 1]) {
    ctx.fillStyle = PALETTE.coralDark;
    roundedRect(ctx, cx + side * radius - 4, cy - radius, 8, radius * 2, 4);
    ctx.fill();
    ctx.fillStyle = PALETTE.coral;
    ctx.beginPath();
    ctx.arc(cx + side * radius, cy - radius, 6, 0, Math.PI * 2);
    ctx.arc(cx + side * radius + side * 5, cy - radius + 8, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Swirling portal ring.
  ctx.strokeStyle = open ? PALETTE.gold : '#8a97a0';
  ctx.lineWidth = Math.max(3, geo.cell * 0.11);
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.78, now / 600, now / 600 + Math.PI * 1.55);
  ctx.stroke();
  ctx.strokeStyle = open ? PALETTE.goldLight : '#c3ced4';
  ctx.lineWidth = Math.max(2, geo.cell * 0.06);
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.52, -now / 450, -now / 450 + Math.PI * 1.3);
  ctx.stroke();
  if (!open) {
    ctx.fillStyle = '#5d6b73';
    roundedRect(ctx, cx - 8, cy - 2, 16, 14, 3);
    ctx.fill();
    ctx.strokeStyle = '#d7e1e6';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy - 3, 6, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = PALETTE.goldLight;
    ctx.beginPath();
    ctx.arc(cx, cy + 5, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.font = `800 ${Math.max(13, geo.cell * 0.4)}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(6,42,51,0.85)';
  const label = open ? 'EXIT' : `EXIT ${state.bellsCollected}/3`;
  const labelX = Math.max(geo.originX + 44, Math.min(geo.originX + geo.width - 44, cx));
  const labelY = exit.y === 0 ? cy + radius + 20 : cy - radius - 8;
  ctx.strokeText(label, labelX, labelY);
  ctx.fillStyle = open ? PALETTE.goldLight : '#ffd9cf';
  ctx.fillText(label, labelX, labelY);
}

export function drawCrab(ctx, cx, cy, size, now, phase = 0) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(0, size * 0.42, size * 0.85, size * 0.28, 0, 0, Math.PI * 2);
  ctx.fill();
  const wiggle = Math.sin(now / 130 + phase) * size * 0.08;
  ctx.strokeStyle = '#b23a24';
  ctx.lineWidth = Math.max(2, size * 0.13);
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(side * size * 0.55, size * (0.05 + i * 0.2));
      ctx.lineTo(side * size * 1.05, size * (0.3 + i * 0.24) + (i % 2 ? wiggle : -wiggle));
      ctx.stroke();
    }
    // Claw.
    ctx.fillStyle = '#e85d3d';
    ctx.beginPath();
    ctx.arc(side * size * 0.88, -size * 0.42 + wiggle * side, size * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.sea;
    ctx.beginPath();
    ctx.moveTo(side * size * 0.88, -size * 0.42 + wiggle * side);
    ctx.lineTo(side * size * 1.24, -size * 0.66 + wiggle * side);
    ctx.lineTo(side * size * 1.2, -size * 0.2 + wiggle * side);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#d84f38';
  ctx.beginPath();
  ctx.ellipse(0, 0, size * 0.72, size * 0.52, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f07a52';
  ctx.beginPath();
  ctx.ellipse(0, -size * 0.14, size * 0.52, size * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  for (const side of [-1, 1]) {
    ctx.strokeStyle = '#8f2c18';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(side * size * 0.22, -size * 0.42);
    ctx.lineTo(side * size * 0.28, -size * 0.72);
    ctx.stroke();
    ctx.fillStyle = '#fff6e8';
    ctx.beginPath();
    ctx.arc(side * size * 0.28, -size * 0.78, size * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.ink;
    ctx.beginPath();
    ctx.arc(side * size * 0.28, -size * 0.78, size * 0.08, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawCrabs(ctx, state, geo, now) {
  for (const crab of state.crabs) {
    if (visibilityOf(state, Math.round(crab.x), Math.round(crab.y)) === 'hidden') continue;
    drawCrab(
      ctx,
      geo.originX + (crab.x + 0.5) * geo.cell,
      geo.originY + (crab.y + 0.5) * geo.cell,
      geo.cell * 0.34,
      now,
      crab.phase,
    );
  }
}

function drawPlayerBoat(ctx, state, geo, now) {
  const cx = geo.originX + (state.player.x + 0.5) * geo.cell;
  const cy = geo.originY + (state.player.y + 0.5) * geo.cell;
  const size = geo.cell;
  const bob = Math.sin(now / 380) * 1.6;
  const blink = state.invulnerableUntil > now && Math.floor(now / 140) % 2 === 0;
  ctx.save();
  ctx.translate(cx, cy + bob);
  if (blink) ctx.globalAlpha = 0.45;
  // Wake and shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, size * 0.34, size * 0.42, size * 0.14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(207,238,240,0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, size * 0.3, size * (0.44 + 0.05 * Math.sin(now / 300)), size * 0.17, 0, 0.15, Math.PI - 0.15);
  ctx.stroke();
  // Hull.
  ctx.fillStyle = '#8a5a33';
  ctx.strokeStyle = '#5d3a1e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-size * 0.42, size * 0.08);
  ctx.lineTo(size * 0.42, size * 0.08);
  ctx.quadraticCurveTo(size * 0.3, size * 0.38, 0, size * 0.4);
  ctx.quadraticCurveTo(-size * 0.3, size * 0.38, -size * 0.42, size * 0.08);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#a9713f';
  ctx.fillRect(-size * 0.42, size * 0.02, size * 0.84, size * 0.09);
  // Mast and parchment sail with a coral compass rose.
  ctx.strokeStyle = '#5d3a1e';
  ctx.lineWidth = Math.max(2, size * 0.06);
  ctx.beginPath();
  ctx.moveTo(0, size * 0.12);
  ctx.lineTo(0, -size * 0.58);
  ctx.stroke();
  ctx.fillStyle = PALETTE.parchment;
  ctx.strokeStyle = PALETTE.parchmentDark;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(size * 0.04, -size * 0.56);
  ctx.quadraticCurveTo(size * 0.46, -size * 0.3, size * 0.05, -size * 0.02);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#e8dcc0';
  ctx.beginPath();
  ctx.moveTo(-size * 0.04, -size * 0.5);
  ctx.quadraticCurveTo(-size * 0.34, -size * 0.28, -size * 0.05, -size * 0.04);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.save();
  ctx.translate(size * 0.17, -size * 0.28);
  ctx.fillStyle = PALETTE.coralDark;
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.13);
    ctx.lineTo(size * 0.035, 0);
    ctx.lineTo(-size * 0.035, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  // Cartographer with a lantern-free brass compass (the bells are the light here).
  ctx.fillStyle = '#f0c297';
  ctx.beginPath();
  ctx.arc(-size * 0.2, -size * 0.12, size * 0.13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1d6f77';
  ctx.beginPath();
  ctx.arc(-size * 0.2, -size * 0.19, size * 0.14, Math.PI, 0);
  ctx.fill();
  ctx.fillRect(-size * 0.36, -size * 0.2, size * 0.32, size * 0.05);
  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath();
  ctx.arc(size * 0.3, -size * 0.02, size * 0.09, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawParticles(ctx, state) {
  for (const particle of state.particles) {
    const alpha = Math.max(0, particle.life / particle.maxLife);
    if (particle.kind === 'bubble') {
      ctx.strokeStyle = `rgba(207,238,240,${alpha * 0.8})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = particle.color;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
}

function drawHud(ctx, state) {
  ctx.fillStyle = 'rgba(4,32,40,0.88)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.hudHeight);
  ctx.fillStyle = PALETTE.gold;
  ctx.fillRect(0, VIEW.hudHeight - 3, VIEW.width, 3);
  ctx.textBaseline = 'middle';

  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.parchment;
  ctx.font = '800 25px Georgia, serif';
  ctx.fillText('TIDECHART', 22, 26);
  ctx.fillStyle = '#9fd3d8';
  ctx.font = '600 13px Georgia, serif';
  ctx.fillText('Chart the Flooded Reef', 23, 50);

  const stats = [
    { label: 'DEPTH', value: `${state.level} / 3` },
    { label: 'TIME', value: formatTime(state.elapsed + state.penalty) },
    { label: 'STEPS', value: String(state.steps) },
    { label: 'SCORE', value: String(state.score) },
  ];
  let x = 292;
  for (const stat of stats) {
    ctx.fillStyle = '#8fc3ca';
    ctx.font = '700 11px Verdana, sans-serif';
    ctx.fillText(stat.label, x, 18);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 27px "Courier New", monospace';
    ctx.fillText(stat.value, x, 44);
    x += stat.label === 'SCORE' ? 150 : 128;
  }

  // Bells collected, as icons rather than a bare fraction.
  ctx.fillStyle = '#8fc3ca';
  ctx.font = '700 11px Verdana, sans-serif';
  ctx.fillText('TIDE BELLS', 822, 18);
  for (let i = 0; i < 3; i++) {
    const cx = 846 + i * 42;
    if (i < state.bellsCollected) drawBellIcon(ctx, cx, 42, 15, 0.5);
    else {
      ctx.save();
      ctx.globalAlpha = 0.32;
      drawBellIcon(ctx, cx, 42, 15, 0);
      ctx.restore();
    }
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 22px "Courier New", monospace';
  ctx.fillText(`${state.bellsCollected}/3`, 968, 44);

  // Hearts.
  ctx.fillStyle = '#8fc3ca';
  ctx.font = '700 11px Verdana, sans-serif';
  ctx.fillText('HULL', 1046, 18);
  for (let i = 0; i < 3; i++) {
    const cx = 1064 + i * 38;
    const cy = 42;
    ctx.fillStyle = i < state.hearts ? PALETTE.coral : 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.moveTo(cx, cy + 12);
    ctx.bezierCurveTo(cx - 18, cy - 2, cx - 10, cy - 15, cx, cy - 6);
    ctx.bezierCurveTo(cx + 10, cy - 15, cx + 18, cy - 2, cx, cy + 12);
    ctx.fill();
  }
  ctx.fillStyle = '#9fd3d8';
  ctx.font = '600 12px Verdana, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(state.audioMuted ? 'sound off' : 'sound on', 1258, 18);
  ctx.textBaseline = 'alphabetic';
}

function drawMinimap(ctx, state, now) {
  const { maze } = state;
  const mapX = VIEW.panelX + 24;
  const mapY = VIEW.panelY + 74;
  const mapW = VIEW.panelW - 48;
  const mapH = 238;
  const cell = Math.min(mapW / maze.cols, mapH / maze.rows);
  const originX = mapX + (mapW - cell * maze.cols) / 2;
  const originY = mapY + (mapH - cell * maze.rows) / 2;

  ctx.fillStyle = '#e9d9ae';
  roundedRect(ctx, mapX - 8, mapY - 8, mapW + 16, mapH + 16, 10);
  ctx.fill();
  ctx.strokeStyle = '#b89b5e';
  ctx.lineWidth = 2;
  ctx.stroke();

  for (const cellData of maze.cells) {
    const px = originX + cellData.x * cell;
    const py = originY + cellData.y * cell;
    if (!state.explored.has(cellKey(cellData.x, cellData.y))) {
      ctx.fillStyle = hashCell(cellData.x, cellData.y, 7) > 0.5 ? '#e2d0a2' : '#eadbb4';
      ctx.fillRect(px, py, cell, cell);
      continue;
    }
    ctx.fillStyle = '#8fc7c9';
    ctx.fillRect(px, py, cell, cell);
    ctx.strokeStyle = '#33545e';
    ctx.lineWidth = Math.max(1.4, cell * 0.16);
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (cellData.walls.n) { ctx.moveTo(px, py); ctx.lineTo(px + cell, py); }
    if (cellData.walls.w) { ctx.moveTo(px, py); ctx.lineTo(px, py + cell); }
    if (cellData.y === maze.rows - 1 && cellData.walls.s) { ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); }
    if (cellData.x === maze.cols - 1 && cellData.walls.e) { ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); }
    ctx.stroke();
  }

  // Charted points of interest.
  for (const bell of state.bells) {
    if (bell.taken || !state.explored.has(cellKey(bell.x, bell.y))) continue;
    drawBellIcon(ctx, originX + (bell.x + 0.5) * cell, originY + (bell.y + 0.5) * cell, Math.max(6, cell * 0.42), 0.6);
  }
  if (state.explored.has(cellKey(state.exit.x, state.exit.y))) {
    const ex = originX + (state.exit.x + 0.5) * cell;
    const ey = originY + (state.exit.y + 0.5) * cell;
    ctx.fillStyle = state.bellsCollected >= 3 ? PALETTE.gold : PALETTE.coralDark;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ex, ey, Math.max(7, cell * 0.5), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${Math.max(9, cell * 0.55)}px Verdana, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('E', ex, ey + 0.5);
    ctx.textBaseline = 'alphabetic';
  }
  for (const crab of state.crabs) {
    if (!state.explored.has(cellKey(Math.round(crab.x), Math.round(crab.y)))) continue;
    ctx.fillStyle = '#d84f38';
    ctx.beginPath();
    ctx.arc(originX + (crab.x + 0.5) * cell, originY + (crab.y + 0.5) * cell, Math.max(3.5, cell * 0.3), 0, Math.PI * 2);
    ctx.fill();
  }
  // The cartographer's boat, pulsing so the eye finds it instantly.
  const px = originX + (state.player.x + 0.5) * cell;
  const py = originY + (state.player.y + 0.5) * cell;
  ctx.strokeStyle = PALETTE.coralDark;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(px, py, Math.max(8, cell * 0.62) + Math.sin(now / 300) * 1.6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = PALETTE.ink;
  ctx.beginPath();
  ctx.arc(px, py, Math.max(4.5, cell * 0.36), 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PALETTE.coralDark;
  ctx.beginPath();
  ctx.arc(px, py, Math.max(2.2, cell * 0.18), 0, Math.PI * 2);
  ctx.fill();
}

function drawSidePanel(ctx, state, now) {
  ctx.save();
  const gradient = ctx.createLinearGradient(VIEW.panelX, VIEW.panelY, VIEW.panelX, VIEW.panelY + VIEW.panelH);
  gradient.addColorStop(0, '#f6ead0');
  gradient.addColorStop(1, '#e7d3a4');
  ctx.fillStyle = gradient;
  roundedRect(ctx, VIEW.panelX, VIEW.panelY, VIEW.panelW, VIEW.panelH, 16);
  ctx.fill();
  ctx.strokeStyle = '#b89b5e';
  ctx.lineWidth = 3;
  ctx.stroke();
  // Parchment speckle.
  ctx.fillStyle = 'rgba(150,115,55,0.16)';
  for (let i = 0; i < 90; i++) {
    ctx.beginPath();
    ctx.arc(
      VIEW.panelX + hashCell(i, 1, 61) * VIEW.panelW,
      VIEW.panelY + hashCell(2, i, 62) * VIEW.panelH,
      1 + hashCell(i, i, 63) * 2,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }

  ctx.fillStyle = PALETTE.ink;
  ctx.textAlign = 'center';
  ctx.font = '800 24px Georgia, serif';
  ctx.fillText('THE CHART', VIEW.panelX + VIEW.panelW / 2, VIEW.panelY + 36);
  ctx.font = 'italic 600 14px Georgia, serif';
  ctx.fillStyle = '#5d6b52';
  const charted = Math.round((state.explored.size / state.maze.cells.length) * 100);
  ctx.fillText(`fills in as you sail — ${charted}% charted`, VIEW.panelX + VIEW.panelW / 2, VIEW.panelY + 58);

  drawMinimap(ctx, state, now);

  const textX = VIEW.panelX + 26;
  let y = VIEW.panelY + 362;
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.ink;
  ctx.font = '800 17px Georgia, serif';
  ctx.fillText(state.bellsCollected >= 3 ? 'The gate is open — sail out!' : 'Ring 3 tide bells to open the gate', textX, y);
  y += 30;
  ctx.font = '600 15px Verdana, sans-serif';
  const legend = [
    ['bell', `Tide bell  ${state.bellsCollected} of 3 rung`],
    ['exit', state.bellsCollected >= 3 ? 'Exit gate — OPEN' : 'Exit gate — locked'],
    ['crab', 'Reef crab — touch costs +5s'],
    ['current', 'Current — pushes your boat'],
  ];
  for (const [kind, label] of legend) {
    const iconX = textX + 14;
    const iconY = y - 5;
    if (kind === 'bell') drawBellIcon(ctx, iconX, iconY, 11, 0.4);
    if (kind === 'exit') {
      ctx.fillStyle = state.bellsCollected >= 3 ? PALETTE.gold : PALETTE.coralDark;
      ctx.beginPath();
      ctx.arc(iconX, iconY, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = '800 12px Verdana, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('E', iconX, iconY + 4);
      ctx.textAlign = 'left';
      ctx.font = '600 15px Verdana, sans-serif';
    }
    if (kind === 'crab') drawCrab(ctx, iconX, iconY + 2, 10, now, 1);
    if (kind === 'current') {
      ctx.strokeStyle = '#17707d';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      for (const offset of [-7, 3]) {
        ctx.beginPath();
        ctx.moveTo(iconX + offset - 4, iconY - 7);
        ctx.lineTo(iconX + offset + 4, iconY);
        ctx.lineTo(iconX + offset - 4, iconY + 7);
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#33484f';
    ctx.fillText(label, textX + 38, y);
    y += 29;
  }
  y += 8;
  ctx.strokeStyle = 'rgba(150,115,55,0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(textX, y - 18);
  ctx.lineTo(VIEW.panelX + VIEW.panelW - 26, y - 18);
  ctx.stroke();
  ctx.fillStyle = '#5d5340';
  ctx.font = '600 13.5px Verdana, sans-serif';
  ctx.fillText('WASD / arrows sail · click water to chart', textX, y + 4);
  ctx.fillText('a course · P pause · M mute · R restart', textX, y + 26);
  if (state.bestTime) {
    ctx.fillStyle = '#8a6a1f';
    ctx.font = '700 14px Verdana, sans-serif';
    ctx.fillText(`Best full chart: ${formatTime(state.bestTime)}`, textX, y + 52);
  }
  ctx.restore();
}

function drawMessage(ctx, state, now) {
  if (!state.message || state.messageUntil < now) return;
  ctx.save();
  ctx.font = '800 22px Georgia, serif';
  const width = ctx.measureText(state.message).width + 44;
  const x = (VIEW.mazeX + VIEW.mazeW / 2) - width / 2;
  const y = VIEW.mazeY + 16;
  ctx.fillStyle = 'rgba(4,32,40,0.88)';
  roundedRect(ctx, x, y, width, 42, 21);
  ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = PALETTE.goldLight;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(state.message, x + width / 2, y + 22);
  ctx.restore();
}

function drawOverlayCard(ctx, title, lines, footer) {
  ctx.save();
  ctx.fillStyle = 'rgba(3,24,31,0.62)';
  ctx.fillRect(0, VIEW.hudHeight, VIEW.width, VIEW.height - VIEW.hudHeight);
  const cardW = 620;
  const cardH = 118 + lines.length * 34 + 58;
  const cardX = (VIEW.width - cardW) / 2;
  const cardY = (VIEW.height - cardH) / 2 + 24;
  const gradient = ctx.createLinearGradient(cardX, cardY, cardX, cardY + cardH);
  gradient.addColorStop(0, '#f8edd3');
  gradient.addColorStop(1, '#e9d6a8');
  ctx.fillStyle = gradient;
  roundedRect(ctx, cardX, cardY, cardW, cardH, 20);
  ctx.fill();
  ctx.strokeStyle = '#b89b5e';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(150,115,55,0.45)';
  ctx.lineWidth = 1.5;
  roundedRect(ctx, cardX + 12, cardY + 12, cardW - 24, cardH - 24, 14);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.ink;
  ctx.font = '800 46px Georgia, serif';
  ctx.fillText(title, VIEW.width / 2, cardY + 68);
  ctx.fillStyle = PALETTE.coralDark;
  ctx.fillRect(VIEW.width / 2 - 90, cardY + 84, 180, 4);
  ctx.fillStyle = '#33484f';
  ctx.font = '600 19px Verdana, sans-serif';
  lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, cardY + 126 + i * 34));
  ctx.fillStyle = '#8a6a1f';
  ctx.font = '800 20px Georgia, serif';
  ctx.fillText(footer, VIEW.width / 2, cardY + cardH - 34);
  ctx.restore();
}

function drawTitle(ctx, state, now) {
  ctx.save();
  ctx.fillStyle = 'rgba(3,24,31,0.45)';
  ctx.fillRect(0, VIEW.hudHeight, VIEW.width, VIEW.height - VIEW.hudHeight);
  const cardW = 700;
  const cardH = 470;
  const cardX = (VIEW.width - cardW) / 2;
  const cardY = 138;
  const gradient = ctx.createLinearGradient(cardX, cardY, cardX, cardY + cardH);
  gradient.addColorStop(0, 'rgba(248,237,211,0.97)');
  gradient.addColorStop(1, 'rgba(233,214,168,0.97)');
  ctx.fillStyle = gradient;
  roundedRect(ctx, cardX, cardY, cardW, cardH, 22);
  ctx.fill();
  ctx.strokeStyle = '#b89b5e';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(150,115,55,0.45)';
  ctx.lineWidth = 1.5;
  roundedRect(ctx, cardX + 13, cardY + 13, cardW - 26, cardH - 26, 15);
  ctx.stroke();

  // Three bells crowning the title.
  for (let i = -1; i <= 1; i++) {
    drawBellIcon(ctx, VIEW.width / 2 + i * 76, cardY + 58 + Math.sin(now / 500 + i) * 3, 24, 0.7);
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.ink;
  ctx.font = '800 64px Georgia, serif';
  ctx.fillText('TIDECHART', VIEW.width / 2, cardY + 142);
  ctx.fillStyle = PALETTE.coralDark;
  ctx.font = 'italic 700 24px Georgia, serif';
  ctx.fillText('Chart the Flooded Reef', VIEW.width / 2, cardY + 178);
  ctx.fillStyle = '#33484f';
  ctx.font = '600 18px Verdana, sans-serif';
  const lines = [
    'You are the tide cartographer. Sail three flooded',
    'reef mazes, ring 3 golden tide bells in each to',
    'unlock the coral exit gate, and fill in your chart.',
    'Currents push you. Reef crabs send you back (+5s).',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, cardY + 220 + i * 28));
  ctx.font = '700 16px Verdana, sans-serif';
  ctx.fillStyle = '#5d5340';
  ctx.fillText('WASD / arrow keys sail   ·   click water to plot a course', VIEW.width / 2, cardY + 356);
  ctx.fillText('P pause   ·   M mute   ·   R restart', VIEW.width / 2, cardY + 382);
  if (state.bestTime) {
    ctx.fillStyle = '#8a6a1f';
    ctx.fillText(`Best full chart: ${formatTime(state.bestTime)}`, VIEW.width / 2, cardY + 410);
  }
  const pulse = 0.75 + 0.25 * Math.sin(now / 320);
  ctx.fillStyle = `rgba(216,79,56,${pulse})`;
  roundedRect(ctx, VIEW.width / 2 - 170, cardY + cardH - 62, 340, 46, 23);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 21px Georgia, serif';
  ctx.fillText('▶  SET SAIL — ENTER', VIEW.width / 2, cardY + cardH - 31);
  ctx.restore();
}

export function renderFrame(ctx, state, now) {
  drawSeaBackdrop(ctx, now);
  const geo = mazeGeometry(state.maze);

  // Frame the reef basin.
  ctx.save();
  ctx.fillStyle = 'rgba(3,24,31,0.55)';
  roundedRect(ctx, VIEW.mazeX - 6, VIEW.mazeY - 6, VIEW.mazeW + 12, VIEW.mazeH + 12, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(242,193,78,0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  roundedRect(ctx, geo.originX, geo.originY, geo.width, geo.height, 8);
  ctx.clip();
  drawWaterCells(ctx, state, geo, now);
  drawCurrents(ctx, state, geo, now);
  drawRoute(ctx, state, geo);
  drawRockWalls(ctx, state, geo);
  drawExitGate(ctx, state, geo, now);
  drawBells(ctx, state, geo, now);
  drawCrabs(ctx, state, geo, now);
  drawPlayerBoat(ctx, state, geo, now);
  drawParticles(ctx, state);
  ctx.restore();

  drawSidePanel(ctx, state, now);
  drawHud(ctx, state);
  drawMessage(ctx, state, now);

  if (state.screen === 'title') drawTitle(ctx, state, now);
  if (state.screen === 'paused') {
    drawOverlayCard(ctx, 'Paused', ['The tide waits for no one —', 'but it will wait for you.'], 'P or Esc to resume');
  }
  if (state.screen === 'levelComplete') {
    drawOverlayCard(
      ctx,
      `Depth ${state.level} Charted!`,
      [
        `Time ${formatTime(state.elapsed + state.penalty)}   ·   Steps ${state.steps}`,
        `Score ${state.score}   ·   Hull ${'♥'.repeat(state.hearts)}`,
        'Deeper water, bigger reef, faster crabs…',
      ],
      'ENTER to dive deeper',
    );
  }
  if (state.screen === 'gameOver') {
    drawOverlayCard(
      ctx,
      'Hull Breached!',
      ['The crabs have claimed this chart.', `Depth ${state.level} · Steps ${state.steps} · Score ${state.score}`],
      'ENTER to retry this depth',
    );
  }
  if (state.screen === 'win') {
    drawOverlayCard(
      ctx,
      'Reef Fully Charted!',
      [
        `Total time  ${formatTime(state.elapsed + state.penalty)}`,
        `Total steps  ${state.steps}      Score  ${state.score}`,
        state.bestTime ? `Best chart  ${formatTime(state.bestTime)}` : 'A chart worthy of the harbour wall.',
        'Every bell rung, every channel inked.',
      ],
      'R or ENTER to chart a new tide',
    );
  }
  return geo;
}
