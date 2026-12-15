/**
 * Renders and updates the 9x9 Sudoku grid, candidate notes, SVG Diagonal accents,
 * and mathematically exact inset dashed SVG Killer cage boundaries.
 */

import { findConflicts } from '../engine/solver.js';

function buildCageSvgPaths(cages) {
  if (!cages || cages.length === 0) return '';
  const inset = 6.5;
  const parts = [];

  for (const cage of cages) {
    const cellSet = new Set(cage.cells);
    const has = (r, c) => r >= 0 && r < 9 && c >= 0 && c < 9 && cellSet.has(r * 9 + c);

    for (const idx of cage.cells) {
      const r = Math.floor(idx / 9);
      const c = idx % 9;
      const top = has(r - 1, c);
      const bottom = has(r + 1, c);
      const left = has(r, c - 1);
      const right = has(r, c + 1);
      const topLeft = has(r - 1, c - 1);
      const topRight = has(r - 1, c + 1);
      const bottomLeft = has(r + 1, c - 1);
      const bottomRight = has(r + 1, c + 1);

      const x0 = c * 100;
      const x1 = (c + 1) * 100;
      const y0 = r * 100;
      const y1 = (r + 1) * 100;

      if (!top) {
        const sx = !left ? x0 + inset : topLeft ? x0 - inset : x0;
        const ex = !right ? x1 - inset : topRight ? x1 + inset : x1;
        parts.push(`M${sx} ${y0 + inset}H${ex}`);
      }
      if (!bottom) {
        const sx = !left ? x0 + inset : bottomLeft ? x0 - inset : x0;
        const ex = !right ? x1 - inset : bottomRight ? x1 + inset : x1;
        parts.push(`M${sx} ${y1 - inset}H${ex}`);
      }
      if (!left) {
        const sy = !top ? y0 + inset : topLeft ? y0 - inset : y0;
        const ey = !bottom ? y1 - inset : bottomLeft ? y1 + inset : y1;
        parts.push(`M${x0 + inset} ${sy}V${ey}`);
      }
      if (!right) {
        const sy = !top ? y0 + inset : topRight ? y0 - inset : y0;
        const ey = !bottom ? y1 - inset : bottomRight ? y1 + inset : y1;
        parts.push(`M${x1 - inset} ${sy}V${ey}`);
      }
    }
  }

  return `<path d="${parts.join(' ')}" fill="none" stroke="var(--killer-stroke)" stroke-width="2.1" stroke-dasharray="5.5 4.2" stroke-linecap="round"/>`;
}

function buildDiagonalSvg() {
  return `
    <line x1="16" y1="16" x2="884" y2="884" stroke="var(--diag-line)" stroke-width="2.2" stroke-dasharray="6 6" />
    <line x1="884" y1="16" x2="16" y2="884" stroke="var(--diag-line)" stroke-width="2.2" stroke-dasharray="6 6" />
  `;
}

export function createBoardDom(container, { variant, cages, onSelectCell }) {
  container.innerHTML = '';

  const gridEl = document.createElement('div');
  gridEl.className = `sudoku-grid variant-${variant}`;
  gridEl.setAttribute('role', 'grid');
  gridEl.setAttribute('aria-label', '数独棋盘');

  const anchorSumMap = new Map();
  if (variant === 'killer' && cages) {
    for (const cage of cages) {
      anchorSumMap.set(cage.anchorCell, cage.sum);
    }
  }

  const cells = [];
  for (let i = 0; i < 81; i++) {
    const r = Math.floor(i / 9);
    const c = i % 9;
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = 'sudoku-cell';
    cell.dataset.idx = String(i);
    if (c === 2 || c === 5) cell.classList.add('box-right');
    if (r === 2 || r === 5) cell.classList.add('box-bottom');
    if (variant === 'diagonal' && (r === c || r + c === 8)) {
      cell.classList.add('is-diag');
    }
    if (anchorSumMap.has(i)) {
      cell.classList.add('has-cage-sum');
      const sumBadge = document.createElement('span');
      sumBadge.className = 'cage-sum';
      sumBadge.textContent = String(anchorSumMap.get(i));
      cell.appendChild(sumBadge);
    }

    const valueEl = document.createElement('span');
    valueEl.className = 'cell-value';
    cell.appendChild(valueEl);

    const notesEl = document.createElement('div');
    notesEl.className = 'notes-grid';
    const noteSpans = [];
    for (let d = 1; d <= 9; d++) {
      const sp = document.createElement('span');
      sp.className = 'note-digit';
      sp.dataset.digit = String(d);
      notesEl.appendChild(sp);
      noteSpans.push(sp);
    }
    cell.appendChild(notesEl);

    cell.addEventListener('click', () => onSelectCell(i));
    gridEl.appendChild(cell);
    cells.push({ el: cell, valueEl, notesEl, noteSpans });
  }

  container.appendChild(gridEl);

  // SVG overlay for Killer cages & Diagonal lines
  if (variant === 'killer' || variant === 'diagonal') {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 900 900');
    svg.setAttribute('class', 'board-svg-overlay');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = variant === 'killer' ? buildCageSvgPaths(cages) : buildDiagonalSvg();
    container.appendChild(svg);
  }

  return { gridEl, cells };
}

export function updateBoardDom(boardDom, state, settings) {
  const {
    puzzle,
    board,
    solution,
    notes,
    variant,
    cages,
    selectedCell,
    activeDigit,
    hint,
    pulseCells,
    errorFlashCell,
    isPaused,
  } = state;

  const conflicts = findConflicts(board, { variant, cages });
  const selRow = selectedCell !== null ? Math.floor(selectedCell / 9) : -1;
  const selCol = selectedCell !== null ? selectedCell % 9 : -1;
  const selBox =
    selectedCell !== null ? Math.floor(selRow / 3) * 3 + Math.floor(selCol / 3) : -1;
  const selOnMainDiag = selectedCell !== null && selRow === selCol;
  const selOnAntiDiag = selectedCell !== null && selRow + selCol === 8;

  let activeCageSet = null;
  if (variant === 'killer' && cages && selectedCell !== null) {
    const found = cages.find((cg) => cg.cells.includes(selectedCell));
    if (found) activeCageSet = new Set(found.cells);
  }

  const highlightDigit =
    settings.highlightSameDigits !== false
      ? activeDigit || (selectedCell !== null && board[selectedCell] ? board[selectedCell] : 0)
      : 0;

  const hintEvidenceSet = hint?.evidenceCells ? new Set(hint.evidenceCells) : null;
  const hintTarget = hint?.targetCell ?? -1;

  for (let i = 0; i < 81; i++) {
    const { el, valueEl, notesEl, noteSpans } = boardDom.cells[i];
    const r = Math.floor(i / 9);
    const c = i % 9;
    const b = Math.floor(r / 3) * 3 + Math.floor(c / 3);
    const val = board[i];
    const isGiven = puzzle[i] !== 0;

    el.classList.toggle('is-given', isGiven);
    el.classList.toggle('is-entry', !isGiven && val !== 0);
    el.classList.toggle('is-selected', i === selectedCell);

    const isPeer =
      selectedCell !== null &&
      i !== selectedCell &&
      (r === selRow ||
        c === selCol ||
        b === selBox ||
        (variant === 'diagonal' && ((selOnMainDiag && r === c) || (selOnAntiDiag && r + c === 8))) ||
        (activeCageSet && activeCageSet.has(i)));
    el.classList.toggle('is-peer', Boolean(isPeer));

    const isSameDigit = highlightDigit > 0 && val === highlightDigit && i !== selectedCell;
    el.classList.toggle('is-same-digit', isSameDigit);

    const isConflict =
      !isGiven &&
      val !== 0 &&
      (conflicts.has(i) || (solution && val !== solution[i]));
    el.classList.toggle('is-error', isConflict);

    const isConflictPeer =
      !isConflict &&
      val !== 0 &&
      conflicts.has(i);
    el.classList.toggle('is-conflict-peer', isConflictPeer);

    el.classList.toggle('is-hint-target', i === hintTarget);
    el.classList.toggle('is-hint-evidence', Boolean(hintEvidenceSet && hintEvidenceSet.has(i) && i !== hintTarget));
    el.classList.toggle('is-pulse', Boolean(pulseCells && pulseCells.has(i)));
    el.classList.toggle('is-shake', i === errorFlashCell);

    if (isPaused) {
      valueEl.textContent = '';
      notesEl.style.display = 'none';
      continue;
    }

    if (val !== 0) {
      valueEl.textContent = String(val);
      valueEl.style.display = 'flex';
      notesEl.style.display = 'none';
    } else {
      valueEl.textContent = '';
      valueEl.style.display = 'none';
      const cellNotes = notes[i];
      if (cellNotes && cellNotes.length > 0) {
        notesEl.style.display = 'grid';
        for (let d = 1; d <= 9; d++) {
          const sp = noteSpans[d - 1];
          const hasNote = cellNotes.includes(d);
          sp.textContent = hasNote ? String(d) : '';
          sp.classList.toggle('is-note-match', hasNote && highlightDigit === d);
        }
      } else {
        notesEl.style.display = 'none';
      }
    }
  }
}
