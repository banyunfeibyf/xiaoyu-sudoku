/**
 * High-speed bitmask Sudoku solver & constraint engine
 * Supports: 'classic', 'diagonal' (X-Sudoku), and 'killer'.
 */

export const ALL_MASK = 0x3fe; // bits 1..9

export const ROW_UNITS = Array.from({ length: 9 }, (_, r) =>
  Array.from({ length: 9 }, (_, c) => r * 9 + c)
);

export const COL_UNITS = Array.from({ length: 9 }, (_, c) =>
  Array.from({ length: 9 }, (_, r) => r * 9 + c)
);

export const BOX_UNITS = Array.from({ length: 9 }, (_, b) => {
  const br = Math.floor(b / 3) * 3;
  const bc = (b % 3) * 3;
  const cells = [];
  for (let dr = 0; dr < 3; dr++) {
    for (let dc = 0; dc < 3; dc++) {
      cells.push((br + dr) * 9 + (bc + dc));
    }
  }
  return cells;
});

export const DIAG_MAIN = Array.from({ length: 9 }, (_, i) => i * 9 + i);
export const DIAG_ANTI = Array.from({ length: 9 }, (_, i) => i * 9 + (8 - i));
export const DIAG_UNITS = [DIAG_MAIN, DIAG_ANTI];

export const ALL_CLASSIC_UNITS = [
  ...ROW_UNITS.map((cells, i) => ({ type: 'row', index: i, labelZh: `第 ${i + 1} 行`, cells })),
  ...COL_UNITS.map((cells, i) => ({ type: 'col', index: i, labelZh: `第 ${i + 1} 列`, cells })),
  ...BOX_UNITS.map((cells, i) => ({ type: 'box', index: i, labelZh: `第 ${i + 1} 宫`, cells })),
];

export const ALL_DIAGONAL_UNITS = [
  ...ALL_CLASSIC_UNITS,
  { type: 'diag', index: 0, labelZh: '主对角线', cells: DIAG_MAIN },
  { type: 'diag', index: 1, labelZh: '副对角线', cells: DIAG_ANTI },
];

function buildPeers(includeDiagonals) {
  const peers = Array.from({ length: 81 }, () => []);
  for (let i = 0; i < 81; i++) {
    const r = Math.floor(i / 9);
    const c = i % 9;
    const br = Math.floor(r / 3) * 3;
    const bc = Math.floor(c / 3) * 3;
    const set = new Set();
    for (let k = 0; k < 9; k++) {
      set.add(r * 9 + k);
      set.add(k * 9 + c);
    }
    for (let dr = 0; dr < 3; dr++) {
      for (let dc = 0; dc < 3; dc++) {
        set.add((br + dr) * 9 + (bc + dc));
      }
    }
    if (includeDiagonals) {
      if (r === c) DIAG_MAIN.forEach((cell) => set.add(cell));
      if (r + c === 8) DIAG_ANTI.forEach((cell) => set.add(cell));
    }
    set.delete(i);
    peers[i] = Array.from(set);
  }
  return peers;
}

const CLASSIC_PEERS = buildPeers(false);
const DIAGONAL_PEERS = buildPeers(true);

export function getPeers(idx, variant = 'classic') {
  return variant === 'diagonal' ? DIAGONAL_PEERS[idx] : CLASSIC_PEERS[idx];
}

export function getUnits(variant = 'classic') {
  return variant === 'diagonal' ? ALL_DIAGONAL_UNITS : ALL_CLASSIC_UNITS;
}

export function buildCageLookup(cages) {
  if (!cages || cages.length === 0) return null;
  const map = new Array(81).fill(null);
  for (const cage of cages) {
    for (const idx of cage.cells) {
      map[idx] = cage;
    }
  }
  return map;
}

export function popcount(mask) {
  let m = mask;
  let count = 0;
  while (m) {
    m &= m - 1;
    count++;
  }
  return count;
}

export function maskToDigits(mask) {
  const out = [];
  for (let d = 1; d <= 9; d++) {
    if (mask & (1 << d)) out.push(d);
  }
  return out;
}

export function singleBitToDigit(mask) {
  for (let d = 1; d <= 9; d++) {
    if (mask === 1 << d) return d;
  }
  return 0;
}

function minMaxSumFromMask(mask, k) {
  if (k === 0) return [0, 0];
  let minSum = 0;
  let count = 0;
  for (let d = 1; d <= 9 && count < k; d++) {
    if (mask & (1 << d)) {
      minSum += d;
      count++;
    }
  }
  if (count < k) return [Infinity, -Infinity];
  let maxSum = 0;
  count = 0;
  for (let d = 9; d >= 1 && count < k; d--) {
    if (mask & (1 << d)) {
      maxSum += d;
      count++;
    }
  }
  return [minSum, maxSum];
}

export function getLegalMaskForCell(board, idx, variant = 'classic', cageByCell = null) {
  const peers = getPeers(idx, variant);
  let used = 0;
  for (let i = 0; i < peers.length; i++) {
    const v = board[peers[i]];
    if (v) used |= 1 << v;
  }
  let mask = ALL_MASK & ~used;

  if (variant === 'killer' && cageByCell) {
    const cage = cageByCell[idx];
    if (cage) {
      let cageUsed = 0;
      let cageSum = 0;
      let emptyCount = 0;
      for (let i = 0; i < cage.cells.length; i++) {
        const ci = cage.cells[i];
        const v = board[ci];
        if (v) {
          if (cageUsed & (1 << v)) return 0; // duplicate already in cage
          cageUsed |= 1 << v;
          cageSum += v;
        } else {
          emptyCount++;
        }
      }
      mask &= ~cageUsed;
      const availAfterBase = ALL_MASK & ~cageUsed;
      const remCellsAfter = emptyCount - 1;
      let filtered = 0;
      for (let d = 1; d <= 9; d++) {
        if (!(mask & (1 << d))) continue;
        const remSum = cage.sum - cageSum - d;
        if (remCellsAfter === 0) {
          if (remSum === 0) filtered |= 1 << d;
        } else {
          const [minS, maxS] = minMaxSumFromMask(availAfterBase & ~(1 << d), remCellsAfter);
          if (remSum >= minS && remSum <= maxS) {
            filtered |= 1 << d;
          }
        }
      }
      mask = filtered;
    }
  }

  return mask;
}

/**
 * Solve a board or count up to `limit` solutions.
 */
export function countSolutions(boardInput, options = {}, limit = 2) {
  const variant = options.variant || 'classic';
  const cages = options.cages || null;
  const maxNodes = options.maxNodes || 400000;
  const cageByCell = cages ? buildCageLookup(cages) : null;
  const board = boardInput.slice();
  let solutions = 0;
  let nodes = 0;
  let firstSolution = null;

  function search() {
    if (solutions >= limit || nodes >= maxNodes) return;
    nodes++;

    let bestIdx = -1;
    let bestMask = 0;
    let bestCount = 10;

    for (let i = 0; i < 81; i++) {
      if (board[i] !== 0) continue;
      const mask = getLegalMaskForCell(board, i, variant, cageByCell);
      if (mask === 0) return; // contradiction
      const cnt = popcount(mask);
      if (cnt < bestCount) {
        bestCount = cnt;
        bestIdx = i;
        bestMask = mask;
        if (cnt === 1) break;
      }
    }

    if (bestIdx === -1) {
      solutions++;
      if (!firstSolution) firstSolution = board.slice();
      return;
    }

    for (let d = 1; d <= 9; d++) {
      if (!(bestMask & (1 << d))) continue;
      board[bestIdx] = d;
      search();
      board[bestIdx] = 0;
      if (solutions >= limit || nodes >= maxNodes) return;
    }
  }

  search();
  return { count: solutions, solution: firstSolution, aborted: nodes >= maxNodes, nodes };
}

export function solveSudoku(boardInput, options = {}) {
  const res = countSolutions(boardInput, options, 1);
  return res.count >= 1 ? res.solution : null;
}

export function isValidMove(board, idx, val, options = {}) {
  if (val < 1 || val > 9) return false;
  const variant = options.variant || 'classic';
  const cageByCell = options.cages ? buildCageLookup(options.cages) : null;
  const saved = board[idx];
  board[idx] = 0;
  const mask = getLegalMaskForCell(board, idx, variant, cageByCell);
  board[idx] = saved;
  return Boolean(mask & (1 << val));
}

/**
 * Returns Set of cell indices currently violating standard or variant constraints.
 */
export function findConflicts(board, options = {}) {
  const variant = options.variant || 'classic';
  const units = getUnits(variant);
  const conflicts = new Set();

  for (const unit of units) {
    const seen = new Map();
    for (const idx of unit.cells) {
      const v = board[idx];
      if (!v) continue;
      if (seen.has(v)) {
        conflicts.add(idx);
        conflicts.add(seen.get(v));
      } else {
        seen.set(v, idx);
      }
    }
  }

  if (variant === 'killer' && options.cages) {
    for (const cage of options.cages) {
      const seen = new Map();
      let sum = 0;
      let filled = 0;
      for (const idx of cage.cells) {
        const v = board[idx];
        if (!v) continue;
        filled++;
        sum += v;
        if (seen.has(v)) {
          conflicts.add(idx);
          conflicts.add(seen.get(v));
        } else {
          seen.set(v, idx);
        }
      }
      const allFilled = filled === cage.cells.length;
      if ((allFilled && sum !== cage.sum) || (!allFilled && sum >= cage.sum)) {
        for (const idx of cage.cells) {
          if (board[idx]) conflicts.add(idx);
        }
      }
    }
  }

  return conflicts;
}

export function verifySolvedBoard(board, options = {}) {
  if (!board || board.length !== 81) return false;
  for (let i = 0; i < 81; i++) {
    if (board[i] < 1 || board[i] > 9) return false;
  }
  const conflicts = findConflicts(board, options);
  if (conflicts.size > 0) return false;

  if (options.variant === 'killer' && options.cages) {
    const covered = new Set();
    for (const cage of options.cages) {
      let sum = 0;
      const digits = new Set();
      for (const idx of cage.cells) {
        covered.add(idx);
        sum += board[idx];
        digits.add(board[idx]);
      }
      if (sum !== cage.sum || digits.size !== cage.cells.length) return false;
    }
    if (covered.size !== 81) return false;
  }
  return true;
}
