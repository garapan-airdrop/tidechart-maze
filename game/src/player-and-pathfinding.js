// The cartographer's boat: smooth cell-to-cell sailing, keyboard steering,
// and click-to-plot courses (BFS) drawn as a dashed line on the water.
import { cellKey, isWall, plotCourse } from './maze-generator.js';

export const BOAT_SPEED = 5.7; // cells per second

export function freshBoat(start) {
  return {
    px: start.x + 0.5, py: start.y + 0.5,   // position in cell coordinates
    cellX: start.x, cellY: start.y,          // last cell centre reached
    targetX: null, targetY: null,            // cell centre being sailed toward
    face: 0,                                  // heading angle for the sail
    path: [],                                 // remaining plotted course
    courseGoal: null,                         // final cell of the plotted course
    heldDir: null,                            // keyboard direction currently held
    queuedDir: null,                          // last tapped direction, for crisp turns
    invulnerableUntil: 0,
    whirlpoolCooldownUntil: 0,
  };
}

export function teleportBoat(boat, cell) {
  boat.px = cell.x + 0.5;
  boat.py = cell.y + 0.5;
  boat.cellX = cell.x;
  boat.cellY = cell.y;
  boat.targetX = boat.targetY = null;
  boat.path = [];
  boat.courseGoal = null;
}

// Plot a dashed course to a clicked cell. Returns the course length, or -1 if unreachable.
export function plotCourseTo(game, goal) {
  const from = { x: game.boat.cellX, y: game.boat.cellY };
  // A plotted course steers around whirlpools (they would teleport the boat
  // off-course); sailing into one by hand is still the player's choice.
  const avoidsWhirlpools = (x, y) =>
    game.canEnter(x, y) &&
    !game.maze.whirlpools.some((p) => p.x === x && p.y === y && !(goal.x === x && goal.y === y));
  const course = plotCourse(game.maze, from, goal, avoidsWhirlpools);
  if (!course) return -1;
  game.boat.path = course;
  game.boat.courseGoal = { x: goal.x, y: goal.y };
  game.boat.queuedDir = null;
  return course.length;
}

function tryStartLeg(game, dx, dy, hooks) {
  const boat = game.boat;
  const nx = boat.cellX + dx, ny = boat.cellY + dy;
  if (isWall(game.maze, nx, ny)) { hooks.onBump(); return false; }
  if (!game.canEnter(nx, ny)) { hooks.onBlockedCell(nx, ny); return false; }
  boat.targetX = nx;
  boat.targetY = ny;
  boat.face = Math.atan2(dy, dx);
  return true;
}

// Advance the boat. Keyboard steering wins over a plotted course; currents
// shove an idle boat downstream and speed or slow it along their channel.
export function sailBoat(game, dt, hooks) {
  const boat = game.boat;
  const maze = game.maze;

  if (boat.targetX === null) {
    let started = false;
    const steer = boat.heldDir || boat.queuedDir;
    if (steer) {
      boat.path = [];
      boat.courseGoal = null;
      started = tryStartLeg(game, steer[0], steer[1], hooks);
      if (started) boat.queuedDir = null;
      else if (boat.queuedDir && !boat.heldDir) boat.queuedDir = null;
    }
    if (!started && boat.path.length) {
      const next = boat.path[0];
      const dx = Math.sign(next.x - boat.cellX), dy = Math.sign(next.y - boat.cellY);
      if (Math.abs(next.x - boat.cellX) + Math.abs(next.y - boat.cellY) === 1 &&
          tryStartLeg(game, dx, dy, hooks)) {
        boat.path.shift();
        started = true;
      } else boat.path = [];
    }
    if (!started) {
      // Idle in a current: the tide takes the boat.
      const push = maze.currents.get(cellKey(boat.cellX, boat.cellY));
      if (push) tryStartLeg(game, push[0], push[1], { onBump() {}, onBlockedCell() {} });
    }
  }

  if (boat.targetX === null) return;
  const goalX = boat.targetX + 0.5, goalY = boat.targetY + 0.5;
  const dx = goalX - boat.px, dy = goalY - boat.py;
  const distLeft = Math.hypot(dx, dy);

  let speed = BOAT_SPEED;
  const current = maze.currents.get(cellKey(boat.cellX, boat.cellY));
  if (current) {
    const along = current[0] * Math.sign(dx) + current[1] * Math.sign(dy);
    const strength = game.tideHigh ? 0.85 : 0.45;
    if (along > 0) speed *= 1 + strength;
    else if (along < 0) speed *= 1 - strength * 0.62;
  }

  const step = speed * dt;
  if (step >= distLeft) {
    boat.px = goalX;
    boat.py = goalY;
    boat.cellX = boat.targetX;
    boat.cellY = boat.targetY;
    boat.targetX = boat.targetY = null;
    hooks.onEnterCell(boat.cellX, boat.cellY);
  } else {
    boat.px += (dx / distLeft) * step;
    boat.py += (dy / distLeft) * step;
  }
}

export const KEY_DIRECTIONS = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};
