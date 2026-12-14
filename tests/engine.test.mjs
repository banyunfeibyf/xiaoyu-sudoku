import test from 'node:test';
import assert from 'node:assert/strict';

import { createPRNG, hashString } from '../src/engine/prng.js';
import { countSolutions, verifySolvedBoard } from '../src/engine/solver.js';
import { computeCandidates, findNextLogicalStep, getSmartHint } from '../src/engine/logicSolver.js';
import { generatePuzzle, getKillerCombinations } from '../src/engine/generator.js';
import { encodeSyncCode, decodeSyncCode } from '../src/state/syncCode.js';
import { createOrLoginAccount, getDisplayLevel, recordVictory } from '../src/state/store.js';

function isContiguous(cells) {
  if (cells.length <= 1) return true;
  const set = new Set(cells);
  const visited = new Set([cells[0]]);
  const queue = [cells[0]];
  while (queue.length > 0) {
    const cur = queue.shift();
    const r = Math.floor(cur / 9);
    const c = cur % 9;
    const neighbors = [];
    if (r > 0) neighbors.push((r - 1) * 9 + c);
    if (r < 8) neighbors.push((r + 1) * 9 + c);
    if (c > 0) neighbors.push(r * 9 + (c - 1));
    if (c < 8) neighbors.push(r * 9 + (c + 1));
    for (const nb of neighbors) {
      if (set.has(nb) && !visited.has(nb)) {
        visited.add(nb);
        queue.push(nb);
      }
    }
  }
  return visited.size === cells.length;
}

test('PRNG determinism produces identical puzzles across variants', () => {
  for (const variant of ['classic', 'diagonal', 'killer']) {
    const a = generatePuzzle({ variant, difficulty: 'medium', seed: `det-${variant}-42` });
    const b = generatePuzzle({ variant, difficulty: 'medium', seed: `det-${variant}-42` });
    assert.deepEqual(a.puzzle, b.puzzle);
    assert.deepEqual(a.solution, b.solution);
    assert.deepEqual(a.cages, b.cages);
  }
  assert.notEqual(hashString('a'), hashString('b'));
  const r1 = createPRNG('xyz')();
  const r2 = createPRNG('xyz')();
  assert.equal(r1, r2);
});

test('Classic 5 difficulties generate uniquely solvable valid puzzles quickly', () => {
  const diffs = ['easy', 'medium', 'hard', 'expert', 'master'];
  const times = [];
  for (const diff of diffs) {
    const t0 = performance.now();
    const g = generatePuzzle({ variant: 'classic', difficulty: diff, seed: `cls-${diff}-1` });
    const dt = performance.now() - t0;
    times.push(dt);
    assert.equal(verifySolvedBoard(g.solution, { variant: 'classic' }), true);
    const sol = countSolutions(g.puzzle, { variant: 'classic' }, 2);
    assert.equal(sol.count, 1, `Classic ${diff} must have unique solution`);
    assert.deepEqual(sol.solution, g.solution);
  }
  const avg = times.reduce((a, b) => a + b, 0) / times.length;
  assert.ok(avg < 500, `Average classic generation too slow: ${avg.toFixed(1)}ms`);
});

test('Diagonal X-Sudoku generates uniquely solvable valid puzzles', () => {
  for (const diff of ['easy', 'medium', 'hard', 'expert']) {
    const g = generatePuzzle({ variant: 'diagonal', difficulty: diff, seed: `diag-${diff}-7` });
    assert.equal(verifySolvedBoard(g.solution, { variant: 'diagonal' }), true);
    const sol = countSolutions(g.puzzle, { variant: 'diagonal' }, 2);
    assert.equal(sol.count, 1, `Diagonal ${diff} must have unique solution`);
    assert.deepEqual(sol.solution, g.solution);
  }
});

test('Killer Sudoku generates contiguous cages, valid sums, and unique solutions fast', () => {
  const times = [];
  for (const diff of ['easy', 'medium', 'hard', 'expert']) {
    const t0 = performance.now();
    const g = generatePuzzle({ variant: 'killer', difficulty: diff, seed: `kill-${diff}-9` });
    const dt = performance.now() - t0;
    times.push(dt);

    assert.ok(Array.isArray(g.cages) && g.cages.length > 0);
    assert.equal(verifySolvedBoard(g.solution, { variant: 'killer', cages: g.cages }), true);

    const seenCells = new Set();
    for (const cage of g.cages) {
      assert.equal(isContiguous(cage.cells), true, 'Killer cage must be contiguous');
      assert.equal(cage.anchorCell, Math.min(...cage.cells));
      for (const ci of cage.cells) {
        assert.equal(seenCells.has(ci), false);
        seenCells.add(ci);
      }
    }
    assert.equal(seenCells.size, 81);

    const sol = countSolutions(g.puzzle, { variant: 'killer', cages: g.cages }, 2);
    assert.equal(sol.count, 1, `Killer ${diff} must have unique solution`);
    assert.deepEqual(sol.solution, g.solution);
  }
  const avg = times.reduce((a, b) => a + b, 0) / times.length;
  assert.ok(avg < 500, `Average killer generation too slow: ${avg.toFixed(1)}ms`);
});

test('Logic solver detects Naked Single, Locked Candidates, X-Wing, and Smart Hint catches mistakes', () => {
  // 1. Classic solvable puzzle step + mistake alert
  const g = generatePuzzle({ variant: 'classic', difficulty: 'easy', seed: 'hint-test' });
  const step = findNextLogicalStep(g.puzzle, { variant: 'classic' });
  assert.ok(step !== null);
  assert.ok(step.value >= 1 && step.value <= 9);
  assert.equal(g.solution[step.targetCell], step.value);

  // Wrong entry triggers mistake_alert first
  const badBoard = g.puzzle.slice();
  const emptyIdx = badBoard.findIndex((v) => v === 0);
  badBoard[emptyIdx] = (g.solution[emptyIdx] % 9) + 1;
  const mistakeHint = getSmartHint(badBoard, g.solution, { variant: 'classic' });
  assert.equal(mistakeHint.technique, 'mistake_alert');
  assert.equal(mistakeHint.targetCell, emptyIdx);

  // 2. Synthetic X-Wing on digit 5 in rows 1 & 6, cols 2 & 7
  const xBoard = new Array(81).fill(0);
  const cands = new Array(81).fill(0x3fe);
  // Force digit 5 in row 1 to ONLY cols 2 and 7
  for (let c = 0; c < 9; c++) {
    if (c !== 2 && c !== 7) cands[1 * 9 + c] &= ~(1 << 5);
    if (c !== 2 && c !== 7) cands[6 * 9 + c] &= ~(1 << 5);
  }
  // Ensure no naked singles trigger first (all cells have >=2 candidates)
  const xStep = findNextLogicalStep(xBoard, { variant: 'classic' }, cands);
  assert.equal(xStep.technique, 'x_wing');
  assert.ok(xStep.eliminations.some((e) => e.digit === 5 && (e.cell % 9 === 2 || e.cell % 9 === 7)));
  assert.ok(computeCandidates(g.puzzle).length === 81);
});

test('Killer combinations helper returns accurate unique combinations', () => {
  assert.deepEqual(getKillerCombinations(17, 2, new Set()), [[8, 9]]);
  assert.deepEqual(getKillerCombinations(12, 3, [1, 2]), [[3, 4, 5]]);
  assert.deepEqual(getKillerCombinations(10, 3, [1, 2]), []);
});

test('Sync code round-trip preserves Chinese nickname and detects tampering', () => {
  const sample = {
    name: '小于',
    pinHash: null,
    theme: 'blush',
    soundEnabled: true,
    mistakeLimitEnabled: false,
    autoRemoveNotes: true,
    highlightSameDigits: true,
    honorStart3000: true,
    levels: { classic: 12, killer: 4, diagonal: 2 },
    dailyCompleted: { '2026-12-14': { timeSec: 185, mistakes: 0, hintsUsed: 1 } },
    stats: { 'classic:hard': { played: 12, won: 12, bestTimeSec: 160, totalTimeSec: 2200, currentStreak: 12, bestStreak: 12, zeroMistakeWins: 9 } },
  };
  const code = encodeSyncCode(sample);
  assert.ok(code.startsWith('XY1-'));
  const decoded = decodeSyncCode(code);
  assert.equal(decoded.name, '小于');
  assert.equal(decoded.levels.classic, 12);
  assert.equal(decoded.theme, 'blush');

  // Tamper 1 character in payload
  const tampered = code.slice(0, 8) + (code[8] === 'A' ? 'B' : 'A') + code.slice(9);
  assert.throws(() => decodeSyncCode(tampered), /校验失败/);
});

test('Account store honorStart3000 displays level 3001+ and advances cleanly', () => {
  const acc = createOrLoginAccount({ name: '小于', honorStart3000: true });
  assert.equal(getDisplayLevel(acc, 'classic'), 3001);
  assert.equal(getDisplayLevel(acc, 'killer'), 1);
  const res = recordVictory(acc.id, {
    variant: 'classic',
    difficulty: 'hard',
    elapsedSec: 120,
    mistakes: 0,
    hintsUsed: 0,
    isLevelProgression: true,
  });
  assert.equal(getDisplayLevel(res.account, 'classic'), 3002);
});
