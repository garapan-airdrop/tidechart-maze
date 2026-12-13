// Seeded reef-maze generation: carved coral walls, tide bells, the EXIT gate,
// a locked treasure vault, whirlpools and one-way currents. Pure data, no drawing.

// Small deterministic PRNG so a seed always charts the same reef.
export function makeSeededRandom(seed) {
  let state = (seed >>> 0) || 1;
  return function nextRandom() {
    state ^= state << 13; state >>>= 0;
    state ^= state >> 17;
    state ^= state << 5; state >>>= 0;
    return state / 4294967296;
  };
}

export const DEPTH_PLANS = [
  { name: 'Shallows', cols: 21, rows: 15, crabs: 1, parSeconds: 150, tideLowSeconds: 40 },
  { name: 'Kelp Channels', cols: 27, rows: 19, crabs: 2, parSeconds: 215, tideLowSeconds: 34 },
  { name: 'The Deep Reef', cols: 33, rows: 23, crabs: 3, parSeconds: 285, tideLowSeconds: 28 },
];

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export const cellKey = (x, y) => x + ',' + y;

export function generateReefMaze(plan, seed) {
  const rand = makeSeededRandom(seed);
  const { cols: w, rows: h } = plan;
  const grid = new Uint8Array(w * h).fill(1); // 1 = coral wall, 0 = open water
  const at = (x, y) => y * w + x;

  // Recursive-backtracker carve over the odd-coordinate cells.
  const stack = [[1, 1]];
  grid[at(1, 1)] = 0;
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const options = DIRS
      .map(([dx, dy]) => [cx + dx * 2, cy + dy * 2, dx, dy])
      .filter(([nx, ny]) => nx > 0 && ny > 0 && nx < w - 1 && ny < h - 1 && grid[at(nx, ny)] === 1);
    if (!options.length) { stack.pop(); continue; }
    const [nx, ny, dx, dy] = options[(rand() * options.length) | 0];
    grid[at(cx + dx, cy + dy)] = 0;
    grid[at(nx, ny)] = 0;
    stack.push([nx, ny]);
  }
  // Braid a few loops so a wrong turn is a detour, not always a dead end.
  const braidCount = Math.floor(w * h / 42);
  for (let i = 0; i < braidCount; i++) {
    const x = 1 + ((rand() * (w - 2)) | 0);
    const y = 1 + ((rand() * (h - 2)) | 0);
    if (grid[at(x, y)] === 1 && ((grid[at(x - 1, y)] === 0 && grid[at(x + 1, y)] === 0) ||
        (grid[at(x, y - 1)] === 0 && grid[at(x, y + 1)] === 0))) grid[at(x, y)] = 0;
  }

  const maze = {
    w, h, grid, plan, seed,
    start: { x: 1, y: 1 },
    exit: null, bells: [], key: null, door: null, chest: null,
    whirlpools: [], currents: new Map(), decor: new Map(),
    openCells: [],
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++)
    if (grid[at(x, y)] === 0) maze.openCells.push({ x, y });

  const dist = bfsDistances(maze, maze.start, () => true);
  const farCells = maze.openCells
    .filter((c) => dist.get(cellKey(c.x, c.y)) > 6)
    .sort((a, b) => dist.get(cellKey(b.x, b.y)) - dist.get(cellKey(a.x, a.y)));

  // EXIT gate: the farthest water from harbour.
  maze.exit = farCells[0];
  const taken = new Set([cellKey(1, 1), cellKey(maze.exit.x, maze.exit.y)]);
  const spreadPick = (minGap) => {
    const shuffled = farCells.filter((c) => !taken.has(cellKey(c.x, c.y)));
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = (rand() * (i + 1)) | 0;
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const pick = shuffled.find((c) =>
      [...taken].every((k) => {
        const [tx, ty] = k.split(',').map(Number);
        return Math.abs(tx - c.x) + Math.abs(ty - c.y) >= minGap;
      })) || shuffled[0];
    taken.add(cellKey(pick.x, pick.y));
    return pick;
  };

  // Three tide bells, spread far apart so the chart must be explored.
  maze.bells = [spreadPick(9), spreadPick(9), spreadPick(8)]
    .map((c) => ({ x: c.x, y: c.y, rung: false }));
  // Coral key for the treasure vault.
  maze.key = { ...spreadPick(7), taken: false };

  // Treasure vault: a dead-end cell whose only neighbour becomes a locked door.
  const degree = (c) => DIRS.filter(([dx, dy]) => grid[at(c.x + dx, c.y + dy)] === 0).length;
  const deadEnds = maze.openCells.filter((c) =>
    degree(c) === 1 && !taken.has(cellKey(c.x, c.y)) && dist.get(cellKey(c.x, c.y)) > 8);
  for (const end of deadEnds) {
    const [dx, dy] = DIRS.find(([a, b]) => grid[at(end.x + a, end.y + b)] === 0);
    const doorCell = { x: end.x + dx, y: end.y + dy };
    if (degree(doorCell) === 2 && !taken.has(cellKey(doorCell.x, doorCell.y))) {
      maze.chest = { x: end.x, y: end.y, opened: false };
      maze.door = { ...doorCell, open: false };
      taken.add(cellKey(end.x, end.y));
      taken.add(cellKey(doorCell.x, doorCell.y));
      break;
    }
  }

  // A whirlpool pair: step in one, surface at the other. Pools only form on
  // cells whose removal keeps every other cell reachable — a pool on the one
  // corridor to the EXIT would teleport the boat away from its only route.
  const keepsReefConnected = (blocked) => {
    const seen = bfsDistances(maze, maze.start, (x, y) => !blocked.has(cellKey(x, y)));
    return maze.openCells.every((c) => blocked.has(cellKey(c.x, c.y)) || seen.has(cellKey(c.x, c.y)));
  };
  const poolCandidates = maze.openCells.filter((c) =>
    !taken.has(cellKey(c.x, c.y)) && dist.get(cellKey(c.x, c.y)) > 6);
  for (let i = poolCandidates.length - 1; i > 0; i--) {
    const j = (rand() * (i + 1)) | 0;
    [poolCandidates[i], poolCandidates[j]] = [poolCandidates[j], poolCandidates[i]];
  }
  const poolCells = [];
  for (const candidate of poolCandidates) {
    if (poolCells.length >= 2) break;
    const blocked = new Set([...poolCells, candidate].map((c) => cellKey(c.x, c.y)));
    const farFromOther = poolCells.every(
      (c) => Math.abs(c.x - candidate.x) + Math.abs(c.y - candidate.y) >= 9);
    if (farFromOther && keepsReefConnected(blocked)) poolCells.push(candidate);
  }
  if (poolCells.length === 2) {
    maze.whirlpools = [
      { ...poolCells[0], pair: 1 },
      { ...poolCells[1], pair: 0 },
    ];
    for (const c of poolCells) taken.add(cellKey(c.x, c.y));
  }

  // One-way currents on straight stretches of channel.
  let currentBudget = 4 + plan.crabs * 2;
  for (const c of maze.openCells) {
    if (currentBudget <= 0) break;
    if (taken.has(cellKey(c.x, c.y)) || rand() > 0.10) continue;
    const horiz = grid[at(c.x - 1, c.y)] === 0 && grid[at(c.x + 1, c.y)] === 0 && grid[at(c.x, c.y - 1)] === 1 && grid[at(c.x, c.y + 1)] === 1;
    const vert = grid[at(c.x, c.y - 1)] === 0 && grid[at(c.x, c.y + 1)] === 0 && grid[at(c.x - 1, c.y)] === 1 && grid[at(c.x + 1, c.y)] === 1;
    if (!horiz && !vert) continue;
    const dir = horiz ? (rand() < 0.5 ? [1, 0] : [-1, 0]) : (rand() < 0.5 ? [0, 1] : [0, -1]);
    maze.currents.set(cellKey(c.x, c.y), dir);
    taken.add(cellKey(c.x, c.y));
    currentBudget--;
  }

  // Per-cell decoration dice: seaweed, starfish, shells, coral polyps.
  for (const c of maze.openCells) {
    const roll = rand();
    if (roll < 0.16) maze.decor.set(cellKey(c.x, c.y), { kind: 'kelp', phase: rand() * 6.28, lean: rand() });
    else if (roll < 0.22) maze.decor.set(cellKey(c.x, c.y), { kind: 'star', phase: rand() * 6.28, lean: rand() });
    else if (roll < 0.27) maze.decor.set(cellKey(c.x, c.y), { kind: 'shell', phase: rand() * 6.28, lean: rand() });
  }
  return maze;
}

export function isWall(maze, x, y) {
  return x < 0 || y < 0 || x >= maze.w || y >= maze.h || maze.grid[y * maze.w + x] === 1;
}

// Breadth-first distances over open water; canEnter gates special cells (locked door).
export function bfsDistances(maze, from, canEnter) {
  const dist = new Map([[cellKey(from.x, from.y), 0]]);
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const c = queue[head];
    const d = dist.get(cellKey(c.x, c.y));
    for (const [dx, dy] of DIRS) {
      const nx = c.x + dx, ny = c.y + dy, k = cellKey(nx, ny);
      if (dist.has(k) || isWall(maze, nx, ny) || !canEnter(nx, ny)) continue;
      dist.set(k, d + 1);
      queue.push({ x: nx, y: ny });
    }
  }
  return dist;
}

// Shortest plotted course between two cells, or null when the water does not connect.
export function plotCourse(maze, from, to, canEnter) {
  if (from.x === to.x && from.y === to.y) return [];
  const prev = new Map([[cellKey(from.x, from.y), null]]);
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const c = queue[head];
    if (c.x === to.x && c.y === to.y) break;
    for (const [dx, dy] of DIRS) {
      const nx = c.x + dx, ny = c.y + dy, k = cellKey(nx, ny);
      if (prev.has(k) || isWall(maze, nx, ny) || !canEnter(nx, ny)) continue;
      prev.set(k, c);
      queue.push({ x: nx, y: ny });
    }
  }
  if (!prev.has(cellKey(to.x, to.y))) return null;
  const path = [];
  let cur = to;
  while (cur && !(cur.x === from.x && cur.y === from.y)) {
    path.push({ x: cur.x, y: cur.y });
    cur = prev.get(cellKey(cur.x, cur.y));
  }
  return path.reverse();
}

export function openNeighbours(maze, x, y, canEnter) {
  return DIRS
    .map(([dx, dy]) => ({ x: x + dx, y: y + dy }))
    .filter((c) => !isWall(maze, c.x, c.y) && canEnter(c.x, c.y));
}
