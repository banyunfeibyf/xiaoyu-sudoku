/**
 * Human-style Sudoku logical deduction solver, difficulty grader, and Smart Hint engine.
 */

import {
  ALL_MASK,
  BOX_UNITS,
  COL_UNITS,
  ROW_UNITS,
  buildCageLookup,
  getLegalMaskForCell,
  getPeers,
  getUnits,
  maskToDigits,
  popcount,
  singleBitToDigit,
} from './solver.js';

export function computeCandidates(board, options = {}) {
  const variant = options.variant || 'classic';
  const cageByCell = options.cages ? buildCageLookup(options.cages) : null;
  const cands = new Array(81).fill(0);
  for (let i = 0; i < 81; i++) {
    if (board[i] === 0) {
      cands[i] = getLegalMaskForCell(board, i, variant, cageByCell);
    }
  }
  return cands;
}

function cellName(idx) {
  const r = Math.floor(idx / 9) + 1;
  const c = (idx % 9) + 1;
  return `R${r}C${c}`;
}

function findNakedSingle(board, cands) {
  for (let i = 0; i < 81; i++) {
    if (board[i] !== 0) continue;
    if (popcount(cands[i]) === 1) {
      const val = singleBitToDigit(cands[i]);
      return {
        technique: 'naked_single',
        titleZh: '唯一余数 · Naked Single',
        tier: 1,
        targetCell: i,
        value: val,
        eliminations: [],
        evidenceCells: [i],
        explanationZh: `格 ${cellName(i)} 受到同行、同列与同宫数字约束，仅剩唯一候选数字 ${val}。`,
      };
    }
  }
  return null;
}

function findHiddenSingle(board, cands, variant) {
  const units = getUnits(variant);
  for (const unit of units) {
    for (let d = 1; d <= 9; d++) {
      const bit = 1 << d;
      let target = -1;
      let count = 0;
      for (const idx of unit.cells) {
        if (board[idx] === d) {
          count = 0;
          break;
        }
        if (board[idx] === 0 && (cands[idx] & bit)) {
          target = idx;
          count++;
          if (count > 1) break;
        }
      }
      if (count === 1) {
        return {
          technique: 'hidden_single',
          titleZh: `${unit.labelZh}排除 · Hidden Single`,
          tier: 1,
          targetCell: target,
          value: d,
          eliminations: [],
          evidenceCells: unit.cells.filter((c) => board[c] !== 0 || c === target),
          explanationZh: `在${unit.labelZh}中，数字 ${d} 只有格 ${cellName(target)} 可以填入。`,
        };
      }
    }
  }
  return null;
}

function findKillerSingle(board, cages) {
  if (!cages) return null;
  for (const cage of cages) {
    let emptyCell = -1;
    let emptyCount = 0;
    let sum = 0;
    for (const idx of cage.cells) {
      if (board[idx] === 0) {
        emptyCell = idx;
        emptyCount++;
      } else {
        sum += board[idx];
      }
    }
    if (emptyCount === 1) {
      const val = cage.sum - sum;
      if (val >= 1 && val <= 9) {
        return {
          technique: 'killer_single',
          titleZh: '杀手笼余数 · Cage Sum',
          tier: 1,
          targetCell: emptyCell,
          value: val,
          eliminations: [],
          evidenceCells: cage.cells.slice(),
          explanationZh: `该虚线笼总和为 ${cage.sum}，已有数字之和为 ${sum}，因此 ${cellName(emptyCell)} 必为 ${val}。`,
        };
      }
    }
  }
  return null;
}

function findLockedCandidates(board, cands) {
  // Pointing: in a box, all occurrences of d lie in one row or col -> eliminate d from rest of that row/col
  for (let b = 0; b < 9; b++) {
    const boxCells = BOX_UNITS[b];
    for (let d = 1; d <= 9; d++) {
      const bit = 1 << d;
      const hits = [];
      for (const idx of boxCells) {
        if (board[idx] === 0 && (cands[idx] & bit)) hits.push(idx);
      }
      if (hits.length < 2 || hits.length > 3) continue;
      const rows = new Set(hits.map((i) => Math.floor(i / 9)));
      if (rows.size === 1) {
        const r = [...rows][0];
        const elims = [];
        for (const idx of ROW_UNITS[r]) {
          if (!boxCells.includes(idx) && board[idx] === 0 && (cands[idx] & bit)) {
            elims.push({ cell: idx, digit: d });
          }
        }
        if (elims.length > 0) {
          return {
            technique: 'locked_candidates',
            titleZh: '区块指向排除 · Pointing',
            tier: 2,
            targetCell: elims[0].cell,
            value: 0,
            eliminations: elims,
            evidenceCells: hits,
            explanationZh: `第 ${b + 1} 宫内数字 ${d} 均落在第 ${r + 1} 行，故可删去该行宫外格子的候选数 ${d}。`,
          };
        }
      }
      const cols = new Set(hits.map((i) => i % 9));
      if (cols.size === 1) {
        const c = [...cols][0];
        const elims = [];
        for (const idx of COL_UNITS[c]) {
          if (!boxCells.includes(idx) && board[idx] === 0 && (cands[idx] & bit)) {
            elims.push({ cell: idx, digit: d });
          }
        }
        if (elims.length > 0) {
          return {
            technique: 'locked_candidates',
            titleZh: '区块指向排除 · Pointing',
            tier: 2,
            targetCell: elims[0].cell,
            value: 0,
            eliminations: elims,
            evidenceCells: hits,
            explanationZh: `第 ${b + 1} 宫内数字 ${d} 均落在第 ${c + 1} 列，故可删去该列宫外格子的候选数 ${d}。`,
          };
        }
      }
    }
  }

  // Claiming: in a row/col, all occurrences of d lie in one box -> eliminate from rest of that box
  const lineUnits = [
    ...ROW_UNITS.map((cells, idx) => ({ label: `第 ${idx + 1} 行`, cells })),
    ...COL_UNITS.map((cells, idx) => ({ label: `第 ${idx + 1} 列`, cells })),
  ];
  for (const line of lineUnits) {
    for (let d = 1; d <= 9; d++) {
      const bit = 1 << d;
      const hits = [];
      for (const idx of line.cells) {
        if (board[idx] === 0 && (cands[idx] & bit)) hits.push(idx);
      }
      if (hits.length < 2 || hits.length > 3) continue;
      const boxes = new Set(
        hits.map((i) => Math.floor(Math.floor(i / 9) / 3) * 3 + Math.floor((i % 9) / 3))
      );
      if (boxes.size === 1) {
        const b = [...boxes][0];
        const elims = [];
        for (const idx of BOX_UNITS[b]) {
          if (!line.cells.includes(idx) && board[idx] === 0 && (cands[idx] & bit)) {
            elims.push({ cell: idx, digit: d });
          }
        }
        if (elims.length > 0) {
          return {
            technique: 'locked_candidates',
            titleZh: '行列区块锁定 · Claiming',
            tier: 2,
            targetCell: elims[0].cell,
            value: 0,
            eliminations: elims,
            evidenceCells: hits,
            explanationZh: `${line.label}的候选数 ${d} 全部集中在第 ${b + 1} 宫，可从该宫其他格中删去 ${d}。`,
          };
        }
      }
    }
  }
  return null;
}

function findNakedPair(board, cands, variant) {
  const units = getUnits(variant);
  for (const unit of units) {
    const bivalues = unit.cells.filter((i) => board[i] === 0 && popcount(cands[i]) === 2);
    for (let a = 0; a < bivalues.length; a++) {
      for (let b = a + 1; b < bivalues.length; b++) {
        const c1 = bivalues[a];
        const c2 = bivalues[b];
        if (cands[c1] !== cands[c2]) continue;
        const pairMask = cands[c1];
        const digits = maskToDigits(pairMask);
        const elims = [];
        for (const idx of unit.cells) {
          if (idx === c1 || idx === c2 || board[idx] !== 0) continue;
          const overlap = cands[idx] & pairMask;
          if (overlap) {
            for (const d of maskToDigits(overlap)) {
              elims.push({ cell: idx, digit: d });
            }
          }
        }
        if (elims.length > 0) {
          return {
            technique: 'naked_pair',
            titleZh: '显性数对 · Naked Pair',
            tier: 2,
            targetCell: elims[0].cell,
            value: 0,
            eliminations: elims,
            evidenceCells: [c1, c2],
            explanationZh: `${unit.labelZh}中 ${cellName(c1)} 与 ${cellName(c2)} 仅含候选数 {${digits.join(',')}}，同单元其余格可删去这两个数字。`,
          };
        }
      }
    }
  }
  return null;
}

function findHiddenPair(board, cands, variant) {
  const units = getUnits(variant);
  for (const unit of units) {
    const digitPositions = Array.from({ length: 10 }, () => []);
    for (const idx of unit.cells) {
      if (board[idx] !== 0) continue;
      for (let d = 1; d <= 9; d++) {
        if (cands[idx] & (1 << d)) digitPositions[d].push(idx);
      }
    }
    for (let d1 = 1; d1 <= 9; d1++) {
      if (digitPositions[d1].length !== 2) continue;
      for (let d2 = d1 + 1; d2 <= 9; d2++) {
        if (digitPositions[d2].length !== 2) continue;
        if (
          digitPositions[d1][0] === digitPositions[d2][0] &&
          digitPositions[d1][1] === digitPositions[d2][1]
        ) {
          const [c1, c2] = digitPositions[d1];
          const keepMask = (1 << d1) | (1 << d2);
          const elims = [];
          for (const idx of [c1, c2]) {
            const extra = cands[idx] & ~keepMask;
            for (const d of maskToDigits(extra)) {
              elims.push({ cell: idx, digit: d });
            }
          }
          if (elims.length > 0) {
            return {
              technique: 'hidden_pair',
              titleZh: '隐性数对 · Hidden Pair',
              tier: 3,
              targetCell: elims[0].cell,
              value: 0,
              eliminations: elims,
              evidenceCells: [c1, c2],
              explanationZh: `${unit.labelZh}中数字 {${d1},${d2}} 只能填入 ${cellName(c1)} 和 ${cellName(c2)}，可清除这两格中的其他候选数。`,
            };
          }
        }
      }
    }
  }
  return null;
}

function findNakedTriple(board, cands, variant) {
  const units = getUnits(variant);
  for (const unit of units) {
    const candidates = unit.cells.filter((i) => {
      const cnt = board[i] === 0 ? popcount(cands[i]) : 0;
      return cnt >= 2 && cnt <= 3;
    });
    if (candidates.length < 3) continue;
    for (let a = 0; a < candidates.length; a++) {
      for (let b = a + 1; b < candidates.length; b++) {
        for (let c = b + 1; c < candidates.length; c++) {
          const i1 = candidates[a];
          const i2 = candidates[b];
          const i3 = candidates[c];
          const union = cands[i1] | cands[i2] | cands[i3];
          if (popcount(union) !== 3) continue;
          const elims = [];
          for (const idx of unit.cells) {
            if (idx === i1 || idx === i2 || idx === i3 || board[idx] !== 0) continue;
            const overlap = cands[idx] & union;
            for (const d of maskToDigits(overlap)) {
              elims.push({ cell: idx, digit: d });
            }
          }
          if (elims.length > 0) {
            const digits = maskToDigits(union);
            return {
              technique: 'naked_triple',
              titleZh: '显性三数组 · Naked Triple',
              tier: 3,
              targetCell: elims[0].cell,
              value: 0,
              eliminations: elims,
              evidenceCells: [i1, i2, i3],
              explanationZh: `${unit.labelZh}中 ${cellName(i1)}、${cellName(i2)}、${cellName(i3)} 构成三数组 {${digits.join(',')}}，其余格可删去这些候选数。`,
            };
          }
        }
      }
    }
  }
  return null;
}

function findXWing(board, cands) {
  for (let d = 1; d <= 9; d++) {
    const bit = 1 << d;
    // Row-based X-Wing
    const rowHits = [];
    for (let r = 0; r < 9; r++) {
      const cols = [];
      for (let c = 0; c < 9; c++) {
        const idx = r * 9 + c;
        if (board[idx] === 0 && (cands[idx] & bit)) cols.push(c);
      }
      if (cols.length === 2) rowHits.push({ r, cols });
    }
    for (let i = 0; i < rowHits.length; i++) {
      for (let j = i + 1; j < rowHits.length; j++) {
        if (rowHits[i].cols[0] === rowHits[j].cols[0] && rowHits[i].cols[1] === rowHits[j].cols[1]) {
          const r1 = rowHits[i].r;
          const r2 = rowHits[j].r;
          const [c1, c2] = rowHits[i].cols;
          const elims = [];
          for (let r = 0; r < 9; r++) {
            if (r === r1 || r === r2) continue;
            for (const c of [c1, c2]) {
              const idx = r * 9 + c;
              if (board[idx] === 0 && (cands[idx] & bit)) {
                elims.push({ cell: idx, digit: d });
              }
            }
          }
          if (elims.length > 0) {
            return {
              technique: 'x_wing',
              titleZh: 'X-Wing 矩形删减',
              tier: 4,
              targetCell: elims[0].cell,
              value: 0,
              eliminations: elims,
              evidenceCells: [r1 * 9 + c1, r1 * 9 + c2, r2 * 9 + c1, r2 * 9 + c2],
              explanationZh: `数字 ${d} 在第 ${r1 + 1}、${r2 + 1} 行均只出现在第 ${c1 + 1}、${c2 + 1} 列，形成 X-Wing，可删去这两列其余格的候选数 ${d}。`,
            };
          }
        }
      }
    }

    // Col-based X-Wing
    const colHits = [];
    for (let c = 0; c < 9; c++) {
      const rows = [];
      for (let r = 0; r < 9; r++) {
        const idx = r * 9 + c;
        if (board[idx] === 0 && (cands[idx] & bit)) rows.push(r);
      }
      if (rows.length === 2) colHits.push({ c, rows });
    }
    for (let i = 0; i < colHits.length; i++) {
      for (let j = i + 1; j < colHits.length; j++) {
        if (colHits[i].rows[0] === colHits[j].rows[0] && colHits[i].rows[1] === colHits[j].rows[1]) {
          const c1 = colHits[i].c;
          const c2 = colHits[j].c;
          const [r1, r2] = colHits[i].rows;
          const elims = [];
          for (let c = 0; c < 9; c++) {
            if (c === c1 || c === c2) continue;
            for (const r of [r1, r2]) {
              const idx = r * 9 + c;
              if (board[idx] === 0 && (cands[idx] & bit)) {
                elims.push({ cell: idx, digit: d });
              }
            }
          }
          if (elims.length > 0) {
            return {
              technique: 'x_wing',
              titleZh: 'X-Wing 矩形删减',
              tier: 4,
              targetCell: elims[0].cell,
              value: 0,
              eliminations: elims,
              evidenceCells: [r1 * 9 + c1, r1 * 9 + c2, r2 * 9 + c1, r2 * 9 + c2],
              explanationZh: `数字 ${d} 在第 ${c1 + 1}、${c2 + 1} 列均只出现在第 ${r1 + 1}、${r2 + 1} 行，形成 X-Wing，可删去这两行其余格的候选数 ${d}。`,
            };
          }
        }
      }
    }
  }
  return null;
}

function findXYWing(board, cands, variant) {
  const bivalues = [];
  for (let i = 0; i < 81; i++) {
    if (board[i] === 0 && popcount(cands[i]) === 2) bivalues.push(i);
  }
  for (const pivot of bivalues) {
    const [x, y] = maskToDigits(cands[pivot]);
    const pivotPeers = new Set(getPeers(pivot, variant));
    const wingCandidates = bivalues.filter((c) => c !== pivot && pivotPeers.has(c));

    for (let i = 0; i < wingCandidates.length; i++) {
      for (let j = i + 1; j < wingCandidates.length; j++) {
        const w1 = wingCandidates[i];
        const w2 = wingCandidates[j];
        const m1 = cands[w1];
        const m2 = cands[w2];
        if (m1 === m2 || m1 === cands[pivot] || m2 === cands[pivot]) continue;

        const zMask = m1 & m2;
        if (popcount(zMask) !== 1) continue;
        const z = singleBitToDigit(zMask);
        if (z === x || z === y) continue;

        const hasX = (m1 === ((1 << x) | (1 << z)) && m2 === ((1 << y) | (1 << z))) ||
                     (m2 === ((1 << x) | (1 << z)) && m1 === ((1 << y) | (1 << z)));
        if (!hasX) continue;

        const w1Peers = new Set(getPeers(w1, variant));
        const w2Peers = getPeers(w2, variant);
        const elims = [];
        for (const idx of w2Peers) {
          if (idx !== pivot && w1Peers.has(idx) && board[idx] === 0 && (cands[idx] & (1 << z))) {
            elims.push({ cell: idx, digit: z });
          }
        }
        if (elims.length > 0) {
          return {
            technique: 'xy_wing',
            titleZh: 'XY-Wing 翼形删减',
            tier: 5,
            targetCell: elims[0].cell,
            value: 0,
            eliminations: elims,
            evidenceCells: [pivot, w1, w2],
            explanationZh: `枢纽格 ${cellName(pivot)} {${x},${y}} 联动两翼 ${cellName(w1)} 与 ${cellName(w2)}，共同指向数字 ${z}，两翼公共影响格可删去候选数 ${z}。`,
          };
        }
      }
    }
  }
  return null;
}

function findSkyscraper(board, cands, variant) {
  for (let d = 1; d <= 9; d++) {
    const bit = 1 << d;
    const rowPairs = [];
    for (let r = 0; r < 9; r++) {
      const cols = [];
      for (let c = 0; c < 9; c++) {
        const idx = r * 9 + c;
        if (board[idx] === 0 && (cands[idx] & bit)) cols.push(c);
      }
      if (cols.length === 2) rowPairs.push({ r, cols });
    }
    for (let i = 0; i < rowPairs.length; i++) {
      for (let j = i + 1; j < rowPairs.length; j++) {
        const a = rowPairs[i];
        const b = rowPairs[j];
        let sharedCol = -1;
        let tip1 = -1;
        let tip2 = -1;
        if (a.cols[0] === b.cols[0] && a.cols[1] !== b.cols[1]) {
          sharedCol = a.cols[0];
          tip1 = a.r * 9 + a.cols[1];
          tip2 = b.r * 9 + b.cols[1];
        } else if (a.cols[1] === b.cols[1] && a.cols[0] !== b.cols[0]) {
          sharedCol = a.cols[1];
          tip1 = a.r * 9 + a.cols[0];
          tip2 = b.r * 9 + b.cols[0];
        } else {
          continue;
        }
        const p1 = new Set(getPeers(tip1, variant));
        const p2 = getPeers(tip2, variant);
        const elims = [];
        for (const idx of p2) {
          if (p1.has(idx) && board[idx] === 0 && (cands[idx] & bit)) {
            elims.push({ cell: idx, digit: d });
          }
        }
        if (elims.length > 0) {
          return {
            technique: 'skyscraper',
            titleZh: '摩天楼链 · Skyscraper',
            tier: 5,
            targetCell: elims[0].cell,
            value: 0,
            eliminations: elims,
            evidenceCells: [a.r * 9 + sharedCol, b.r * 9 + sharedCol, tip1, tip2],
            explanationZh: `数字 ${d} 在第 ${a.r + 1}、${b.r + 1} 行形成摩天楼结构（底座第 ${sharedCol + 1} 列），同时被楼顶 ${cellName(tip1)} 与 ${cellName(tip2)} 看到的格子可删去 ${d}。`,
          };
        }
      }
    }
  }
  return null;
}

export function findNextLogicalStep(board, options = {}, customCands = null) {
  const variant = options.variant || 'classic';
  const cands = customCands ? customCands : computeCandidates(board, options);

  return (
    findNakedSingle(board, cands) ||
    findHiddenSingle(board, cands, variant) ||
    (variant === 'killer' ? findKillerSingle(board, options.cages) : null) ||
    findLockedCandidates(board, cands) ||
    findNakedPair(board, cands, variant) ||
    findHiddenPair(board, cands, variant) ||
    findNakedTriple(board, cands, variant) ||
    findXWing(board, cands) ||
    findXYWing(board, cands, variant) ||
    findSkyscraper(board, cands, variant)
  );
}

/**
 * Grade puzzle difficulty by simulating human logic deduction.
 */
export function gradePuzzle(boardInput, options = {}) {
  const board = boardInput.slice();
  const cands = computeCandidates(board, options);
  const variant = options.variant || 'classic';
  let maxTier = 1;
  const techniquesUsed = new Set();

  for (let iter = 0; iter < 400; iter++) {
    let remaining = 0;
    for (let i = 0; i < 81; i++) if (board[i] === 0) remaining++;
    if (remaining === 0) {
      return { maxTier, techniquesUsed: Array.from(techniquesUsed), solvedByLogic: true };
    }

    const step = findNextLogicalStep(board, options, cands);
    if (!step) {
      return {
        maxTier: Math.max(maxTier, 5),
        techniquesUsed: Array.from(techniquesUsed),
        solvedByLogic: false,
      };
    }

    techniquesUsed.add(step.technique);
    if (step.tier > maxTier) maxTier = step.tier;

    if (step.value > 0) {
      board[step.targetCell] = step.value;
      cands[step.targetCell] = 0;
      const bit = 1 << step.value;
      for (const peer of getPeers(step.targetCell, variant)) {
        cands[peer] &= ~bit;
      }
    } else if (step.eliminations.length > 0) {
      let changed = false;
      for (const e of step.eliminations) {
        const bit = 1 << e.digit;
        if (cands[e.cell] & bit) {
          cands[e.cell] &= ~bit;
          changed = true;
        }
      }
      if (!changed) break;
    } else {
      break;
    }
  }

  return { maxTier, techniquesUsed: Array.from(techniquesUsed), solvedByLogic: false };
}

/**
 * Smart Hint for interactive gameplay:
 * - Detects wrong entries first
 * - Runs logical deduction (accumulating eliminations internally if needed to find a concrete placement,
 *   while exposing the key logical insight!)
 * - Gracefully falls back to most-constrained solved cell if extreme AIC is required
 */
export function getSmartHint(boardInput, solution, options = {}) {
  const board = boardInput.slice();

  // 1. Check if any filled cell contradicts the unique solution
  for (let i = 0; i < 81; i++) {
    if (board[i] !== 0 && solution && board[i] !== solution[i]) {
      return {
        technique: 'mistake_alert',
        titleZh: '先纠正冲突格',
        tier: 0,
        targetCell: i,
        value: 0,
        eliminations: [],
        evidenceCells: [i],
        explanationZh: `格 ${cellName(i)} 当前所填数字 ${board[i]} 与唯一解冲突，建议先擦除或修改此格。`,
      };
    }
  }

  const cands = computeCandidates(board, options);

  // Intersect with player's existing pencil marks only if the true solution stays preserved
  if (Array.isArray(options.userNotes)) {
    for (let i = 0; i < 81; i++) {
      if (board[i] !== 0) continue;
      const noteArr = options.userNotes[i];
      if (!Array.isArray(noteArr) || noteArr.length === 0) continue;
      let noteMask = 0;
      for (const d of noteArr) {
        if (d >= 1 && d <= 9) noteMask |= 1 << d;
      }
      const intersected = cands[i] & noteMask;
      if (intersected && (!solution || (intersected & (1 << solution[i])))) {
        cands[i] = intersected;
      }
    }
  }

  // Run bounded deduction loop until we unlock a concrete placement (prevents infinite loops on eliminations)
  let firstElim = null;
  for (let iter = 0; iter < 40; iter++) {
    const step = findNextLogicalStep(board, options, cands);
    if (!step) break;

    if (step.value > 0) {
      if (firstElim) {
        return {
          ...step,
          tier: Math.max(step.tier, firstElim.tier),
          evidenceCells: Array.from(new Set([...(firstElim.evidenceCells || []), ...(step.evidenceCells || [])])),
          explanationZh: `先经由「${firstElim.titleZh}」缩减候选后，${step.explanationZh}`,
        };
      }
      return step;
    }

    if (step.eliminations && step.eliminations.length > 0) {
      if (!firstElim) firstElim = step;
      let changed = false;
      for (const e of step.eliminations) {
        const bit = 1 << e.digit;
        if (cands[e.cell] & bit) {
          cands[e.cell] &= ~bit;
          changed = true;
        }
      }
      if (!changed) break;
    } else {
      break;
    }
  }

  // Fallback for extreme Master boards beyond Skyscraper: find minimum-candidate empty cell
  let bestCell = -1;
  let bestCnt = 10;
  for (let i = 0; i < 81; i++) {
    if (board[i] !== 0) continue;
    const cnt = popcount(cands[i]);
    if (cnt < bestCnt) {
      bestCnt = cnt;
      bestCell = i;
    }
  }

  if (bestCell !== -1 && solution) {
    const val = solution[bestCell];
    return {
      technique: 'deductive_breakthrough',
      titleZh: '高阶强弱链突破',
      tier: 5,
      targetCell: bestCell,
      value: val,
      eliminations: [],
      evidenceCells: [bestCell],
      explanationZh: `此局已进入高阶多链推理区，${cellName(bestCell)} 为当前强约束突破口（唯一合法解为 ${val}）。`,
    };
  }

  return null;
}
