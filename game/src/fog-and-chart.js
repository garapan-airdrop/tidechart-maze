// Fog of war and the parchment chart: water you have sailed is inked in,
// sonar pings ink a wider circle, and charting streaks build a score combo.
import { cellKey, isWall, openNeighbours } from './maze-generator.js';

export const SIGHT_RADIUS = 2.7;
export const SONAR_RADIUS = 6.5;
export const SONAR_COOLDOWN = 8;

export function freshChart() {
  return {
    inked: new Set(),          // every cell (wall or water) revealed so far
    inkedWater: 0,             // open-water cells inked, for the % charted
    deadEndsMarked: new Set(), // visited dead ends get a red X on the chart
    combo: 0, comboTimer: 0, bestCombo: 0,
    sonarReadyAt: 0, sonarRing: null,
  };
}

export function comboMultiplier(chart) {
  return Math.min(5, 1 + Math.floor(chart.combo / 14));
}

export function chartedPercent(maze, chart) {
  return Math.round((chart.inkedWater / maze.openCells.length) * 100);
}

// Ink every cell within radius of (cx, cy). Returns how many water cells were new,
// which feeds the combo: charting fresh water in a streak multiplies score.
export function inkAround(maze, chart, cx, cy, radius, awardScore) {
  let freshWater = 0;
  const r = Math.ceil(radius);
  for (let y = cy - r; y <= cy + r; y++) {
    for (let x = cx - r; x <= cx + r; x++) {
      if (x < 0 || y < 0 || x >= maze.w || y >= maze.h) continue;
      if (Math.hypot(x - cx, y - cy) > radius) continue;
      const k = cellKey(x, y);
      if (chart.inked.has(k)) continue;
      chart.inked.add(k);
      if (!isWall(maze, x, y)) {
        chart.inkedWater++;
        freshWater++;
        if (awardScore) {
          chart.combo++;
          chart.comboTimer = 2.6;
          chart.bestCombo = Math.max(chart.bestCombo, chart.combo);
          awardScore(2 * comboMultiplier(chart));
        }
      }
    }
  }
  return freshWater;
}

// A visited dead end is marked with an X so the chart itself warns you off.
export function markDeadEndIfAny(maze, chart, x, y, canEnter) {
  const isSpecial = (maze.exit.x === x && maze.exit.y === y) ||
    maze.bells.some((b) => b.x === x && b.y === y);
  if (!isSpecial && openNeighbours(maze, x, y, canEnter).length === 1)
    chart.deadEndsMarked.add(cellKey(x, y));
}

export function tickCombo(chart, dt) {
  if (chart.comboTimer > 0) {
    chart.comboTimer -= dt;
    if (chart.comboTimer <= 0) chart.combo = 0;
  }
}

// Fire the sonar: inks a wide circle on the chart (no combo score) and
// leaves an expanding ring the renderer draws. Returns false while cooling down.
export function fireSonarPing(maze, chart, playerCell, nowSeconds) {
  if (nowSeconds < chart.sonarReadyAt) return false;
  chart.sonarReadyAt = nowSeconds + SONAR_COOLDOWN;
  chart.sonarRing = { x: playerCell.x, y: playerCell.y, bornAt: nowSeconds };
  inkAround(maze, chart, playerCell.x, playerCell.y, SONAR_RADIUS, null);
  return true;
}

export function sonarCharge(chart, nowSeconds) {
  const left = chart.sonarReadyAt - nowSeconds;
  return left <= 0 ? 1 : 1 - left / SONAR_COOLDOWN;
}
