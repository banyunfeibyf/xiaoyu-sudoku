/**
 * Seeded puzzle generator for Classic, Killer, and Diagonal (X-Sudoku) variants.
 * Every generated puzzle guarantees uniqueness (countSolutions === 1).
 */

import { createPRNG, randInt, shuffle } from './prng.js';
import {
  ALL_MASK,
  buildCageLookup,
  countSolutions,
  getLegalMaskForCell,
  popcount,
} from './solver.js';
import { gradePuzzle } from './logicSolver.js';

export const DIFFICULTIES = [
  { id: 'easy', label: '入门', desc: '轻松热身 · 基础排除' },
  { id: 'medium', label: '进阶', desc: '区块与数对 · 流畅节奏' },
  { id: 'hard', label: '困难', desc: '矩形与高阶候选 · 烧脑思考' },
  { id: 'expert', label: '专家', desc: '少已知数 · 强弱链挑战' },
  { id: 'master', label: '大师', desc: '3000+ 老手专属极难局' },
];

export const VARIANT_INFO = {
  classic: { id: 'classic', label: '经典数独', short: '经典' },
  killer: { id: 'killer', label: '杀手数独', short: '杀手' },
  diagonal: { id: 'diagonal', label: '对角线数独', short: '对角线' },
};

function generateFullGrid(variant, rng) {
  const board = new Array(81).fill(0);

  // Seed first row (or main diagonal for diagonal mode) randomly for speed
  if (variant === 'diagonal') {
    const diagNums = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9], rng);
    for (let i = 0; i < 9; i++) board[i * 9 + i] = diagNums[i];
  } else {
    const firstRow = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9], rng);
    for (let c = 0; c < 9; c++) board[c] = firstRow[c];
  }

  function fill() {
    let bestIdx = -1;
    let bestMask = 0;
    let bestCnt = 10;
    for (let i = 0; i < 81; i++) {
      if (board[i] !== 0) continue;
      const mask = getLegalMaskForCell(board, i, variant, null);
      if (mask === 0) return false;
      const cnt = popcount(mask);
      if (cnt < bestCnt) {
        bestCnt = cnt;
        bestIdx = i;
        bestMask = mask;
        if (cnt === 1) break;
      }
    }
    if (bestIdx === -1) return true;

    const digits = [];
    for (let d = 1; d <= 9; d++) {
      if (bestMask & (1 << d)) digits.push(d);
    }
    const order = shuffle(digits, rng);
    for (const d of order) {
      board[bestIdx] = d;
      if (fill()) return true;
      board[bestIdx] = 0;
    }
    return false;
  }

  fill();
  return board;
}

function targetGivensRange(variant, difficulty) {
  if (variant === 'diagonal') {
    switch (difficulty) {
      case 'easy': return [36, 40];
      case 'medium': return [30, 34];
      case 'hard': return [25, 29];
      case 'expert': return [21, 24];
      case 'master': return [18, 22];
      default: return [30, 34];
    }
  }
  switch (difficulty) {
    case 'easy': return [40, 44];
    case 'medium': return [33, 37];
    case 'hard': return [28, 31];
    case 'expert': return [24, 27];
    case 'master': return [21, 24];
    default: return [33, 37];
  }
}

function digClassicOrDiagonal(solution, variant, difficulty, rng) {
  const [minGivens, maxGivens] = targetGivensRange(variant, difficulty);
  const targetGivens = randInt(minGivens, maxGivens, rng);
  const puzzle = solution.slice();
  let givens = 81;

  // Build symmetric pairs (i, 80 - i)
  const pairs = [];
  for (let i = 0; i <= 40; i++) {
    pairs.push(i === 40 ? [40] : [i, 80 - i]);
  }
  const orderedPairs = shuffle(pairs, rng);

  for (const pair of orderedPairs) {
    if (givens <= targetGivens) break;
    const backup = pair.map((idx) => puzzle[idx]);
    for (const idx of pair) puzzle[idx] = 0;

    const res = countSolutions(puzzle, { variant, maxNodes: 80000 }, 2);
    if (!res.aborted && res.count === 1) {
      givens -= pair.length;
    } else {
      // Try single-cell removal if pair failed and we still want deeper clues
      for (let k = 0; k < pair.length; k++) puzzle[pair[k]] = backup[k];
      if (pair.length === 2 && (difficulty === 'hard' || difficulty === 'expert' || difficulty === 'master')) {
        for (const idx of pair) {
          if (givens <= targetGivens) break;
          const prev = puzzle[idx];
          puzzle[idx] = 0;
          const singleRes = countSolutions(puzzle, { variant, maxNodes: 80000 }, 2);
          if (!singleRes.aborted && singleRes.count === 1) {
            givens -= 1;
          } else {
            puzzle[idx] = prev;
          }
        }
      }
    }
  }

  // Extra asymmetric pass for master so it reliably reaches 21-24 givens
  if (difficulty === 'master' && givens > targetGivens) {
    const remCells = shuffle(
      Array.from({ length: 81 }, (_, i) => i).filter((i) => puzzle[i] !== 0),
      rng
    );
    for (const idx of remCells) {
      if (givens <= targetGivens) break;
      const prev = puzzle[idx];
      puzzle[idx] = 0;
      const res = countSolutions(puzzle, { variant, maxNodes: 80000 }, 2);
      if (!res.aborted && res.count === 1) {
        givens -= 1;
      } else {
        puzzle[idx] = prev;
      }
    }
  }

  return puzzle;
}

function getOrthoNeighbors(idx) {
  const r = Math.floor(idx / 9);
  const c = idx % 9;
  const res = [];
  if (r > 0) res.push((r - 1) * 9 + c);
  if (r < 8) res.push((r + 1) * 9 + c);
  if (c > 0) res.push(r * 9 + (c - 1));
  if (c < 8) res.push(r * 9 + (c + 1));
  return res;
}

function partitionKillerCages(solution, difficulty, rng) {
  const maxCageSize = difficulty === 'easy' ? 3 : 4;
  const assigned = new Array(81).fill(false);
  const cages = [];
  const order = shuffle(
    Array.from({ length: 81 }, (_, i) => i),
    rng
  );

  for (const start of order) {
    if (assigned[start]) continue;
    assigned[start] = true;
    const cells = [start];
    const usedDigits = new Set([solution[start]]);

    let desiredSize;
    const roll = rng();
    if (difficulty === 'easy') {
      desiredSize = roll < 0.14 ? 1 : roll < 0.72 ? 2 : 3;
    } else if (difficulty === 'medium') {
      desiredSize = roll < 0.48 ? 2 : roll < 0.88 ? 3 : 4;
    } else {
      desiredSize = roll < 0.35 ? 2 : roll < 0.80 ? 3 : 4;
    }
    desiredSize = Math.min(desiredSize, maxCageSize);

    while (cells.length < desiredSize) {
      const frontier = [];
      for (const c of cells) {
        for (const nb of getOrthoNeighbors(c)) {
          if (!assigned[nb] && !usedDigits.has(solution[nb]) && !frontier.includes(nb)) {
            frontier.push(nb);
          }
        }
      }
      if (frontier.length === 0) break;
      const pick = frontier[Math.floor(rng() * frontier.length)];
      assigned[pick] = true;
      cells.push(pick);
      usedDigits.add(solution[pick]);
    }

    // Sort cells in reading order so anchorCell is top-most, then left-most
    cells.sort((a, b) => a - b);
    const sum = cells.reduce((acc, idx) => acc + solution[idx], 0);
    cages.push({
      id: cages.length,
      cells,
      sum,
      anchorCell: cells[0],
    });
  }

  return cages;
}

function buildKillerPuzzle(solution, difficulty, rng) {
  let bestCages = null;
  let bestPuzzle = null;

  const baseAnchorGivens =
    difficulty === 'easy' ? 14 : difficulty === 'medium' ? 7 : difficulty === 'hard' ? 2 : 0;

  for (let attempt = 0; attempt < 4; attempt++) {
    const cages = partitionKillerCages(solution, difficulty, rng);
    const puzzle = new Array(81).fill(0);

    // Reveal 1-cell cages if any, or seed initial anchor givens
    const indices = shuffle(
      Array.from({ length: 81 }, (_, i) => i),
      rng
    );
    let givens = 0;
    for (const cage of cages) {
      if (cage.cells.length === 1) {
        puzzle[cage.cells[0]] = solution[cage.cells[0]];
        givens++;
      }
    }
    for (const idx of indices) {
      if (givens >= baseAnchorGivens) break;
      if (puzzle[idx] === 0) {
        puzzle[idx] = solution[idx];
        givens++;
      }
    }

    // Verify uniqueness; if multiple solutions exist, add minimal disambiguating givens
    let isUnique = false;
    for (let fix = 0; fix < 12; fix++) {
      const res = countSolutions(puzzle, { variant: 'killer', cages, maxNodes: 60000 }, 2);
      if (!res.aborted && res.count === 1) {
        isUnique = true;
        break;
      }
      // Find a cell differing between solution and solver's solution, or any empty cell
      let pick = -1;
      if (res.solution) {
        for (let i = 0; i < 81; i++) {
          if (puzzle[i] === 0 && res.solution[i] !== solution[i]) {
            pick = i;
            break;
          }
        }
      }
      if (pick === -1) {
        const empties = [];
        for (let i = 0; i < 81; i++) if (puzzle[i] === 0) empties.push(i);
        if (empties.length === 0) break;
        pick = empties[Math.floor(rng() * empties.length)];
      }
      puzzle[pick] = solution[pick];
      givens++;
    }

    if (isUnique) {
      if (!bestPuzzle || givens < bestPuzzle.filter(Boolean).length) {
        bestCages = cages;
        bestPuzzle = puzzle;
      }
      if (givens <= baseAnchorGivens + 4) break;
    }
  }

  // Fallback guaranteed unique
  if (!bestPuzzle) {
    const cages = partitionKillerCages(solution, difficulty, rng);
    const puzzle = solution.slice();
    const indices = shuffle(Array.from({ length: 81 }, (_, i) => i), rng);
    for (const idx of indices) {
      const prev = puzzle[idx];
      puzzle[idx] = 0;
      const res = countSolutions(puzzle, { variant: 'killer', cages, maxNodes: 40000 }, 2);
      if (res.aborted || res.count !== 1) puzzle[idx] = prev;
    }
    bestCages = cages;
    bestPuzzle = puzzle;
  }

  return { puzzle: bestPuzzle, cages: bestCages };
}

export function generatePuzzle({ variant = 'classic', difficulty = 'medium', seed }) {
  const effectiveSeed = seed !== undefined ? String(seed) : `${variant}-${difficulty}-${Date.now()}`;
  const rng = createPRNG(effectiveSeed);

  // Bounded deterministic rejection sampling so difficulty labels reflect real logic depth
  let candidatesToTry = 1;
  let timeCapMs = 200;
  if (variant === 'classic') {
    if (difficulty === 'hard') {
      candidatesToTry = 10;
      timeCapMs = 260;
    } else if (difficulty === 'expert') {
      candidatesToTry = 14;
      timeCapMs = 340;
    } else if (difficulty === 'master') {
      candidatesToTry = 18;
      timeCapMs = 420;
    }
  }

  const startMs = Date.now();
  let chosen = null;

  for (let t = 0; t < candidatesToTry; t++) {
    if (t > 0 && Date.now() - startMs >= timeCapMs) break;
    const subRng = t === 0 ? rng : createPRNG(`${effectiveSeed}#${t}`);
    const solution = generateFullGrid(variant, subRng);

    let puzzle;
    let cages = null;

    if (variant === 'killer') {
      const killerRes = buildKillerPuzzle(solution, difficulty, subRng);
      puzzle = killerRes.puzzle;
      cages = killerRes.cages;
    } else {
      puzzle = digClassicOrDiagonal(solution, variant, difficulty, subRng);
    }

    const grade = gradePuzzle(puzzle, { variant, cages });
    const givens = puzzle.filter((v) => v > 0).length;
    const candidate = {
      variant,
      difficulty,
      seed: effectiveSeed,
      puzzle,
      solution,
      cages,
      meta: {
        givens,
        maxTier: grade.maxTier,
        techniques: grade.techniquesUsed,
        solvedByLogic: grade.solvedByLogic,
      },
    };

    if (!chosen) {
      chosen = candidate;
    } else {
      const candScore = (candidate.meta.solvedByLogic ? 0 : 10) + candidate.meta.maxTier * 100 - candidate.meta.givens;
      const bestScore = (chosen.meta.solvedByLogic ? 0 : 10) + chosen.meta.maxTier * 100 - chosen.meta.givens;
      if (candScore > bestScore) chosen = candidate;
    }

    if (difficulty === 'hard' && chosen.meta.maxTier >= 2) break;
    if (difficulty === 'expert' && chosen.meta.maxTier >= 3) break;
    if (difficulty === 'master' && (chosen.meta.maxTier >= 4 || !chosen.meta.solvedByLogic) && chosen.meta.givens <= 25) break;
  }

  return chosen;
}

/**
 * Returns sorted valid digit combinations summing to `targetSum` of length `emptyCount`
 * excluding `usedDigits` (Set<number> or Array<number>).
 */
export function getKillerCombinations(targetSum, emptyCount, usedDigits = []) {
  const used = usedDigits instanceof Set ? usedDigits : new Set(usedDigits);
  const avail = [];
  for (let d = 1; d <= 9; d++) {
    if (!used.has(d)) avail.push(d);
  }
  const results = [];

  function dfs(start, k, rem, path) {
    if (k === 0) {
      if (rem === 0) results.push(path.slice());
      return;
    }
    for (let i = start; i <= avail.length - k; i++) {
      const d = avail[i];
      if (d > rem) break;
      path.push(d);
      dfs(i + 1, k - 1, rem - d, path);
      path.pop();
    }
  }

  if (emptyCount > 0 && emptyCount <= avail.length && targetSum > 0) {
    dfs(0, emptyCount, targetSum, []);
  }
  return results;
}
