// Tidechart entry point: game state, sailing, crabs, currents, scoring,
// keyboard + mouse input, and the deterministic screenshot poses (?shot=).

import { bfsPath, cellKey, farthestCell, generateMaze, makeRng, openNeighbours, placeBells, placeCurrents } from './maze.js';
import { TideAudio } from './audio.js';
import { VIEW, mazeGeometry, renderFrame } from './render.js';

const LEVELS = [
  { cols: 21, rows: 15, crabs: 1, currents: 5, crabSpeed: 1.55 },
  { cols: 27, rows: 19, crabs: 2, currents: 8, crabSpeed: 1.85 },
  { cols: 33, rows: 23, crabs: 3, currents: 11, crabSpeed: 2.15 },
];
const SIGHT_RADIUS = 3.6;
const STEP_SECONDS = 0.13;

const params = new URLSearchParams(window.location.search);
const baseSeed = Number.parseInt(params.get('seed') || '7', 10) || 7;
const shotMode = params.get('shot');

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const audio = new TideAudio();

const state = {
  screen: 'title',
  level: 1,
  maze: null,
  start: { x: 0, y: 0 },
  exit: { x: 0, y: 0 },
  bells: [],
  bellsCollected: 0,
  currents: [],
  crabs: [],
  player: { x: 0, y: 0 },
  playerCell: { x: 0, y: 0 },
  explored: new Set(),
  sightRadius: SIGHT_RADIUS,
  route: [],
  moveQueue: [],
  moving: null,
  heldDirs: [],
  elapsed: 0,
  penalty: 0,
  steps: 0,
  score: 0,
  hearts: 3,
  bestTime: readBestTime(),
  message: '',
  messageUntil: 0,
  invulnerableUntil: 0,
  currentCooldownUntil: 0,
  particles: [],
  audioMuted: false,
  finishedAt: 0,
};

function readBestTime() {
  try {
    const value = Number(window.localStorage.getItem('tidechart-best-time'));
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

function saveBestTime(seconds) {
  try {
    window.localStorage.setItem('tidechart-best-time', String(Math.round(seconds)));
  } catch {
    // Private browsing may refuse storage; the chart still counts.
  }
}

function showMessage(text, now, seconds = 2.4) {
  state.message = text;
  state.messageUntil = now + seconds * 1000;
}

function computeScore() {
  const bellPoints = (state.level - 1) * 3 * 250 + state.bellsCollected * 250;
  const depthPoints = (state.level - 1) * 600;
  const chartPoints = Math.floor(state.explored.size * 0.6);
  const timeCost = Math.floor(state.elapsed + state.penalty) * 2;
  state.score = Math.max(0, bellPoints + depthPoints + chartPoints + 1000 - state.steps - timeCost);
}

function revealAround(x, y, radius = SIGHT_RADIUS) {
  const r = Math.ceil(radius);
  for (let cy = y - r; cy <= y + r; cy++) {
    for (let cx = x - r; cx <= x + r; cx++) {
      if (!state.maze.at(cx, cy)) continue;
      if (Math.hypot(cx - x, cy - y) <= radius) state.explored.add(cellKey(cx, cy));
    }
  }
}

function spawnCrabs(levelConfig, seed) {
  const rng = makeRng(seed * 91 + 7);
  const crabs = [];
  let guard = 0;
  while (crabs.length < levelConfig.crabs && guard++ < 600) {
    const cell = state.maze.cells[Math.floor(rng() * state.maze.cells.length)];
    const farFromStart = Math.abs(cell.x - state.start.x) + Math.abs(cell.y - state.start.y) > 8;
    const farFromExit = Math.abs(cell.x - state.exit.x) + Math.abs(cell.y - state.exit.y) > 3;
    if (!farFromStart || !farFromExit) continue;
    crabs.push({
      x: cell.x,
      y: cell.y,
      cell: { x: cell.x, y: cell.y },
      target: null,
      progress: 0,
      speed: levelConfig.crabSpeed * (0.9 + rng() * 0.25),
      phase: rng() * Math.PI * 2,
      rng,
    });
  }
  return crabs;
}

function loadLevel(level, { keepRun = true } = {}) {
  const config = LEVELS[level - 1];
  const seed = baseSeed * 1000 + level * 137;
  state.level = level;
  state.maze = generateMaze(config.cols, config.rows, seed);
  state.start = { x: 0, y: config.rows - 1 };
  state.exit = farthestCell(state.maze, state.start);
  state.bells = placeBells(state.maze, state.start, state.exit, seed);
  state.bellsCollected = 0;
  state.currents = placeCurrents(state.maze, state.start, state.exit, state.bells, seed, config.currents);
  state.crabs = spawnCrabs(config, seed);
  state.player = { x: state.start.x, y: state.start.y };
  state.playerCell = { ...state.start };
  state.explored = new Set();
  state.route = [];
  state.moveQueue = [];
  state.moving = null;
  state.hearts = 3;
  state.invulnerableUntil = 0;
  if (!keepRun) {
    state.elapsed = 0;
    state.penalty = 0;
    state.steps = 0;
  }
  revealAround(state.start.x, state.start.y);
  computeScore();
}

function burstParticles(cellX, cellY, color, count = 16) {
  const geo = mazeGeometry(state.maze);
  const cx = geo.originX + (cellX + 0.5) * geo.cell;
  const cy = geo.originY + (cellY + 0.5) * geo.cell;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
    const speed = 26 + Math.random() * 70;
    state.particles.push({
      kind: i % 3 === 0 ? 'bubble' : 'spark',
      x: cx,
      y: cy,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 26,
      size: 2 + Math.random() * 3.4,
      color,
      life: 0.75,
      maxLife: 0.75,
    });
  }
}

function ambientBubbles(dt) {
  if (Math.random() < dt * 7) {
    const geo = mazeGeometry(state.maze);
    state.particles.push({
      kind: 'bubble',
      x: geo.originX + Math.random() * geo.width,
      y: geo.originY + geo.height - Math.random() * 40,
      vx: (Math.random() - 0.5) * 8,
      vy: -18 - Math.random() * 26,
      size: 1.6 + Math.random() * 3.2,
      color: '#cfeef0',
      life: 2.6,
      maxLife: 2.6,
    });
  }
}

function updateParticles(dt) {
  for (const particle of state.particles) {
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.life -= dt;
  }
  state.particles = state.particles.filter((particle) => particle.life > 0);
}

function tryQueueStep(dx, dy) {
  const from = state.moveQueue.length > 0
    ? state.moveQueue[state.moveQueue.length - 1]
    : state.moving
      ? state.moving.to
      : state.playerCell;
  const cell = state.maze.at(from.x, from.y);
  if (!cell) return false;
  const wall = dx === 1 ? 'e' : dx === -1 ? 'w' : dy === 1 ? 's' : 'n';
  if (cell.walls[wall]) return false;
  const next = state.maze.at(from.x + dx, from.y + dy);
  if (!next) return false;
  state.moveQueue.push({ x: next.x, y: next.y });
  return true;
}

function onEnterCell(cell, now) {
  state.playerCell = { x: cell.x, y: cell.y };
  state.steps += 1;
  revealAround(cell.x, cell.y);
  audio.splash();
  computeScore();

  const bell = state.bells.find((b) => !b.taken && b.x === cell.x && b.y === cell.y);
  if (bell) {
    bell.taken = true;
    state.bellsCollected += 1;
    burstParticles(cell.x, cell.y, '#f2c14e', 24);
    if (state.bellsCollected >= 3) {
      audio.gateOpen();
      showMessage('All 3 bells rung — the EXIT gate is open!', now, 3.2);
    } else {
      audio.bellDing(state.bellsCollected - 1);
      showMessage(`Tide bell rung! ${state.bellsCollected} of 3`, now);
    }
    computeScore();
  }

  if (cell.x === state.exit.x && cell.y === state.exit.y) {
    if (state.bellsCollected >= 3) {
      finishLevel(now);
      return;
    }
    showMessage(`Gate locked — ring ${3 - state.bellsCollected} more bell(s)`, now);
  }

  const current = state.currents.find((c) => c.x === cell.x && c.y === cell.y);
  if (current && now > state.currentCooldownUntil) {
    state.currentCooldownUntil = now + 900;
    if (tryQueueStep(current.dx, current.dy)) {
      audio.currentPush();
      showMessage('The current carries you!', now, 1.4);
    }
  }
}

function finishLevel(now) {
  burstParticles(state.exit.x, state.exit.y, '#ffe29a', 34);
  state.route = [];
  state.moveQueue = [];
  state.moving = null;
  if (state.level >= 3) {
    state.screen = 'win';
    const total = state.elapsed + state.penalty;
    if (!state.bestTime || total < state.bestTime) {
      state.bestTime = Math.round(total);
      saveBestTime(total);
    }
    audio.winFanfare();
  } else {
    state.screen = 'levelComplete';
    audio.levelComplete();
  }
  computeScore();
}

function crabCollision(now) {
  if (now < state.invulnerableUntil || state.screen !== 'playing') return;
  for (const crab of state.crabs) {
    const dist = Math.hypot(crab.x - state.player.x, crab.y - state.player.y);
    if (dist < 0.52) {
      state.hearts -= 1;
      state.penalty += 5;
      audio.crabHit();
      burstParticles(state.playerCell.x, state.playerCell.y, '#ff7a5c', 22);
      state.route = [];
      state.moveQueue = [];
      state.moving = null;
      if (state.hearts <= 0) {
        state.screen = 'gameOver';
        showMessage('The crabs win this tide…', now, 3);
      } else {
        state.player = { x: state.start.x, y: state.start.y };
        state.playerCell = { ...state.start };
        state.invulnerableUntil = now + 2200;
        revealAround(state.start.x, state.start.y);
        showMessage(`Crab attack! +5s penalty · hull ${state.hearts}/3`, now, 3);
      }
      computeScore();
      return;
    }
  }
}

function updatePlayer(dt, now) {
  if (!state.moving) {
    if (state.moveQueue.length === 0 && state.heldDirs.length > 0) {
      const dir = state.heldDirs[state.heldDirs.length - 1];
      tryQueueStep(dir.dx, dir.dy);
    }
    const next = state.moveQueue.shift();
    if (next) {
      state.moving = {
        from: { x: state.player.x, y: state.player.y },
        to: next,
        progress: 0,
      };
      if (state.route.length > 0) state.route = state.route.slice(1);
    }
  }
  if (state.moving) {
    state.moving.progress += dt / STEP_SECONDS;
    const t = Math.min(1, state.moving.progress);
    const eased = t * t * (3 - 2 * t);
    state.player.x = state.moving.from.x + (state.moving.to.x - state.moving.from.x) * eased;
    state.player.y = state.moving.from.y + (state.moving.to.y - state.moving.from.y) * eased;
    if (t >= 1) {
      const arrived = state.moving.to;
      state.moving = null;
      state.player.x = arrived.x;
      state.player.y = arrived.y;
      onEnterCell(arrived, now);
    }
  }
}

function updateCrabs(dt) {
  for (const crab of state.crabs) {
    if (!crab.target) {
      const options = openNeighbours(state.maze, crab.cell.x, crab.cell.y);
      if (options.length === 0) continue;
      // Crabs drift toward the boat when it is near, otherwise patrol.
      const nearPlayer = Math.hypot(state.playerCell.x - crab.cell.x, state.playerCell.y - crab.cell.y) <= 4;
      let chosen;
      if (nearPlayer && crab.rng() < 0.72) {
        const path = bfsPath(state.maze, crab.cell.x, crab.cell.y, state.playerCell.x, state.playerCell.y);
        chosen = path.length > 0 ? path[0] : options[Math.floor(crab.rng() * options.length)];
      } else {
        chosen = options[Math.floor(crab.rng() * options.length)];
      }
      crab.target = { x: chosen.x, y: chosen.y };
      crab.from = { x: crab.x, y: crab.y };
      crab.progress = 0;
    }
    crab.progress += dt * crab.speed;
    const t = Math.min(1, crab.progress);
    crab.x = crab.from.x + (crab.target.x - crab.from.x) * t;
    crab.y = crab.from.y + (crab.target.y - crab.from.y) * t;
    if (t >= 1) {
      crab.cell = { ...crab.target };
      crab.target = null;
    }
  }
}

// ---- Input: keyboard sailing, mouse course-plotting, touch taps. ----

const KEY_DIRS = {
  ArrowUp: { dx: 0, dy: -1 },
  ArrowDown: { dx: 0, dy: 1 },
  ArrowLeft: { dx: -1, dy: 0 },
  ArrowRight: { dx: 1, dy: 0 },
  KeyW: { dx: 0, dy: -1 },
  KeyS: { dx: 0, dy: 1 },
  KeyA: { dx: -1, dy: 0 },
  KeyD: { dx: 1, dy: 0 },
};

function startRun() {
  audio.ensureStarted();
  loadLevel(1, { keepRun: false });
  state.screen = 'playing';
  showMessage('Ring 3 tide bells to open the EXIT gate', performance.now(), 3);
}

function advanceScreen() {
  audio.ensureStarted();
  if (state.screen === 'title' || state.screen === 'win') startRun();
  else if (state.screen === 'levelComplete') {
    loadLevel(state.level + 1, { keepRun: true });
    state.screen = 'playing';
    showMessage(`Depth ${state.level} — ring 3 more bells`, performance.now(), 3);
  } else if (state.screen === 'gameOver') {
    const level = state.level;
    loadLevel(level, { keepRun: true });
    state.screen = 'playing';
    showMessage('Fresh hull. Mind the crabs!', performance.now(), 2.6);
  }
}

window.addEventListener('keydown', (event) => {
  const now = performance.now();
  if (KEY_DIRS[event.code]) {
    event.preventDefault();
    audio.ensureStarted();
    if (state.screen === 'playing') {
      const dir = KEY_DIRS[event.code];
      state.route = [];
      state.moveQueue = state.moving ? state.moveQueue.slice(0, 0) : state.moveQueue;
      if (!state.heldDirs.some((held) => held.dx === dir.dx && held.dy === dir.dy)) {
        state.heldDirs.push(dir);
      }
      if (!state.moving) tryQueueStep(dir.dx, dir.dy);
    }
    return;
  }
  if (event.code === 'Enter' || event.code === 'Space') {
    event.preventDefault();
    if (state.screen !== 'playing' && state.screen !== 'paused') advanceScreen();
  } else if (event.code === 'KeyP' || event.code === 'Escape') {
    if (state.screen === 'playing') state.screen = 'paused';
    else if (state.screen === 'paused') state.screen = 'playing';
  } else if (event.code === 'KeyM') {
    audio.ensureStarted();
    state.audioMuted = audio.toggleMute();
    showMessage(state.audioMuted ? 'Sound off' : 'Sound on', now, 1.4);
  } else if (event.code === 'KeyR') {
    if (state.screen === 'win' || state.screen === 'gameOver' || state.screen === 'playing' || state.screen === 'paused') {
      startRun();
    }
  }
});

window.addEventListener('keyup', (event) => {
  const dir = KEY_DIRS[event.code];
  if (!dir) return;
  state.heldDirs = state.heldDirs.filter((held) => !(held.dx === dir.dx && held.dy === dir.dy));
});

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * VIEW.width,
    y: ((event.clientY - rect.top) / rect.height) * VIEW.height,
  };
}

function plotCourseTo(point, now) {
  const geo = mazeGeometry(state.maze);
  const cellX = Math.floor((point.x - geo.originX) / geo.cell);
  const cellY = Math.floor((point.y - geo.originY) / geo.cell);
  if (!state.maze.at(cellX, cellY)) return;
  const origin = state.moving ? state.moving.to : state.playerCell;
  const path = bfsPath(state.maze, origin.x, origin.y, cellX, cellY);
  if (path.length === 0) return;
  state.route = path.slice();
  state.moveQueue = path.slice();
  showMessage(`Course plotted — ${path.length} channels`, now, 1.6);
}

canvas.addEventListener('pointerdown', (event) => {
  audio.ensureStarted();
  const now = performance.now();
  if (state.screen !== 'playing') {
    advanceScreen();
    return;
  }
  plotCourseTo(canvasPoint(event), now);
});

// ---- Deterministic screenshot poses. Each pose builds a real mid-run state
// with the same generator the game uses, so screenshots are honest renders.

function chartAlongPath(path, radius = SIGHT_RADIUS) {
  for (const cell of path) revealAround(cell.x, cell.y, radius);
}

function poseChartedReef({ level, bellsTaken, fractionToExit, elapsed, steps, hearts = 3 }) {
  loadLevel(level, { keepRun: false });
  state.elapsed = elapsed;
  state.steps = steps;
  state.hearts = hearts;
  const pathToExit = bfsPath(state.maze, state.start.x, state.start.y, state.exit.x, state.exit.y);
  const playerIndex = Math.max(1, Math.floor(pathToExit.length * fractionToExit));
  const playerCell = pathToExit[playerIndex] || state.start;
  chartAlongPath(pathToExit.slice(0, playerIndex + 1), 4.7);
  // The cartographer has scouted the bells and the gate: chart those pockets
  // too, so the cover shots show the goal and the way out.
  for (const bell of state.bells) revealAround(bell.x, bell.y, 2.6);
  revealAround(state.exit.x, state.exit.y, 2.8);
  state.bells.forEach((bell, index) => {
    bell.taken = index < bellsTaken;
  });
  state.bellsCollected = bellsTaken;
  state.player = { x: playerCell.x, y: playerCell.y };
  state.playerCell = { ...playerCell };
  revealAround(playerCell.x, playerCell.y);
  // Park a crab in charted water near the boat so it reads in the shot.
  if (state.crabs.length > 0) {
    const crabSpot = pathToExit[Math.min(pathToExit.length - 1, playerIndex + 4)] || playerCell;
    state.crabs[0].x = crabSpot.x;
    state.crabs[0].y = crabSpot.y;
    state.crabs[0].cell = { ...crabSpot };
    state.crabs[0].target = null;
    revealAround(crabSpot.x, crabSpot.y, 2.2);
  }
  // A plotted dashed course toward the next bell (or the open gate).
  const goal = state.bells.find((bell) => !bell.taken) || state.exit;
  state.route = bfsPath(state.maze, playerCell.x, playerCell.y, goal.x, goal.y);
  computeScore();
  return pathToExit;
}

function applyShotPose() {
  const now = performance.now();
  if (shotMode === 'title') {
    poseChartedReef({ level: 1, bellsTaken: 1, fractionToExit: 0.45, elapsed: 83, steps: 47 });
    state.screen = 'title';
  } else if (shotMode === 'play') {
    poseChartedReef({ level: 1, bellsTaken: 1, fractionToExit: 0.42, elapsed: 83, steps: 47 });
    state.screen = 'playing';
    showMessage('Tide bell rung! 1 of 3', now, 60);
    burstParticles(state.playerCell.x, state.playerCell.y, '#ffe29a', 10);
  } else if (shotMode === 'deep') {
    poseChartedReef({ level: 3, bellsTaken: 3, fractionToExit: 0.78, elapsed: 402, steps: 318, hearts: 2 });
    // Chart most of the deep reef for the late-game shot.
    for (const cell of state.maze.cells) {
      const scatter = Math.abs(Math.sin(cell.x * 127.1 + cell.y * 311.7) * 43758.5453) % 1;
      if (scatter > 0.05) state.explored.add(cellKey(cell.x, cell.y));
    }
    state.screen = 'playing';
    showMessage('All 3 bells rung — the EXIT gate is open!', now, 60);
  } else if (shotMode === 'win') {
    poseChartedReef({ level: 3, bellsTaken: 3, fractionToExit: 0.97, elapsed: 468, steps: 402 });
    for (const cell of state.maze.cells) state.explored.add(cellKey(cell.x, cell.y));
    state.player = { x: state.exit.x, y: state.exit.y };
    state.playerCell = { ...state.exit };
    state.route = [];
    state.bestTime = 468;
    computeScore();
    state.screen = 'win';
    burstParticles(state.exit.x, state.exit.y, '#ffe29a', 26);
  } else {
    loadLevel(1, { keepRun: false });
    state.screen = 'title';
  }
}

// ---- Main loop. In shot mode the clock is frozen so the pose is exact, but
// water, bells and crabs still animate for a lively single frame.

let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  if (state.screen === 'playing' && !shotMode) {
    state.elapsed += dt;
    updatePlayer(dt, now);
    updateCrabs(dt);
    crabCollision(now);
    ambientBubbles(dt);
    if (Math.floor(state.elapsed * 2) !== Math.floor((state.elapsed - dt) * 2)) computeScore();
  } else if (shotMode) {
    ambientBubbles(dt * 0.4);
  }
  updateParticles(dt);
  renderFrame(ctx, state, now);
  window.requestAnimationFrame(frame);
}

applyShotPose();
window.requestAnimationFrame(frame);
