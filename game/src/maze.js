// Tidechart maze generation: seeded recursive backtracker with loop removal,
// breadth-first routing for mouse navigation, and placement helpers for the
// tide bells, currents and crabs that populate each flooded reef.

export const DIRS = [
  { name: 'north', dx: 0, dy: -1, wall: 'n', opposite: 's' },
  { name: 'east', dx: 1, dy: 0, wall: 'e', opposite: 'w' },
  { name: 'south', dx: 0, dy: 1, wall: 's', opposite: 'n' },
  { name: 'west', dx: -1, dy: 0, wall: 'w', opposite: 'e' },
];

export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return function nextRandom() {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashCell(x, y, salt = 0) {
  let h = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(salt + 7, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function cellKey(x, y) {
  return `${x},${y}`;
}

export function generateMaze(cols, rows, seed) {
  const rng = makeRng(seed);
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, walls: { n: true, e: true, s: true, w: true }, visited: false });
    }
  }
  const at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows ? null : cells[y * cols + x]);

  // Recursive backtracker, written iteratively so deep reefs never overflow.
  const stack = [at(0, rows - 1)];
  stack[0].visited = true;
  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const options = DIRS
      .map((dir) => ({ dir, next: at(current.x + dir.dx, current.y + dir.dy) }))
      .filter((option) => option.next && !option.next.visited);
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const { dir, next } = options[Math.floor(rng() * options.length)];
    current.walls[dir.wall] = false;
    next.walls[dir.opposite] = false;
    next.visited = true;
    stack.push(next);
  }

  // Knock out a few interior walls so the reef has loops to escape crabs by,
  // instead of being one long corridor with a single correct answer.
  const loopCount = Math.floor(cols * rows * 0.07);
  for (let i = 0; i < loopCount; i++) {
    const cell = cells[Math.floor(rng() * cells.length)];
    const dir = DIRS[Math.floor(rng() * DIRS.length)];
    const next = at(cell.x + dir.dx, cell.y + dir.dy);
    if (next) {
      cell.walls[dir.wall] = false;
      next.walls[dir.opposite] = false;
    }
  }

  return { cols, rows, cells, at, seed };
}

export function openNeighbours(maze, x, y) {
  const cell = maze.at(x, y);
  if (!cell) return [];
  const result = [];
  for (const dir of DIRS) {
    if (!cell.walls[dir.wall]) {
      const next = maze.at(x + dir.dx, y + dir.dy);
      if (next) result.push({ x: next.x, y: next.y, dir });
    }
  }
  return result;
}

export function bfsDistances(maze, startX, startY) {
  const dist = new Map([[cellKey(startX, startY), 0]]);
  const queue = [{ x: startX, y: startY }];
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    const d = dist.get(cellKey(current.x, current.y));
    for (const next of openNeighbours(maze, current.x, current.y)) {
      const key = cellKey(next.x, next.y);
      if (!dist.has(key)) {
        dist.set(key, d + 1);
        queue.push(next);
      }
    }
  }
  return dist;
}

export function bfsPath(maze, startX, startY, goalX, goalY) {
  if (!maze.at(goalX, goalY)) return [];
  const cameFrom = new Map([[cellKey(startX, startY), null]]);
  const queue = [{ x: startX, y: startY }];
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    if (current.x === goalX && current.y === goalY) break;
    for (const next of openNeighbours(maze, current.x, current.y)) {
      const key = cellKey(next.x, next.y);
      if (!cameFrom.has(key)) {
        cameFrom.set(key, current);
        queue.push(next);
      }
    }
  }
  if (!cameFrom.has(cellKey(goalX, goalY))) return [];
  const path = [];
  let cursor = { x: goalX, y: goalY };
  while (cursor && !(cursor.x === startX && cursor.y === startY)) {
    path.push(cursor);
    cursor = cameFrom.get(cellKey(cursor.x, cursor.y));
  }
  return path.reverse();
}

export function placeBells(maze, start, exit, seed) {
  const rng = makeRng(seed * 31 + 17);
  const dist = bfsDistances(maze, start.x, start.y);
  const candidates = maze.cells
    .filter((cell) => !(cell.x === start.x && cell.y === start.y))
    .filter((cell) => !(cell.x === exit.x && cell.y === exit.y))
    .map((cell) => ({ x: cell.x, y: cell.y, d: dist.get(cellKey(cell.x, cell.y)) || 0, jitter: rng() }))
    .sort((a, b) => b.d + b.jitter * 6 - (a.d + a.jitter * 6));
  const bells = [];
  // Greedy spread: each next bell maximises its distance from the bells
  // already placed (plus a bonus for being far from harbour), so the three
  // bells pull the cartographer into different corners of the reef.
  const pool = candidates.filter((candidate) => candidate.d >= Math.floor(maze.cols * 0.45));
  while (bells.length < 3 && pool.length > 0) {
    let bestIndex = 0;
    let bestScore = -Infinity;
    pool.forEach((candidate, index) => {
      const nearestBell = bells.length === 0
        ? candidate.d
        : Math.min(...bells.map((bell) => Math.abs(bell.x - candidate.x) + Math.abs(bell.y - candidate.y)));
      const score = nearestBell * 2 + candidate.d * 0.55 + candidate.jitter * 4;
      if (score > bestScore) {
        bestScore = score;
        bestIndex = index;
      }
    });
    const [chosen] = pool.splice(bestIndex, 1);
    bells.push({ x: chosen.x, y: chosen.y, taken: false });
  }
  // Extremely defensive fallback: a tiny maze could starve the filter above.
  for (const candidate of candidates) {
    if (bells.length >= 3) break;
    if (!bells.some((bell) => bell.x === candidate.x && bell.y === candidate.y)) {
      bells.push({ x: candidate.x, y: candidate.y, taken: false });
    }
  }
  return bells;
}

export function placeCurrents(maze, start, exit, bells, seed, count) {
  const rng = makeRng(seed * 57 + 101);
  const blocked = new Set([cellKey(start.x, start.y), cellKey(exit.x, exit.y), ...bells.map((b) => cellKey(b.x, b.y))]);
  const currents = [];
  let guard = 0;
  while (currents.length < count && guard++ < 400) {
    const cell = maze.cells[Math.floor(rng() * maze.cells.length)];
    if (blocked.has(cellKey(cell.x, cell.y))) continue;
    const open = openNeighbours(maze, cell.x, cell.y);
    if (open.length < 2) continue;
    const chosen = open[Math.floor(rng() * open.length)];
    currents.push({ x: cell.x, y: cell.y, dx: chosen.dir.dx, dy: chosen.dir.dy });
    blocked.add(cellKey(cell.x, cell.y));
  }
  return currents;
}

export function farthestCell(maze, start) {
  const dist = bfsDistances(maze, start.x, start.y);
  let best = start;
  let bestDist = -1;
  for (const cell of maze.cells) {
    const d = dist.get(cellKey(cell.x, cell.y)) || 0;
    if (d > bestDist) {
      bestDist = d;
      best = { x: cell.x, y: cell.y };
    }
  }
  return best;
}
