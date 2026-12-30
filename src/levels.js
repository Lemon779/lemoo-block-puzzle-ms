// 500 adventure levels / 10 chapters. Fair generator: a greedy solver simulation
// plays the level first with a fixed tray sequence; the goal is set below what the
// solver achieved and the recorded solution is the winnability proof (verifyProof).
import { SIZE, rng, emptyGrid, cloneGrid, randomTray, shapeById, placeOnGrid } from './core.js';
import { scoredPlacements, evaluateBoard } from './solver.js';

export const CHAPTERS = [
  { id: 1, key: 'spring', en: 'Spring Meadow', vi: 'Đồng cỏ xuân', palette: ['#7ec850', '#ffd93d', '#ff8fab'] },
  { id: 2, key: 'lotus', en: 'Lotus Pond', vi: 'Ao sen', palette: ['#2a9d8f', '#f4a7c3', '#e9f5db'] },
  { id: 3, key: 'mushroom', en: 'Mushroom Forest', vi: 'Rừng nấm', palette: ['#6a4c93', '#e4572e', '#f2e8cf'] },
  { id: 4, key: 'flowerhills', en: 'Flower Hills', vi: 'Đồi hoa', palette: ['#ef476f', '#ffd166', '#06d6a0'] },
  { id: 5, key: 'honeygrove', en: 'Honey Grove', vi: 'Rừng mật ong', palette: ['#f4a259', '#bc4b51', '#f7e8a0'] },
  { id: 6, key: 'orchard', en: 'Orchard', vi: 'Vườn trái cây', palette: ['#588157', '#e76f51', '#fefae0'] },
  { id: 7, key: 'firefly', en: 'Firefly Night', vi: 'Đêm đom đóm', palette: ['#14213d', '#fca311', '#e5e5e5'] },
  { id: 8, key: 'snow', en: 'Snow Garden', vi: 'Vườn tuyết', palette: ['#8ecae6', '#ffffff', '#219ebc'] },
  { id: 9, key: 'desert', en: 'Desert Bloom', vi: 'Sa mạc nở hoa', palette: ['#e9c46a', '#e76f51', '#2a9d8f'] },
  { id: 10, key: 'cloudcastle', en: 'Cloud Castle', vi: 'Lâu đài mây', palette: ['#b8b8ff', '#ffd6ff', '#9381ff'] },
];
export const TOTAL_LEVELS = 500;
export const chapterOf = n => Math.min(10, Math.ceil(n / 50));

// Fisher-Yates voi rand co seed: sort(() => rand() - 0.5) co comparator
// khong nhat quan, thu tu phu thuoc engine (Node vs Chrome sinh level
// khac nhau, persona solver khong khop ban choi that 22/12/2026).
function shuffled(arr, rand) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function prefill(rand, chapter, inChapter) {
  const grid = emptyGrid();
  const density = 8 + chapter + Math.floor(inChapter / 6); // ~9..26 cells
  let placed = 0;
  // near-complete rows/cols invite early clears (and gem collection)
  const bands = 2 + (chapter > 4 ? 1 : 0);
  for (let b = 0; b < bands; b++) {
    const horizontal = rand() < 0.6;
    const line = Math.floor(rand() * SIZE);
    const fill = 5 + Math.floor(rand() * 2); // 5-6 of 8
    const cells = shuffled([...Array(SIZE).keys()], rand).slice(0, fill);
    for (const c of cells) {
      const [x, y] = horizontal ? [c, line] : [line, c];
      if (!grid[y][x]) { grid[y][x] = 1 + Math.floor(rand() * 8); placed++; }
    }
  }
  let guard = 0;
  while (placed < density && guard++ < 300) {
    const x = Math.floor(rand() * SIZE), y = Math.floor(rand() * SIZE);
    if (grid[y][x]) continue;
    // never complete a line in the starting board
    const rowFull = grid[y].filter(Boolean).length >= SIZE - 1;
    const colFull = grid.filter(r => r[x]).length >= SIZE - 1;
    if (rowFull || colFull) continue;
    grid[y][x] = 1 + Math.floor(rand() * 8); placed++;
  }
  const gems = emptyGrid().map(r => r.map(() => false));
  const filledCells = [];
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) if (grid[y][x]) filledCells.push([x, y]);
  const gemCount = Math.min(filledCells.length, 2 + Math.floor(chapter / 2));
  shuffled(filledCells, rand).slice(0, gemCount).forEach(([x, y]) => { gems[y][x] = true; });
  return { grid, gems };
}

// Greedy solver plays one tray; returns plan or null if it cannot place all 3.
function greedyTray(grid, gems, tray) {
  let g = grid, gm = gems; const moves = []; let lines = 0, gemsGot = 0;
  const remaining = tray.map((p, i) => i);
  while (remaining.length) {
    let best = null;
    for (const i of remaining) {
      const top = scoredPlacements(g, gm, tray[i])[0];
      if (top && (!best || top.score > best.top.score)) best = { i, top };
    }
    if (!best) return null;
    moves.push({ pieceIdx: best.i, x: best.top.x, y: best.top.y });
    lines += best.top.lines; gemsGot += best.top.gemsCollected;
    g = best.top.grid; gm = best.top.gems;
    remaining.splice(remaining.indexOf(best.i), 1);
  }
  return { moves, grid: g, gems: gm, lines, gemsGot, quality: lines * 42 + gemsGot * 55 + evaluateBoard(g, gm) };
}

const cache = new Map();
export function generateLevel(n) {
  if (n < 1 || n > TOTAL_LEVELS) throw new RangeError(`level ${n} out of range`);
  if (cache.has(n)) return cache.get(n);
  const chapter = chapterOf(n), inChapter = (n - 1) % 50;
  const seed = `lemoo-block-level-${n}`;
  const rand = rng(seed);
  const { grid: startGrid, gems: startGems } = prefill(rand, chapter, inChapter);
  const trayCount = 9 + Math.floor(chapter / 2) + (inChapter % 5); // 9..18 tray sets
  const difficulty = Math.min(0.85, 0.15 + chapter * 0.06 + inChapter * 0.004);

  let grid = cloneGrid(startGrid), gems = startGems.map(r => r.slice());
  const traySequence = [], solution = [];
  let score = 0, lines = 0, gemsCollected = 0, combo = 0;
  for (let t = 0; t < trayCount; t++) {
    let best = null, bestTray = null;
    for (let c = 0; c < 8; c++) {
      const tray = randomTray(rand, difficulty);
      const plan = greedyTray(grid, gems, tray);
      if (plan && (!best || plan.quality > best.quality)) { best = plan; bestTray = tray; }
    }
    if (!best) { // fallback: tiny pieces are almost always placeable
      const tray = [{ shapeId: 'dot', color: 1 }, { shapeId: 'domino_h', color: 2 }, { shapeId: 'tri_h', color: 3 }];
      best = greedyTray(grid, gems, tray); bestTray = tray;
    }
    if (!best) break; // board full: truncate sequence, goal comes from achieved totals
    traySequence.push(bestTray);
    // replay plan through exact scoring rules to record totals
    for (const m of best.moves) {
      const piece = bestTray[m.pieceIdx];
      const res = placeOnGrid(grid, gems, shapeById(piece.shapeId), piece.color, m.x, m.y);
      const lc = res.clearedRows.length + res.clearedCols.length + res.clearedDiags.length;
      combo = lc > 0 ? combo + 1 : 0;
      score += shapeById(piece.shapeId).cells.length
        + (lc ? (lc * 10 + (lc - 1) * 15) * Math.max(1, combo) : 0)
        + res.gemsCollected * 25;
      lines += lc; gemsCollected += res.gemsCollected;
      grid = res.grid; gems = res.gems;
      solution.push(m);
    }
  }

  const goalKinds = ['score', 'lines', 'gems'];
  let goalType = goalKinds[n % 3];
  if (goalType === 'gems' && gemsCollected < 2) goalType = 'score';
  if (goalType === 'lines' && lines < 3) goalType = 'score';
  const goal = goalType === 'score' ? { score: Math.max(60, Math.floor(score * 0.72)) }
    : goalType === 'lines' ? { lines: Math.max(2, Math.floor(lines * 0.7)) }
    : { gems: Math.max(1, Math.ceil(gemsCollected * 0.7)) };

  const level = {
    id: n, chapter, inChapter, seed, goalType, goal,
    grid: startGrid, gems: startGems, traySequence, solution,
    movesBudget: solution.length,
    proof: { score, lines, gemsCollected, trays: traySequence.length },
    difficulty: Math.round(difficulty * 100) / 100,
  };
  cache.set(n, level);
  return level;
}
export const clearLevelCache = () => cache.clear();
