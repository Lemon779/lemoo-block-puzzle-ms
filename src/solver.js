// Solver: beam search over tray placements + proof verification for generated levels.
import { SIZE, shapeById, placements, placeOnGrid, createGame, applyMove, filledCount } from './core.js';

export function evaluateBoard(grid, gems) {
  let filled = 0, holes = 0, roughness = 0, gemCells = 0;
  const colH = Array(SIZE).fill(0), rowFill = Array(SIZE).fill(0);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    if (grid[y][x]) { filled++; colH[x]++; rowFill[y]++; if (gems?.[y][x]) gemCells++; }
    else {
      // isolated empty cell surrounded on >=3 sides is a hole: hard to fill
      let n = 0;
      if (x > 0 && grid[y][x - 1]) n++; if (x < SIZE - 1 && grid[y][x + 1]) n++;
      if (y > 0 && grid[y - 1][x]) n++; if (y < SIZE - 1 && grid[y + 1][x]) n++;
      if (n >= 3) holes++;
    }
  }
  for (let x = 1; x < SIZE; x++) roughness += Math.abs(colH[x] - colH[x - 1]);
  // near-complete lines are valuable (one piece away from a clear)
  let nearLines = 0;
  for (let y = 0; y < SIZE; y++) if (rowFill[y] >= 6) nearLines += rowFill[y] - 5;
  for (let x = 0; x < SIZE; x++) if (colH[x] >= 6) nearLines += colH[x] - 5;
  const empty = SIZE * SIZE - filled;
  return empty * 1.0 - holes * 6 - roughness * 0.35 + nearLines * 2.2 - gemCells * 0.4;
}

// All ways to place one piece, scored. Returns sorted desc.
export function scoredPlacements(grid, gems, piece) {
  const shape = piece.shape ?? shapeById(piece.shapeId);
  return placements(grid, shape).map(({ x, y }) => {
    const res = placeOnGrid(grid, gems, shape, piece.color, x, y);
    const lines = res.clearedRows.length + res.clearedCols.length + res.clearedDiags.length;
    const score = lines * 42 + res.gemsCollected * 55 + evaluateBoard(res.grid, res.gems);
    return { x, y, lines, gemsCollected: res.gemsCollected, grid: res.grid, gems: res.gems, score };
  }).sort((a, b) => b.score - a.score);
}

// Beam search across the whole tray (any order). Returns best full/partial plan.
export function planTray(grid, gems, tray, beamWidth = 24) {
  let beam = [{ grid, gems, moves: [], score: evaluateBoard(grid, gems), lines: 0, gemsCollected: 0 }];
  const idxs = tray.map((p, i) => p ? i : -1).filter(i => i >= 0);
  for (let depth = 0; depth < idxs.length; depth++) {
    const next = [];
    for (const node of beam) {
      const remaining = idxs.filter(i => !node.moves.some(m => m.pieceIdx === i));
      for (const i of remaining) {
        for (const cand of scoredPlacements(node.grid, node.gems, tray[i]).slice(0, 10)) {
          next.push({
            grid: cand.grid, gems: cand.gems,
            moves: [...node.moves, { pieceIdx: i, x: cand.x, y: cand.y }],
            score: node.score + cand.score, lines: node.lines + cand.lines,
            gemsCollected: node.gemsCollected + cand.gemsCollected,
          });
        }
      }
    }
    if (!next.length) break;
    next.sort((a, b) => b.score - a.score);
    // dedupe by board signature to keep beam diverse
    const seen = new Set(); beam = [];
    for (const n of next) {
      const sig = n.grid.flat().map(v => v ? 1 : 0).join('');
      if (seen.has(sig)) continue;
      seen.add(sig); beam.push(n);
      if (beam.length >= beamWidth) break;
    }
  }
  beam.sort((a, b) => (b.moves.length - a.moves.length) || (b.score - a.score));
  return beam[0];
}

export function hint(state) {
  const plan = planTray(state.grid, state.gems, state.tray, 32);
  if (!plan || !plan.moves.length) return null;
  return { ...plan.moves[0], projectedLines: plan.lines, projectedGems: plan.gemsCollected, planLength: plan.moves.length };
}

// Replay a level's recorded proof through the real core; true only if it wins fairly.
export function verifyProof(level) {
  const state = createGame({ mode: 'adventure', level, seed: level.seed });
  for (const move of level.solution) {
    const r = applyMove(state, move.pieceIdx, move.x, move.y);
    if (!r.ok) return { ok: false, reason: `illegal move ${JSON.stringify(move)}: ${r.reason}`, state };
    if (state.status === 'won') break;
  }
  return { ok: state.status === 'won', reason: state.status, state };
}

// Independent solver attempt (no proof): beam search over individual moves
// across the whole tray sequence, goal-aware node scoring.
export function solveLevel(level, beamWidth = 48) {
  const goal = level.goal;
  const value = n => {
    let v = evaluateBoard(n.grid, n.gems) + n.score * 0.55 + n.lines * 26 + n.gemsCollected * 60;
    if (goal.score) v += Math.min(1, n.score / goal.score) * 260;
    if (goal.lines) v += Math.min(1, n.lines / goal.lines) * 320;
    if (goal.gems) v += Math.min(1, n.gemsCollected / goal.gems) * 320;
    return v;
  };
  const won = n => n.score >= (goal.score ?? 0) && n.lines >= (goal.lines ?? 0) && n.gemsCollected >= (goal.gems ?? 0);
  let beam = [{
    grid: level.grid, gems: level.gems, tray: level.traySequence[0].map(p => ({ ...p })),
    trayIndex: 0, score: 0, lines: 0, gemsCollected: 0, combo: 0, moves: 0,
  }];
  for (let depth = 0; depth < level.movesBudget; depth++) {
    const next = [];
    for (const node of beam) {
      if (won(node)) return { ok: true, status: 'won', score: node.score, lines: node.lines, gemsCollected: node.gemsCollected, moves: node.moves, filled: filledCount(node.grid) };
      node.tray.forEach((piece, pieceIdx) => {
        if (!piece) return;
        for (const cand of scoredPlacements(node.grid, node.gems, piece).slice(0, 7)) {
          const combo = cand.lines > 0 ? node.combo + 1 : 0;
          const gained = shapeById(piece.shapeId).cells.length
            + (cand.lines ? (cand.lines * 10 + (cand.lines - 1) * 15) * Math.max(1, combo) : 0)
            + cand.gemsCollected * 25;
          let tray = node.tray.slice(); tray[pieceIdx] = null;
          let trayIndex = node.trayIndex;
          if (!tray.some(Boolean)) {
            trayIndex++;
            tray = trayIndex < level.traySequence.length
              ? level.traySequence[trayIndex].map(p => ({ ...p })) : [null, null, null];
          }
          next.push({
            grid: cand.grid, gems: cand.gems, tray, trayIndex, combo,
            score: node.score + gained, lines: node.lines + cand.lines,
            gemsCollected: node.gemsCollected + cand.gemsCollected, moves: node.moves + 1,
          });
        }
      });
    }
    if (!next.length) break;
    next.sort((a, b) => value(b) - value(a));
    const seen = new Set(); beam = [];
    for (const n of next) {
      const sig = n.grid.flat().map(v => v ? 1 : 0).join('') + '|' + n.trayIndex + '|' +
        n.tray.map(p => p ? p.shapeId : '-').join(',');
      if (seen.has(sig)) continue;
      seen.add(sig); beam.push(n);
      if (beam.length >= beamWidth) break;
    }
    const winner = beam.find(won);
    if (winner) return { ok: true, status: 'won', score: winner.score, lines: winner.lines, gemsCollected: winner.gemsCollected, moves: winner.moves, filled: filledCount(winner.grid) };
  }
  const best = beam.sort((a, b) => value(b) - value(a))[0];
  return { ok: false, status: 'lost', score: best?.score ?? 0, lines: best?.lines ?? 0, gemsCollected: best?.gemsCollected ?? 0, moves: best?.moves ?? 0, filled: best ? filledCount(best.grid) : 64 };
}
