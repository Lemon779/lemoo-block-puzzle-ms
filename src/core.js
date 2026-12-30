// Block Puzzle: Lemoo Blast — pure core logic (no DOM). Shared by web, tests, backend replay.
export const SIZE = 8;
export const COLORS = 8;

// Shape catalog: cells as [x,y]. color is assigned per tray piece, not per shape.
const S = (id, cells) => ({ id, cells, w: Math.max(...cells.map(c => c[0])) + 1, h: Math.max(...cells.map(c => c[1])) + 1 });
export const SHAPES = [
  S('dot', [[0,0]]),
  S('domino_h', [[0,0],[1,0]]), S('domino_v', [[0,0],[0,1]]),
  S('tri_h', [[0,0],[1,0],[2,0]]), S('tri_v', [[0,0],[0,1],[0,2]]),
  S('line4_h', [[0,0],[1,0],[2,0],[3,0]]), S('line4_v', [[0,0],[0,1],[0,2],[0,3]]),
  S('line5_h', [[0,0],[1,0],[2,0],[3,0],[4,0]]), S('line5_v', [[0,0],[0,1],[0,2],[0,3],[0,4]]),
  S('square2', [[0,0],[1,0],[0,1],[1,1]]),
  S('square3', [[0,0],[1,0],[2,0],[0,1],[1,1],[2,1],[0,2],[1,2],[2,2]]),
  S('rect2x3', [[0,0],[1,0],[2,0],[0,1],[1,1],[2,1]]),
  S('rect3x2', [[0,0],[1,0],[0,1],[1,1],[0,2],[1,2]]),
  S('corner2', [[0,0],[0,1],[1,1]]), S('corner2b', [[1,0],[0,1],[1,1]]),
  S('corner2c', [[0,0],[1,0],[0,1]]), S('corner2d', [[0,0],[1,0],[1,1]]),
  S('corner3', [[0,0],[0,1],[0,2],[1,2],[2,2]]),
  S('corner3b', [[2,0],[2,1],[2,2],[0,2],[1,2]]),
  S('corner3c', [[0,0],[1,0],[2,0],[0,1],[0,2]]),
  S('corner3d', [[0,0],[1,0],[2,0],[2,1],[2,2]]),
  S('tee', [[0,0],[1,0],[2,0],[1,1]]), S('tee_down', [[1,0],[0,1],[1,1],[2,1]]),
  S('tee_left', [[0,0],[0,1],[0,2],[1,1]]), S('tee_right', [[1,0],[0,1],[1,1],[1,2]]),
  S('ess', [[1,0],[2,0],[0,1],[1,1]]), S('zee', [[0,0],[1,0],[1,1],[2,1]]),
  S('ess_v', [[0,0],[0,1],[1,1],[1,2]]), S('zee_v', [[1,0],[0,1],[1,1],[0,2]]),
  S('plus', [[1,0],[0,1],[1,1],[2,1],[1,2]]),
  S('diag3', [[0,0],[1,1],[2,2]]), S('diag3b', [[2,0],[1,1],[0,2]]),
  S('u_shape', [[0,0],[2,0],[0,1],[1,1],[2,1]]),
  S('stair4', [[0,0],[1,0],[1,1],[2,1],[2,2]]),
];
export const shapeById = id => SHAPES.find(s => s.id === id);

export function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < String(str).length; i++) { h ^= String(str).charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function rng(seed) {
  let a = (typeof seed === 'number' ? seed : hashSeed(seed)) >>> 0 || 1;
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

export const emptyGrid = () => Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
export const cloneGrid = g => g.map(r => r.slice());

export function canPlace(grid, shape, x, y) {
  for (const [cx, cy] of shape.cells) {
    const gx = x + cx, gy = y + cy;
    if (gx < 0 || gy < 0 || gx >= SIZE || gy >= SIZE || grid[gy][gx]) return false;
  }
  return true;
}
export function placements(grid, shape) {
  const out = [];
  for (let y = 0; y + shape.h <= SIZE; y++) for (let x = 0; x + shape.w <= SIZE; x++)
    if (canPlace(grid, shape, x, y)) out.push({ x, y });
  return out;
}
export const anyPlacement = (grid, shape) => placements(grid, shape).length > 0;

// Place on a cloned grid; returns {grid, gems, clearedRows, clearedCols, clearedDiags, clearedCells, gemsCollected}
// Clear huong: hang + cot + 2 duong cheo chinh (28/12 parity main_action:
// doi thu hexa pha 3 huong; ban vuong 8x8 them cheo, khong doi hinh hoc ban).
export function placeOnGrid(grid, gems, shape, color, x, y) {
  const g = cloneGrid(grid), gm = gems ? gems.map(r => r.slice()) : emptyGrid().map(r => r.map(() => false));
  for (const [cx, cy] of shape.cells) g[y + cy][x + cx] = color;
  const rows = [], cols = [];
  for (let r = 0; r < SIZE; r++) if (g[r].every(v => v)) rows.push(r);
  for (let c = 0; c < SIZE; c++) if (g.every(row => row[c])) cols.push(c);
  const diags = [];
  if (g.every((row, i) => row[i])) diags.push('main');
  if (g.every((row, i) => row[SIZE - 1 - i])) diags.push('anti');
  const cleared = new Set(); let gemsCollected = 0;
  for (const r of rows) for (let c = 0; c < SIZE; c++) cleared.add(r * SIZE + c);
  for (const c of cols) for (let r = 0; r < SIZE; r++) cleared.add(r * SIZE + c);
  for (const d of diags) for (let i = 0; i < SIZE; i++)
    cleared.add(i * SIZE + (d === 'main' ? i : SIZE - 1 - i));
  for (const k of cleared) {
    const r = Math.floor(k / SIZE), c = k % SIZE;
    if (gm[r][c]) { gemsCollected++; gm[r][c] = false; }
    g[r][c] = 0;
  }
  return { grid: g, gems: gm, clearedRows: rows, clearedCols: cols, clearedDiags: diags, clearedCells: [...cleared].map(k => [k % SIZE, Math.floor(k / SIZE)]), gemsCollected };
}

export function rotateShape(shape) {
  const cells = shape.cells.map(([x, y]) => [shape.h - 1 - y, x]);
  const minX = Math.min(...cells.map(c => c[0])), minY = Math.min(...cells.map(c => c[1]));
  return S(shape.id + '_r', cells.map(([x, y]) => [x - minX, y - minY]));
}

// Weighted tray generation; difficulty 0..1 raises big-piece weight.
export function randomPiece(rand, difficulty = 0.3) {
  const weights = SHAPES.map(s => {
    const n = s.cells.length;
    if (n === 1) return 0.6; if (n === 2) return 2.2; if (n === 3) return 3;
    if (n === 4) return 3.4; if (n === 5) return 1.6 + difficulty * 1.6; return 0.5 + difficulty;
  });
  let total = weights.reduce((a, b) => a + b, 0), roll = rand() * total, idx = 0;
  while (roll > weights[idx]) { roll -= weights[idx]; idx++; }
  return { shapeId: SHAPES[idx].id, color: 1 + Math.floor(rand() * COLORS) };
}
export const randomTray = (rand, difficulty) => [0, 1, 2].map(() => randomPiece(rand, difficulty));

export function createGame({ mode = 'endless', level = null, seed = 'lemoo' } = {}) {
  const rand = rng(seed + ':' + mode + ':' + (level?.id ?? ''));
  const grid = level ? cloneGrid(level.grid) : emptyGrid();
  const gems = level ? level.gems.map(r => r.slice()) : emptyGrid().map(r => r.map(() => false));
  const traySeq = level?.traySequence ?? null;
  const state = {
    mode, levelId: level?.id ?? null, chapter: level?.chapter ?? 1,
    grid, gems, tray: traySeq ? traySeq[0].map(p => ({ ...p })) : randomTray(rand, 0.25),
    trayIndex: 0, traySeq, seed: String(seed), randState: null,
    score: 0, lines: 0, gemsCollected: 0, comboStreak: 0, bestCombo: 0,
    moves: 0, movesBudget: level?.movesBudget ?? null, // null = endless (JSON-safe for undo snapshots)
    goal: level?.goal ?? null, status: 'playing', history: [], lastEvent: null,
    skills: { hammer: 3, rotate: 3, swap: 2 },
  };
  state._rand = rand;
  return state;
}

function snapshot(state) {
  const { history, _rand, ...rest } = state;
  return JSON.parse(JSON.stringify(rest));
}
function refillIfNeeded(state) {
  if (state.tray.some(Boolean)) return;
  state.trayIndex++;
  if (state.traySeq) {
    if (state.trayIndex >= state.traySeq.length) { state.tray = [null, null, null]; return; }
    state.tray = state.traySeq[state.trayIndex].map(p => ({ ...p }));
  } else {
    const diff = Math.min(0.85, 0.25 + state.moves / 220);
    state.tray = randomTray(state._rand, diff);
  }
}
export function goalMet(state) {
  if (!state.goal) return false;
  const g = state.goal;
  return state.score >= (g.score ?? 0) && state.lines >= (g.lines ?? 0) && state.gemsCollected >= (g.gems ?? 0);
}
function updateStatus(state) {
  if (state.mode === 'adventure' && goalMet(state)) { state.status = 'won'; return; }
  const alive = state.tray.filter(Boolean);
  const stuck = alive.length === 0 || !alive.some(p => anyPlacement(state.grid, shapeById(p.shapeId) ?? p.shape));
  if (stuck || (state.movesBudget != null && state.moves >= state.movesBudget)) state.status = state.mode === 'adventure' ? 'lost' : 'gameover';
}

export function applyMove(state, pieceIdx, x, y) {
  if (state.status !== 'playing') return { ok: false, reason: 'not-playing' };
  const piece = state.tray[pieceIdx];
  if (!piece) return { ok: false, reason: 'empty-slot' };
  const shape = piece.shape ?? shapeById(piece.shapeId);
  if (!canPlace(state.grid, shape, x, y)) return { ok: false, reason: 'blocked' };
  state.history.push(snapshot(state)); if (state.history.length > 60) state.history.shift();
  const res = placeOnGrid(state.grid, state.gems, shape, piece.color, x, y);
  state.grid = res.grid; state.gems = res.gems;
  const lineCount = res.clearedRows.length + res.clearedCols.length + res.clearedDiags.length;
  state.comboStreak = lineCount > 0 ? state.comboStreak + 1 : 0;
  state.bestCombo = Math.max(state.bestCombo, state.comboStreak);
  // combo pitch ladder & scoring: cells + line bonus scaled by streak
  const gained = shape.cells.length + (lineCount ? (lineCount * 10 + (lineCount - 1) * 15) * Math.max(1, state.comboStreak) : 0) + res.gemsCollected * 25;
  state.score += gained; state.lines += lineCount; state.gemsCollected += res.gemsCollected; state.moves++;
  state.tray[pieceIdx] = null;
  refillIfNeeded(state);
  state.lastEvent = { type: 'place', x, y, shapeId: piece.shapeId, color: piece.color, lineCount, diagCount: res.clearedDiags.length, combo: state.comboStreak, gained, clearedCells: res.clearedCells, gemsCollected: res.gemsCollected };
  updateStatus(state);
  return { ok: true, ...state.lastEvent, status: state.status };
}

export function useHammer(state, x, y) {
  if (state.status !== 'playing' || state.skills.hammer <= 0) return { ok: false, reason: 'no-hammer' };
  if (!state.grid[y]?.[x]) return { ok: false, reason: 'empty-cell' };
  state.history.push(snapshot(state));
  state.grid[y][x] = 0; state.gems[y][x] = false; state.skills.hammer--;
  state.lastEvent = { type: 'hammer', x, y };
  // hammer can un-stick a board that was about to end only via tray check on next move
  return { ok: true };
}
export function useRotate(state, pieceIdx) {
  const piece = state.tray[pieceIdx];
  if (!piece || state.skills.rotate <= 0) return { ok: false, reason: 'no-rotate' };
  state.history.push(snapshot(state));
  const rotated = rotateShape(piece.shape ?? shapeById(piece.shapeId));
  state.tray[pieceIdx] = { ...piece, shape: rotated, shapeId: rotated.id };
  state.skills.rotate--;
  return { ok: true, shape: rotated };
}
export function useSwap(state) {
  if (state.skills.swap <= 0) return { ok: false, reason: 'no-swap' };
  state.history.push(snapshot(state));
  state.skills.swap--;
  if (state.traySeq) {
    // fair swap in adventure: jump to a later tray in the proven sequence, keep budget honest
    state.trayIndex = Math.min(state.traySeq.length - 1, state.trayIndex + 1);
    state.tray = state.traySeq[state.trayIndex].map(p => ({ ...p }));
  } else state.tray = randomTray(state._rand, 0.2);
  updateStatus(state);
  return { ok: true };
}
export function undo(state) {
  const prev = state.history.pop();
  if (!prev) return { ok: false, reason: 'no-history' };
  const rand = state._rand, hist = state.history;
  Object.assign(state, prev); state.history = hist; state._rand = rand;
  state.lastEvent = { type: 'undo' };
  return { ok: true };
}
export const filledCount = grid => grid.flat().filter(Boolean).length;
