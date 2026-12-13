// Tidechart — Chart the Flooded Reef. Game state, the main loop, input,
// and the rules that tie bells, gate, vault, whirlpools and crabs together.
import { DEPTH_PLANS, cellKey, generateReefMaze, isWall, makeSeededRandom } from './maze-generator.js';
import {
  SIGHT_RADIUS, comboMultiplier, chartedPercent, fireSonarPing,
  freshChart, inkAround, markDeadEndIfAny, tickCombo,
} from './fog-and-chart.js';
import { KEY_DIRECTIONS, freshBoat, plotCourseTo, sailBoat, teleportBoat } from './player-and-pathfinding.js';
import { crabTouchesBoat, freshTide, spawnCrabs, tickTide, updateCrabs } from './crabs-and-currents.js';
import {
  bellRingWave, burstBubbles, crabHitShake, floatingText, freshJuice,
  seedAmbientPlankton, tickJuice, victoryBubbleConfetti, wakeRipple,
} from './particles-and-juice.js';
import * as sfx from './audio-synth.js';
import { REEF_FRAME, VIEW, drawBackdrop, drawReef, mazeGeometry } from './renderer-reef.js';
import {
  AGAIN_BUTTON, CONTINUE_BUTTON, TITLE_BUTTON, drawBanner, drawChartPanel,
  drawDepthClear, drawPauseVeil, drawTitleScreen, drawTopHud, drawVictoryScreen,
} from './hud-and-screens.js';

const canvas = document.getElementById('reef');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');
const urlSeed = Number(new URLSearchParams(location.search).get('seed'));

const game = {
  screen: 'title', // title | play | depthclear | victory
  paused: false,
  seedBase: Number.isFinite(urlSeed) && urlSeed > 0 ? urlSeed : (Date.now() % 90000) + 1000,
  depthIndex: 0,
  maze: null, chart: null, boat: null, crabs: [], juice: freshJuice(),
  tide: null, tideHigh: false,
  bellsRung: 0, hasKey: false,
  time: 0, depthTime: 0, steps: 0, depthSteps: 0,
  score: 0, hull: 3, crabHits: 0, bestCombo: 0,
  banner: null, lastDepthStats: null, lastLockedAt: -9, lastComboMult: 1,
  canEnter: () => true,
};

function announce(text) { statusLine.textContent = text; }

function showBanner(text, seconds = 2.4, colour) {
  game.banner = { text, until: performance.now() / 1000 + seconds, colour };
  announce(text);
}

function refreshCanEnter() {
  const maze = game.maze;
  game.canEnter = (x, y) => {
    if (maze.door && !maze.door.open && x === maze.door.x && y === maze.door.y)
      return game.hasKey;
    return true;
  };
}

function beginDepth(index) {
  const plan = DEPTH_PLANS[index];
  game.depthIndex = index;
  game.maze = generateReefMaze(plan, game.seedBase + index * 7919);
  game.chart = freshChart();
  game.boat = freshBoat(game.maze.start);
  game.crabs = spawnCrabs(game.maze, plan.crabs, makeSeededRandom(game.seedBase * 31 + index));
  game.tide = freshTide(plan);
  game.tideHigh = false;
  game.bellsRung = 0;
  game.hasKey = false;
  game.depthTime = 0;
  game.depthSteps = 0;
  game.lastComboMult = 1;
  refreshCanEnter();
  seedAmbientPlankton(game.juice, game.maze);
  inkAround(game.maze, game.chart, game.maze.start.x, game.maze.start.y, SIGHT_RADIUS, null);
}

function startRun() {
  game.time = 0;
  game.steps = 0;
  game.score = 0;
  game.hull = 3;
  game.crabHits = 0;
  game.bestCombo = 0;
  game.paused = false;
  beginDepth(0);
  game.screen = 'play';
  showBanner('Depth 1 — Shallows: ring 3 tide bells!', 3);
  announce('Depth 1. Ring three tide bells to open the EXIT gate.');
}

function award(points, x, y, label, colour) {
  game.score += points;
  if (label) floatingText(game.juice, x, y - 0.4, label, colour);
}

function onEnterCell(x, y) {
  const maze = game.maze;
  const now = performance.now() / 1000;
  game.steps++;
  game.depthSteps++;
  wakeRipple(game.juice, x + 0.5, y + 0.5);
  inkAround(maze, game.chart, x, y, SIGHT_RADIUS, (points) => { game.score += points; });
  game.bestCombo = Math.max(game.bestCombo, game.chart.bestCombo);
  const mult = comboMultiplier(game.chart);
  if (mult > game.lastComboMult) {
    floatingText(game.juice, x + 0.5, y - 0.2, `COMBO ×${mult}`, '#ff8fa3', 0.62);
    game.lastComboMult = mult;
  } else if (mult < game.lastComboMult) game.lastComboMult = mult;
  markDeadEndIfAny(maze, game.chart, x, y, game.canEnter);
  sfx.playSailTick(game.chart.combo);

  if (maze.door && !maze.door.open && x === maze.door.x && y === maze.door.y) {
    maze.door.open = true;
    sfx.playGateOpen();
    showBanner('Vault door unlocked!', 2.2, '#ff6fd8');
    burstBubbles(game.juice, x + 0.5, y + 0.5, 18, '#ffb3ec');
  }
  for (const bell of maze.bells) {
    if (!bell.rung && bell.x === x && bell.y === y) {
      bell.rung = true;
      game.bellsRung++;
      sfx.playBellChime(game.bellsRung);
      bellRingWave(game.juice, x + 0.5, y + 0.5);
      burstBubbles(game.juice, x + 0.5, y + 0.5, 26, '#ffe08a');
      award(250, x + 0.5, y, '+250', '#ffe9a8');
      if (game.bellsRung >= 3) {
        sfx.playGateOpen();
        showBanner('All bells rung — the EXIT gate is OPEN!', 3.4, '#2ee6a8');
      } else {
        showBanner(`Tide bell rung! ${game.bellsRung} of 3`, 2.4);
      }
    }
  }
  if (maze.key && !maze.key.taken && maze.key.x === x && maze.key.y === y) {
    maze.key.taken = true;
    game.hasKey = true;
    refreshCanEnter();
    sfx.playKeyPickup();
    award(100, x + 0.5, y, '+100 KEY', '#ffb3ec');
    showBanner('Coral key found — seek the pink vault door', 2.6, '#ff6fd8');
  }
  if (maze.chest && !maze.chest.opened && maze.chest.x === x && maze.chest.y === y) {
    maze.chest.opened = true;
    sfx.playChestOpen();
    award(500, x + 0.5, y, '+500 TREASURE', '#ffe9a8');
    burstBubbles(game.juice, x + 0.5, y + 0.5, 40, '#ffd166');
    showBanner('Treasure vault plundered! +500', 2.6);
  }
  const pool = maze.whirlpools.find((p) => p.x === x && p.y === y);
  if (pool && now > game.boat.whirlpoolCooldownUntil) {
    const twin = maze.whirlpools[pool.pair];
    game.boat.whirlpoolCooldownUntil = now + 2.5;
    sfx.playWhirlpool();
    burstBubbles(game.juice, x + 0.5, y + 0.5, 22, '#bff3ff');
    const courseGoal = game.boat.courseGoal;
    teleportBoat(game.boat, twin);
    if (courseGoal && !(courseGoal.x === twin.x && courseGoal.y === twin.y))
      plotCourseTo(game, courseGoal);
    burstBubbles(game.juice, twin.x + 0.5, twin.y + 0.5, 22, '#bff3ff');
    inkAround(maze, game.chart, twin.x, twin.y, SIGHT_RADIUS, null);
    showBanner('Whirlpool! You surface across the reef', 2, '#7bd8ff');
    return;
  }
  if (maze.exit.x === x && maze.exit.y === y) {
    if (game.bellsRung >= 3) clearDepth();
    else if (now - game.lastLockedAt > 2.5) {
      game.lastLockedAt = now;
      sfx.playLockedGate();
      showBanner(`Gate locked — ring ${3 - game.bellsRung} more bell${game.bellsRung === 2 ? '' : 's'}`, 2.4, '#ff8fa3');
    }
  }
}

function clearDepth() {
  const plan = DEPTH_PLANS[game.depthIndex];
  const charted = chartedPercent(game.maze, game.chart);
  const timeBonus = Math.max(0, Math.round((plan.parSeconds - game.depthTime) * 6));
  const bonus = 800 + timeBonus + charted * 4;
  game.score += bonus;
  game.lastDepthStats = {
    depth: game.depthIndex + 1,
    seconds: game.depthTime,
    steps: game.depthSteps,
    charted,
    bonus,
  };
  game.screen = 'depthclear';
  sfx.playDepthClear();
  burstBubbles(game.juice, game.maze.exit.x + 0.5, game.maze.exit.y + 0.5, 60, '#7bf1d3');
  announce(`Depth ${game.depthIndex + 1} charted. Bonus ${bonus}.`);
}

function continueAfterDepth() {
  if (game.depthIndex >= 2) {
    game.screen = 'victory';
    sfx.playVictoryFanfare();
    victoryBubbleConfetti(game.juice, game.maze);
    announce(`Reef charted! Final score ${game.score}.`);
  } else {
    beginDepth(game.depthIndex + 1);
    game.screen = 'play';
    const plan = DEPTH_PLANS[game.depthIndex];
    showBanner(`Depth ${game.depthIndex + 1} — ${plan.name}: ${plan.crabs} crabs patrol!`, 3);
  }
}

function crabHit(now) {
  game.hull--;
  game.crabHits++;
  game.time += 5;
  game.depthTime += 5;
  game.score = Math.max(0, game.score - 150);
  crabHitShake(game.juice);
  sfx.playCrabSnap();
  burstBubbles(game.juice, game.boat.px, game.boat.py, 24, '#ff8fa3');
  if (game.hull <= 0) {
    game.hull = 3;
    game.time += 15;
    game.depthTime += 15;
    showBanner('Hull breached! Towed to harbour, +20s total', 3.2, '#ff5a5f');
  } else {
    showBanner(`Crab snap! Hull ${game.hull}/3 — back to harbour, +5s`, 2.8, '#ff5a5f');
  }
  teleportBoat(game.boat, game.maze.start);
  game.boat.invulnerableUntil = now + 2.2;
  game.chart.combo = 0;
}

const sailHooks = {
  onEnterCell,
  onBump() { sfx.playBump(); },
  onBlockedCell(x, y) {
    const maze = game.maze;
    if (maze.door && x === maze.door.x && y === maze.door.y && !game.hasKey) {
      const now = performance.now() / 1000;
      if (now - game.lastLockedAt > 2.5) {
        game.lastLockedAt = now;
        sfx.playLockedGate();
        showBanner('Locked vault — find the pink coral key', 2.4, '#ff6fd8');
      }
    }
  },
};

function update(dt, now) {
  tickJuice(game.juice, dt, now);
  if (game.screen === 'title') {
    updateCrabs(game, dt, Math.random);
    return;
  }
  if (game.screen !== 'play' || game.paused) return;
  game.time += dt;
  game.depthTime += dt;
  tickCombo(game.chart, dt);
  const tideEvent = tickTide(game, dt);
  if (tideEvent === 'warning') {
    sfx.playTideWarning();
    showBanner('Tide rising — currents strengthen…', 2.6, '#ffb347');
  } else if (tideEvent === 'high') {
    showBanner('HIGH TIDE — crabs bold, currents fierce!', 2.6, '#ff8fa3');
  } else if (tideEvent === 'low') {
    showBanner('Tide falls — calm water again', 2, '#7bd8ff');
  }
  sailBoat(game, dt, sailHooks);
  updateCrabs(game, dt, Math.random);
  if (now > game.boat.invulnerableUntil && crabTouchesBoat(game)) crabHit(now);
}

function draw(now) {
  drawBackdrop(ctx, now);
  drawReef(ctx, game, now);
  drawTopHud(ctx, game, now);
  drawChartPanel(ctx, game, now);
  if (game.screen === 'play') drawBanner(ctx, game, now);
  if (game.screen === 'title') drawTitleScreen(ctx, game, now);
  else if (game.screen === 'depthclear') drawDepthClear(ctx, game, now);
  else if (game.screen === 'victory') drawVictoryScreen(ctx, game, now);
  else if (game.paused) drawPauseVeil(ctx);
}

let lastFrameAt = performance.now();
function frame() {
  requestAnimationFrame(frame);
  const nowMs = performance.now();
  const dt = Math.min(0.05, (nowMs - lastFrameAt) / 1000);
  lastFrameAt = nowMs;
  update(dt, nowMs / 1000);
  draw(nowMs / 1000);
}

// Letterbox the fixed 1280x800 stage into any window.
function fitStage() {
  const scale = Math.min(innerWidth / VIEW.width, innerHeight / VIEW.height);
  canvas.style.width = VIEW.width * scale + 'px';
  canvas.style.height = VIEW.height * scale + 'px';
  canvas.style.left = (innerWidth - VIEW.width * scale) / 2 + 'px';
  canvas.style.top = (innerHeight - VIEW.height * scale) / 2 + 'px';
  canvas.style.position = 'fixed';
}
addEventListener('resize', fitStage);
fitStage();

const heldKeys = new Set();
function refreshHeldDir() {
  const codes = [...heldKeys];
  game.boat.heldDir = codes.length ? KEY_DIRECTIONS[codes[codes.length - 1]] : null;
}

addEventListener('keydown', (event) => {
  sfx.wakeAudio();
  if (KEY_DIRECTIONS[event.code] || event.code === 'Space') event.preventDefault();
  if (event.repeat) return;
  if (game.screen === 'title') {
    if (event.code === 'Enter' || event.code === 'Space') startRun();
    return;
  }
  if (game.screen === 'depthclear') {
    if (event.code === 'Enter' || event.code === 'Space') continueAfterDepth();
    return;
  }
  if (game.screen === 'victory') {
    if (event.code === 'Enter' || event.code === 'Space') startRun();
    return;
  }
  if (KEY_DIRECTIONS[event.code]) {
    heldKeys.add(event.code);
    game.boat.queuedDir = KEY_DIRECTIONS[event.code];
    refreshHeldDir();
  } else if (event.code === 'Space') {
    const now = performance.now() / 1000;
    if (fireSonarPing(game.maze, game.chart, { x: game.boat.cellX, y: game.boat.cellY }, now)) {
      sfx.playSonarPing();
      showBanner('Sonar ping — chart updated', 1.4, '#7bd8ff');
    }
  } else if (event.code === 'KeyP' || event.code === 'Escape') {
    game.paused = !game.paused;
  } else if (event.code === 'KeyM') {
    showBanner(sfx.toggleMute() ? 'Sound off' : 'Sound on', 1.2);
  } else if (event.code === 'KeyR') {
    startRun();
  }
});
addEventListener('keyup', (event) => {
  heldKeys.delete(event.code);
  if (game.boat) refreshHeldDir();
});

function insideButton(point, rect) {
  return point.x >= rect.x && point.x <= rect.x + rect.w &&
         point.y >= rect.y && point.y <= rect.y + rect.h;
}

canvas.addEventListener('pointerdown', (event) => {
  sfx.wakeAudio();
  const rect = canvas.getBoundingClientRect();
  const point = {
    x: (event.clientX - rect.left) / rect.width * VIEW.width,
    y: (event.clientY - rect.top) / rect.height * VIEW.height,
  };
  if (game.screen === 'title') {
    if (insideButton(point, TITLE_BUTTON)) startRun();
    return;
  }
  if (game.screen === 'depthclear') {
    if (insideButton(point, CONTINUE_BUTTON)) continueAfterDepth();
    return;
  }
  if (game.screen === 'victory') {
    if (insideButton(point, AGAIN_BUTTON)) startRun();
    return;
  }
  if (game.paused) return;
  if (point.x < REEF_FRAME.x || point.x > REEF_FRAME.x + REEF_FRAME.w ||
      point.y < REEF_FRAME.y || point.y > REEF_FRAME.y + REEF_FRAME.h) return;
  const geo = mazeGeometry(game.maze);
  let goal = {
    x: Math.floor((point.x - geo.originX) / geo.tile),
    y: Math.floor((point.y - geo.originY) / geo.tile),
  };
  if (isWall(game.maze, goal.x, goal.y)) {
    // Clicking coral plots to the nearest open water beside it.
    const neighbours = [[1, 0], [-1, 0], [0, 1], [0, -1]]
      .map(([dx, dy]) => ({ x: goal.x + dx, y: goal.y + dy }))
      .filter((c) => !isWall(game.maze, c.x, c.y));
    if (!neighbours.length) return;
    goal = neighbours[0];
  }
  const courseLength = plotCourseTo(game, goal);
  if (courseLength < 0) showBanner('No open water leads there', 1.6, '#ff8fa3');
});

// Title backdrop: the first reef, fully inked, crabs already patrolling.
beginDepth(0);
inkAround(game.maze, game.chart, game.maze.start.x, game.maze.start.y, 6.5, null);
for (const bell of game.maze.bells) inkAround(game.maze, game.chart, bell.x, bell.y, 2.6, null);
inkAround(game.maze, game.chart, game.maze.exit.x, game.maze.exit.y, 2.6, null);
game.chart.combo = 0;
requestAnimationFrame(frame);

// Hooks for screenshot staging and automated smoke tests: they drive the
// same state the player drives, then the real renderer draws the frame.
window.__tidechart = {
  game,
  startRun,
  beginDepth,
  continueAfterDepth,
  plotTo(x, y) { return plotCourseTo(game, { x, y }); },
  teleport(x, y) {
    teleportBoat(game.boat, { x, y });
    inkAround(game.maze, game.chart, x, y, SIGHT_RADIUS, null);
  },
  inkPathTo(x, y) {
    const course = plotCourseTo(game, { x, y });
    if (course < 0) return course;
    for (const step of game.boat.path)
      inkAround(game.maze, game.chart, step.x, step.y, SIGHT_RADIUS, null);
    return course;
  },
  ringBell(index) {
    const bell = game.maze.bells[index];
    if (bell && !bell.rung) onEnterCell(bell.x, bell.y);
  },
  fireSonar() {
    return fireSonarPing(game.maze, game.chart,
      { x: game.boat.cellX, y: game.boat.cellY }, performance.now() / 1000);
  },
  banner(text, colour) { showBanner(text, 30, colour); },
  setTideHigh() { game.tide.phase = 'high'; game.tide.timer = 12; game.tideHigh = true; },
  cellKey,
};
