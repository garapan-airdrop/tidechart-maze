// HUD, parchment chart panel (minimap + legend), and the title / depth-clear /
// victory screens. Big type and high contrast so a shrunk screenshot still reads.
import { cellKey, isWall } from './maze-generator.js';
import { chartedPercent, comboMultiplier, sonarCharge } from './fog-and-chart.js';
import { tideLabel } from './crabs-and-currents.js';
import { PALETTE, PANEL_FRAME, REEF_FRAME, VIEW, drawTideBell, drawCrab } from './renderer-reef.js';
import { isMuted } from './audio-synth.js';

export const TITLE_BUTTON = { x: 440, y: 588, w: 400, h: 72 };
export const AGAIN_BUTTON = { x: 440, y: 640, w: 400, h: 66 };
export const CONTINUE_BUTTON = { x: 470, y: 556, w: 340, h: 62 };

export function formatClock(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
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

function drawHeart(ctx, x, y, r, filled) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = filled ? '#ff5a5f' : 'rgba(255,255,255,0.16)';
  ctx.beginPath();
  ctx.moveTo(0, r * 0.85);
  ctx.bezierCurveTo(-r * 1.25, -r * 0.05, -r * 0.72, -r * 1.05, 0, -r * 0.42);
  ctx.bezierCurveTo(r * 0.72, -r * 1.05, r * 1.25, -r * 0.05, 0, r * 0.85);
  ctx.fill();
  if (filled) {
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.38, -r * 0.34, r * 0.2, r * 0.13, -0.6, 0, 6.29);
    ctx.fill();
  }
  ctx.restore();
}

function hudStat(ctx, x, label, value, colour = '#ffffff') {
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#8fd8e8';
  ctx.font = '700 13px Georgia, serif';
  ctx.fillText(label, x, 24);
  ctx.fillStyle = colour;
  ctx.font = '900 34px Georgia, serif';
  ctx.fillText(value, x, 58);
}

export function drawTopHud(ctx, game, now) {
  ctx.fillStyle = 'rgba(4,26,40,0.88)';
  ctx.fillRect(0, 0, VIEW.width, 66);
  ctx.fillStyle = '#c99b4a';
  ctx.fillRect(0, 66, VIEW.width, 3);
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.cream;
  ctx.font = '900 30px Georgia, serif';
  ctx.fillText('TIDECHART', 18, 36);
  ctx.fillStyle = '#8fd8e8';
  ctx.font = 'italic 700 15px Georgia, serif';
  ctx.fillText('Chart the Flooded Reef', 20, 58);

  hudStat(ctx, 252, 'DEPTH', `${game.depthIndex + 1} / 3`);
  hudStat(ctx, 372, 'TIME', formatClock(game.time), '#ffe9a8');
  hudStat(ctx, 500, 'STEPS', String(game.steps));
  hudStat(ctx, 612, 'SCORE', String(game.score), '#7bf1d3');

  // Tide bells rung, as three golden bells.
  ctx.fillStyle = '#8fd8e8';
  ctx.font = '700 13px Georgia, serif';
  ctx.fillText('TIDE BELLS', 748, 24);
  for (let i = 0; i < 3; i++) {
    const rung = i < game.bellsRung;
    ctx.globalAlpha = rung ? 1 : 0.28;
    drawTideBell(ctx, 772 + i * 40, 44, 15, rung ? 0.8 : 0, now + i);
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 30px Georgia, serif';
  ctx.fillText(`${game.bellsRung}/3`, 892, 56);

  ctx.fillStyle = '#8fd8e8';
  ctx.font = '700 13px Georgia, serif';
  ctx.fillText('HULL', 972, 24);
  for (let i = 0; i < 3; i++) drawHeart(ctx, 990 + i * 38, 44, 15, i < game.hull);

  // Tide pill: calm teal, amber warning, red high tide.
  const tide = game.tide.phase;
  const pillColour = tide === 'high' ? '#c0392b' : tide === 'warning' ? '#d98a00' : '#14707e';
  ctx.fillStyle = pillColour;
  roundedRect(ctx, 1108, 14, 128, 38, 19);
  ctx.fill();
  ctx.strokeStyle = PALETTE.cream;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 16px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(tideLabel(game), 1172, 39);
  ctx.fillStyle = '#8fd8e8';
  ctx.font = '700 12px Georgia, serif';
  ctx.textAlign = 'right';
  ctx.fillText(isMuted() ? 'sound off · M' : 'sound on · M', 1236, 62);
  ctx.textAlign = 'left';
}

// The parchment chart: inked water and walls, blank where you have not sailed.
function drawMinimap(ctx, game, x, y, w, now) {
  const maze = game.maze;
  const cell = Math.floor(Math.min(w / maze.w, 300 / maze.h));
  const mapW = cell * maze.w, mapH = cell * maze.h;
  const ox = x + (w - mapW) / 2, oy = y;
  ctx.fillStyle = '#e9d5a8';
  roundedRect(ctx, ox - 6, oy - 6, mapW + 12, mapH + 12, 10);
  ctx.fill();
  ctx.strokeStyle = '#a97e3f';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Compass rose under the blank parchment.
  ctx.save();
  ctx.translate(ox + mapW * 0.78, oy + mapH * 0.26);
  ctx.strokeStyle = 'rgba(140,100,50,0.4)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 6.283;
    const r = i % 2 ? 16 : 30;
    ctx.beginPath(); ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(140,100,50,0.65)';
  ctx.font = '900 15px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('N', 0, -36);
  ctx.restore();

  for (let cy = 0; cy < maze.h; cy++) {
    for (let cx = 0; cx < maze.w; cx++) {
      if (!game.chart.inked.has(cellKey(cx, cy))) continue;
      ctx.fillStyle = isWall(maze, cx, cy) ? '#9c5a33' : '#57b6c9';
      ctx.fillRect(ox + cx * cell, oy + cy * cell, cell, cell);
    }
  }
  // Dead-end X marks in red ink.
  ctx.strokeStyle = '#c0392b';
  ctx.lineWidth = Math.max(1.6, cell * 0.22);
  ctx.lineCap = 'round';
  for (const k of game.chart.deadEndsMarked) {
    const [cx, cy] = k.split(',').map(Number);
    const px = ox + (cx + 0.5) * cell, py = oy + (cy + 0.5) * cell, r = cell * 0.32;
    ctx.beginPath();
    ctx.moveTo(px - r, py - r); ctx.lineTo(px + r, py + r);
    ctx.moveTo(px + r, py - r); ctx.lineTo(px - r, py + r);
    ctx.stroke();
  }
  const dot = (cx, cy, colour, r, ring = false) => {
    const px = ox + (cx + 0.5) * cell, py = oy + (cy + 0.5) * cell;
    ctx.fillStyle = colour;
    ctx.beginPath(); ctx.arc(px, py, r, 0, 6.29); ctx.fill();
    if (ring) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(px, py, r + 3 + Math.sin(now * 5) * 1.4, 0, 6.29); ctx.stroke();
    }
  };
  for (const pool of maze.whirlpools) dot(pool.x, pool.y, '#1d6fb8', cell * 0.34, true);
  if (maze.key && !maze.key.taken) dot(maze.key.x, maze.key.y, '#e843c8', cell * 0.36, true);
  for (const bell of maze.bells) {
    if (bell.rung) dot(bell.x, bell.y, '#2e9e6b', cell * 0.3);
    else dot(bell.x, bell.y, '#e8a400', cell * 0.42, true);
  }
  for (const crab of game.crabs)
    if (game.chart.inked.has(cellKey(crab.cellX, crab.cellY)))
      dot(crab.cellX, crab.cellY, '#d63c2a', cell * 0.36);
  // EXIT marker, always charted by the beacon.
  const ex = ox + (maze.exit.x + 0.5) * cell, ey = oy + (maze.exit.y + 0.5) * cell;
  ctx.fillStyle = game.bellsRung >= 3 ? '#0b9e6e' : '#c0392b';
  ctx.beginPath(); ctx.arc(ex, ey, Math.max(9, cell * 0.62), 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#fff6e0';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${Math.max(11, cell * 0.8)}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('E', ex, ey + 1);
  // Boat arrow.
  const bx = ox + game.boat.px * cell, by = oy + game.boat.py * cell;
  ctx.save();
  ctx.translate(bx, by);
  ctx.rotate(game.boat.face);
  ctx.fillStyle = '#7a2d12';
  ctx.beginPath();
  ctx.moveTo(cell * 0.85, 0);
  ctx.lineTo(-cell * 0.55, cell * 0.5);
  ctx.lineTo(-cell * 0.55, -cell * 0.5);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#fff6e0';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();
  return mapH + 12;
}

function legendRow(ctx, x, y, drawIcon, text, colour = '#4a3319') {
  drawIcon(x + 14, y);
  ctx.fillStyle = colour;
  ctx.font = '700 17px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + 40, y + 1);
}

export function drawChartPanel(ctx, game, now) {
  const { x, y, w, h } = PANEL_FRAME;
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, '#f9edca');
  grad.addColorStop(1, '#eed9a8');
  ctx.fillStyle = grad;
  roundedRect(ctx, x, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = '#c99b4a';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // Parchment age spots.
  ctx.fillStyle = 'rgba(180,140,80,0.14)';
  for (let i = 0; i < 14; i++) {
    const sx = x + 24 + ((i * 97) % (w - 48));
    const sy = y + 30 + ((i * 151) % (h - 60));
    ctx.beginPath(); ctx.arc(sx, sy, 5 + (i % 4) * 3, 0, 6.29); ctx.fill();
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#4a3319';
  ctx.font = '900 30px Georgia, serif';
  ctx.fillText('THE CHART', x + w / 2, y + 40);
  const pct = chartedPercent(game.maze, game.chart);
  ctx.font = 'italic 700 16px Georgia, serif';
  ctx.fillStyle = '#7a5a2a';
  ctx.fillText(`fills in as you sail — ${pct}% charted`, x + w / 2, y + 64);
  // Charted progress bar.
  ctx.fillStyle = 'rgba(120,85,40,0.25)';
  roundedRect(ctx, x + 24, y + 74, w - 48, 12, 6);
  ctx.fill();
  ctx.fillStyle = '#1b9aaa';
  if (pct > 0) {
    roundedRect(ctx, x + 24, y + 74, (w - 48) * pct / 100, 12, 6);
    ctx.fill();
  }

  const mapH = drawMinimap(ctx, game, x + 18, y + 100, w - 36, now);
  let ly = y + 100 + mapH + 30;

  ctx.textAlign = 'left';
  ctx.fillStyle = '#4a3319';
  ctx.font = '900 20px Georgia, serif';
  ctx.fillText(game.bellsRung >= 3 ? 'Gate open — sail to EXIT!' : 'Ring 3 tide bells to open the gate', x + 22, ly);
  ly += 34;
  legendRow(ctx, x + 18, ly, (ix, iy) => drawTideBell(ctx, ix, iy, 12, 0.7, now),
    `Tide bell — ${game.bellsRung} of 3 rung`);
  ly += 32;
  legendRow(ctx, x + 18, ly, (ix, iy) => {
    ctx.fillStyle = game.bellsRung >= 3 ? '#0b9e6e' : '#c0392b';
    ctx.beginPath(); ctx.arc(ix, iy, 12, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '900 14px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('E', ix, iy + 1);
  }, game.bellsRung >= 3 ? 'Exit gate — OPEN' : `Exit gate — locked ${game.bellsRung}/3`);
  ly += 32;
  legendRow(ctx, x + 18, ly, (ix, iy) => drawCrab(ctx, ix, iy, 30, 0, now),
    'Reef crab — touch costs hull +5s');
  ly += 32;
  legendRow(ctx, x + 18, ly, (ix, iy) => {
    ctx.strokeStyle = '#14707e';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    for (const off of [-8, 4]) {
      ctx.beginPath();
      ctx.moveTo(ix + off - 5, iy - 9);
      ctx.lineTo(ix + off + 5, iy);
      ctx.lineTo(ix + off - 5, iy + 9);
      ctx.stroke();
    }
  }, 'Current — pushes your boat');
  ly += 32;
  legendRow(ctx, x + 18, ly, (ix, iy) => {
    ctx.strokeStyle = '#e843c8';
    ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.arc(ix - 6, iy, 6, 0, 6.29); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(ix, iy); ctx.lineTo(ix + 13, iy);
    ctx.moveTo(ix + 13, iy); ctx.lineTo(ix + 13, iy + 7);
    ctx.stroke();
  }, game.hasKey ? 'Coral key — held! Find the vault' : 'Coral key — opens the treasure vault');
  ly += 32;
  legendRow(ctx, x + 18, ly, (ix, iy) => {
    ctx.strokeStyle = '#1d6fb8';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(ix, iy, 10, now * 2 % 6.28, now * 2 % 6.28 + 4.4); ctx.stroke();
    ctx.beginPath(); ctx.arc(ix, iy, 5, -now * 3 % 6.28, -now * 3 % 6.28 + 4.4); ctx.stroke();
  }, 'Whirlpool — surfaces at its twin');
  ly += 40;

  // Sonar charge + charting combo.
  const charge = sonarCharge(game.chart, now);
  ctx.fillStyle = '#4a3319';
  ctx.font = '900 16px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('SONAR  [Space]', x + 22, ly);
  ctx.fillStyle = 'rgba(120,85,40,0.25)';
  roundedRect(ctx, x + 150, ly - 11, 128, 14, 7);
  ctx.fill();
  ctx.fillStyle = charge >= 1 ? '#1d9ec9' : '#7fb6c9';
  if (charge > 0) {
    roundedRect(ctx, x + 150, ly - 11, 128 * charge, 14, 7);
    ctx.fill();
  }
  if (charge >= 1) {
    ctx.fillStyle = '#0b6e8f';
    ctx.font = '900 14px Georgia, serif';
    ctx.fillText('READY', x + 284, ly + 1);
  }
  const mult = comboMultiplier(game.chart);
  if (mult > 1 || game.chart.combo > 4) {
    ctx.fillStyle = '#c0392b';
    ctx.font = '900 19px Georgia, serif';
    ctx.fillText(`CHARTING COMBO ×${mult}`, x + 22, ly + 30);
    ctx.fillStyle = '#7a5a2a';
    ctx.font = '700 14px Georgia, serif';
    ctx.fillText(`${game.chart.combo} fresh cells`, x + 252, ly + 30);
  }

  ctx.fillStyle = '#7a5a2a';
  ctx.font = '700 15px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('WASD / arrows sail · click water to plot', x + 22, y + h - 42);
  ctx.fillText('a course · Space sonar · P pause · R restart', x + 22, y + h - 20);
}

export function drawBanner(ctx, game, now) {
  if (!game.banner || now > game.banner.until) return;
  const fadeIn = Math.min(1, (game.banner.until - now) / 0.4);
  ctx.save();
  ctx.globalAlpha = Math.min(1, fadeIn + 0.2);
  ctx.font = '900 27px Georgia, serif';
  const w = ctx.measureText(game.banner.text).width + 52;
  const bx = REEF_FRAME.x + (REEF_FRAME.w - w) / 2;
  ctx.fillStyle = 'rgba(4,32,46,0.92)';
  roundedRect(ctx, bx, REEF_FRAME.y + 16, w, 52, 26);
  ctx.fill();
  ctx.strokeStyle = game.banner.colour || PALETTE.bellGold;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = PALETTE.cream;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(game.banner.text, REEF_FRAME.x + REEF_FRAME.w / 2, REEF_FRAME.y + 43);
  ctx.restore();
}

function parchmentCard(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(3,18,28,0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, '#fbf0d2');
  grad.addColorStop(1, '#f0dcab');
  ctx.fillStyle = grad;
  roundedRect(ctx, x, y, w, h, 22);
  ctx.fill();
  ctx.strokeStyle = '#c99b4a';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(169,126,63,0.55)';
  ctx.lineWidth = 1.4;
  roundedRect(ctx, x + 12, y + 12, w - 24, h - 24, 16);
  ctx.stroke();
}

function bigButton(ctx, rect, label, now, colour = '#e4572e') {
  const pulse = 1 + Math.sin(now * 3.4) * 0.012;
  ctx.save();
  ctx.translate(rect.x + rect.w / 2, rect.y + rect.h / 2);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = 'rgba(90,40,10,0.35)';
  roundedRect(ctx, -rect.w / 2, -rect.h / 2 + 6, rect.w, rect.h, rect.h / 2);
  ctx.fill();
  const grad = ctx.createLinearGradient(0, -rect.h / 2, 0, rect.h / 2);
  grad.addColorStop(0, colour);
  grad.addColorStop(1, '#b23a1d');
  ctx.fillStyle = grad;
  roundedRect(ctx, -rect.w / 2, -rect.h / 2, rect.w, rect.h, rect.h / 2);
  ctx.fill();
  ctx.strokeStyle = '#fff6e0';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  let fontSize = 30;
  ctx.font = `900 ${fontSize}px Georgia, serif`;
  while (ctx.measureText(label).width > rect.w - 44 && fontSize > 17) {
    fontSize -= 1;
    ctx.font = `900 ${fontSize}px Georgia, serif`;
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, 2);
  ctx.restore();
}

export function drawTitleScreen(ctx, game, now) {
  parchmentCard(ctx, 270, 96, 740, 596);
  for (let i = 0; i < 3; i++) drawTideBell(ctx, 560 + i * 80, 168, 30, 0.9, now + i * 0.7);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0a2e3d';
  ctx.font = '900 84px Georgia, serif';
  ctx.fillText('TIDECHART', 640, 268);
  ctx.fillStyle = '#c0392b';
  ctx.font = 'italic 900 32px Georgia, serif';
  ctx.fillText('Chart the Flooded Reef', 640, 312);
  ctx.fillStyle = '#4a3319';
  ctx.font = '700 21px Georgia, serif';
  ctx.fillText('You are the tide cartographer. Sail three flooded reef mazes,', 640, 356);
  ctx.fillText('ring the golden tide bells, and ink your chart as you go.', 640, 384);

  // Three-step tutorial with icons.
  const steps = [
    [(ix, iy) => drawTideBell(ctx, ix, iy, 20, 0.8, now), 'Ring 3 bells', 'in each depth'],
    [(ix, iy) => {
      ctx.fillStyle = '#0b9e6e';
      ctx.beginPath(); ctx.arc(ix, iy, 21, 0, 6.29); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = '900 24px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('E', ix, iy + 1);
    }, 'Open the EXIT gate', 'and sail out'],
    [(ix, iy) => drawCrab(ctx, ix, iy, 52, 0, now), 'Dodge reef crabs', 'currents push you'],
  ];
  steps.forEach(([icon, line1, line2], i) => {
    const cx = 430 + i * 210;
    icon(cx, 452);
    ctx.fillStyle = '#4a3319';
    ctx.font = '900 19px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(line1, cx, 502);
    ctx.font = '700 16px Georgia, serif';
    ctx.fillStyle = '#7a5a2a';
    ctx.fillText(line2, cx, 526);
  });
  ctx.fillStyle = '#4a3319';
  ctx.font = '700 18px Georgia, serif';
  ctx.fillText('WASD / arrows or click water to plot a course · Space = sonar ping', 640, 562);
  bigButton(ctx, TITLE_BUTTON, '▶  SET SAIL — ENTER', now);
}

export function drawDepthClear(ctx, game, now) {
  const stats = game.lastDepthStats;
  parchmentCard(ctx, 340, 150, 600, 470);
  ctx.textAlign = 'center';
  drawTideBell(ctx, 640, 222, 30, 1, now);
  ctx.fillStyle = '#0a2e3d';
  ctx.font = '900 44px Georgia, serif';
  ctx.fillText(`DEPTH ${stats.depth} CHARTED!`, 640, 300);
  ctx.fillStyle = '#7a5a2a';
  ctx.font = 'italic 700 20px Georgia, serif';
  ctx.fillText(game.depthIndex >= 2 ? 'The Deep Reef is yours.' : 'Deeper water awaits…', 640, 334);
  const rows = [
    ['Time', formatClock(stats.seconds)],
    ['Steps', String(stats.steps)],
    ['Charted', stats.charted + '%'],
    ['Depth bonus', '+' + stats.bonus],
    ['Score', String(game.score)],
  ];
  ctx.font = '700 23px Georgia, serif';
  rows.forEach(([label, value], i) => {
    const ry = 386 + i * 36;
    ctx.fillStyle = '#7a5a2a';
    ctx.textAlign = 'left';
    ctx.fillText(label, 470, ry);
    ctx.fillStyle = '#4a3319';
    ctx.font = '900 23px Georgia, serif';
    ctx.textAlign = 'right';
    ctx.fillText(value, 810, ry);
    ctx.font = '700 23px Georgia, serif';
  });
  bigButton(ctx, CONTINUE_BUTTON, game.depthIndex >= 2 ? '▶  SEE YOUR GRADE' : '▶  SAIL DEEPER', now, '#0b9e6e');
}

export function gradeForRun(game) {
  const perDepth = game.score / 3;
  if (perDepth >= 2850) return 'S';
  if (perDepth >= 2350) return 'A';
  if (perDepth >= 1800) return 'B';
  return 'C';
}

export function drawVictoryScreen(ctx, game, now) {
  parchmentCard(ctx, 300, 84, 680, 640);
  ctx.textAlign = 'center';
  for (let i = 0; i < 3; i++) drawTideBell(ctx, 560 + i * 80, 152, 27, 1, now + i);
  ctx.fillStyle = '#0a2e3d';
  ctx.font = '900 56px Georgia, serif';
  ctx.fillText('REEF CHARTED!', 640, 238);
  ctx.fillStyle = '#c0392b';
  ctx.font = 'italic 900 24px Georgia, serif';
  ctx.fillText('All three depths inked — master cartographer', 640, 276);

  // Grade medallion.
  const grade = gradeForRun(game);
  const medallion = ctx.createRadialGradient(622, 330, 8, 640, 348, 62);
  medallion.addColorStop(0, '#ffe08a');
  medallion.addColorStop(1, '#e08a00');
  ctx.fillStyle = medallion;
  ctx.beginPath(); ctx.arc(640, 348, 56, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#8a5200';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#5d3a00';
  ctx.font = '900 68px Georgia, serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(grade, 640, 352);
  ctx.textBaseline = 'alphabetic';

  const rows = [
    ['Total time', formatClock(game.time)],
    ['Total steps', String(game.steps)],
    ['Bells rung', '9 / 9'],
    ['Best charting combo', '×' + Math.min(5, 1 + Math.floor(game.bestCombo / 14)) + `  (${game.bestCombo} cells)`],
    ['Crab hits taken', String(game.crabHits)],
    ['FINAL SCORE', String(game.score)],
  ];
  rows.forEach(([label, value], i) => {
    const ry = 452 + i * 34;
    const last = i === rows.length - 1;
    ctx.fillStyle = last ? '#c0392b' : '#7a5a2a';
    ctx.font = (last ? '900' : '700') + ' 22px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, 440, ry);
    ctx.fillStyle = last ? '#c0392b' : '#4a3319';
    ctx.font = '900 24px Georgia, serif';
    ctx.textAlign = 'right';
    ctx.fillText(value, 840, ry);
  });
  bigButton(ctx, AGAIN_BUTTON, '▶  CHART IT AGAIN — ENTER', now, '#0b9e6e');
}

export function drawPauseVeil(ctx) {
  ctx.fillStyle = 'rgba(3,18,28,0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = PALETTE.cream;
  ctx.font = '900 54px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('⏸  PAUSED', 640, 380);
  ctx.font = '700 22px Georgia, serif';
  ctx.fillStyle = '#8fd8e8';
  ctx.fillText('P or Esc to resume · R to restart the run', 640, 424);
}
