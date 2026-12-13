// Reef crabs on patrol and the turning tide. Crabs wander the channels,
// favouring forward motion; high tide makes them bold and currents strong.
import { openNeighbours } from './maze-generator.js';

export const TIDE_HIGH_SECONDS = 12;
export const TIDE_WARNING_SECONDS = 4;

export function spawnCrabs(maze, count, rand) {
  const farWater = maze.openCells.filter(
    (c) => Math.abs(c.x - maze.start.x) + Math.abs(c.y - maze.start.y) > 9 &&
           !(c.x === maze.exit.x && c.y === maze.exit.y));
  const crabs = [];
  for (let i = 0; i < count; i++) {
    const cell = farWater[(rand() * farWater.length) | 0];
    crabs.push({
      px: cell.x + 0.5, py: cell.y + 0.5,
      cellX: cell.x, cellY: cell.y,
      targetX: null, targetY: null,
      prevX: -1, prevY: -1,
      pause: rand() * 0.8,
      phase: rand() * 6.28,
      speed: 1.55 + i * 0.22,
    });
  }
  return crabs;
}

export function updateCrabs(game, dt, rand) {
  const speedScale = game.tideHigh ? 1.35 : 1;
  for (const crab of game.crabs) {
    if (crab.targetX === null) {
      crab.pause -= dt;
      if (crab.pause > 0) continue;
      const options = openNeighbours(game.maze, crab.cellX, crab.cellY, game.canEnter)
        .filter((c) => !(c.x === game.maze.exit.x && c.y === game.maze.exit.y));
      if (!options.length) { crab.pause = 0.5; continue; }
      const forward = options.filter((c) => !(c.x === crab.prevX && c.y === crab.prevY));
      const pool = forward.length && rand() < 0.82 ? forward : options;
      const next = pool[(rand() * pool.length) | 0];
      crab.prevX = crab.cellX;
      crab.prevY = crab.cellY;
      crab.targetX = next.x;
      crab.targetY = next.y;
    }
    const goalX = crab.targetX + 0.5, goalY = crab.targetY + 0.5;
    const dx = goalX - crab.px, dy = goalY - crab.py;
    const distLeft = Math.hypot(dx, dy);
    const step = crab.speed * speedScale * dt;
    if (step >= distLeft) {
      crab.px = goalX; crab.py = goalY;
      crab.cellX = crab.targetX; crab.cellY = crab.targetY;
      crab.targetX = crab.targetY = null;
      crab.pause = 0.12 + rand() * 0.5;
    } else {
      crab.px += (dx / distLeft) * step;
      crab.py += (dy / distLeft) * step;
    }
  }
}

// True when a crab's claws reach the boat.
export function crabTouchesBoat(game) {
  return game.crabs.some(
    (crab) => Math.hypot(crab.px - game.boat.px, crab.py - game.boat.py) < 0.46);
}

// Tide clock: long low water, a short warning, then high tide.
// Returns 'warning' or 'high' or 'low' on the frame the phase changes.
export function freshTide(plan) {
  return { phase: 'low', timer: plan.tideLowSeconds, lowSeconds: plan.tideLowSeconds };
}

export function tickTide(game, dt) {
  const tide = game.tide;
  tide.timer -= dt;
  if (tide.timer > 0) return null;
  if (tide.phase === 'low') {
    tide.phase = 'warning';
    tide.timer = TIDE_WARNING_SECONDS;
    return 'warning';
  }
  if (tide.phase === 'warning') {
    tide.phase = 'high';
    tide.timer = TIDE_HIGH_SECONDS;
    game.tideHigh = true;
    return 'high';
  }
  tide.phase = 'low';
  tide.timer = tide.lowSeconds;
  game.tideHigh = false;
  return 'low';
}

export function tideLabel(game) {
  if (game.tide.phase === 'high') return 'HIGH TIDE';
  if (game.tide.phase === 'warning') return 'TIDE RISING…';
  return 'LOW TIDE';
}
