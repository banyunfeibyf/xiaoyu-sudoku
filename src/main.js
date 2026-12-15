/**
 * Application bootstrap & state controller for 小于数独.
 */

import { generatePuzzle, VARIANT_INFO } from './engine/generator.js';
import { computeCandidates, getSmartHint } from './engine/logicSolver.js';
import { BOX_UNITS, COL_UNITS, DIAG_ANTI, DIAG_MAIN, ROW_UNITS, getPeers, maskToDigits, verifySolvedBoard } from './engine/solver.js';
import {
  clearActiveGame,
  createOrLoginAccount,
  exportAccountSyncCode,
  getActiveAccount,
  getDisplayLevel,
  importAccountFromSyncCode,
  listAccounts,
  loginExistingById,
  logoutAccount,
  recordLoss,
  recordVictory,
  saveActiveGame,
  updateAccount,
} from './state/store.js';
import { createBoardDom, updateBoardDom } from './ui/boardRenderer.js';
import { launchConfetti } from './ui/confetti.js';
import { sound } from './ui/sound.js';
import {
  THEMES,
  formatTime,
  renderCalendarModal,
  renderContextBanner,
  renderGameOverModal,
  renderGameShell,
  renderHomeView,
  renderImportSyncModal,
  renderKillerCombosModal,
  renderLoginView,
  renderMoreToolsModal,
  renderSettingsModal,
  renderVictoryModal,
} from './ui/views.js';

const appEl = document.getElementById('app');
const toastContainer = document.getElementById('toast-container');

const state = {
  account: getActiveAccount(),
  view: 'login', // 'login' | 'home' | 'game'
  selectedVariant: 'classic',
  selectedDifficulty: 'hard',
  loginError: '',
  pendingChallenge: parseChallengeFromUrl(),
  game: null,
  boardDom: null,
  modalHtml: '',
  timerHandle: null,
};

function parseChallengeFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const mode = params.get('mode');
  const seed = params.get('seed');
  const VALID_MODES = ['classic', 'killer', 'diagonal'];
  const VALID_DIFFS = ['easy', 'medium', 'hard', 'expert', 'master'];
  if (!mode || !seed || !VALID_MODES.includes(mode)) return null;
  let diff = VALID_DIFFS.includes(params.get('diff')) ? params.get('diff') : 'medium';
  if (mode !== 'classic' && diff === 'master') diff = 'expert';
  const cleanSeed = String(seed).trim().slice(0, 64);
  if (!cleanSeed) return null;
  const from = String(params.get('from') || '好友').trim().slice(0, 16) || '好友';
  const rawTime = params.get('time');
  const parsedTime = rawTime !== null ? Number(rawTime) : NaN;
  const time = Number.isFinite(parsedTime) && parsedTime > 0 && parsedTime <= 86400 ? Math.floor(parsedTime) : null;
  return { variant: mode, difficulty: diff, seed: cleanSeed, from, time };
}

function clearChallengeUrlParams() {
  if (window.location.search) {
    const cleanUrl = `${window.location.origin}${window.location.pathname}`;
    window.history.replaceState({}, '', cleanUrl);
  }
}

function applyTheme(themeId) {
  const valid = THEMES.find((t) => t.id === themeId) || THEMES[0];
  document.documentElement.setAttribute('data-theme', valid.id);
  const meta = document.getElementById('meta-theme-color');
  if (meta) meta.setAttribute('content', valid.metaColor);
}

function showToast(msg) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  toastContainer.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 2400);
}

function stopTimer() {
  if (state.timerHandle) {
    clearInterval(state.timerHandle);
    state.timerHandle = null;
  }
}

function startTimer() {
  stopTimer();
  state.timerHandle = setInterval(() => {
    if (
      document.hidden ||
      !state.game ||
      state.view !== 'game' ||
      state.game.isPaused ||
      state.game.isCompleted ||
      state.game.isFailed
    ) {
      return;
    }
    state.game.elapsedSec += 1;
    const timerText = document.getElementById('timer-text');
    if (timerText) timerText.textContent = formatTime(state.game.elapsedSec);
    if (state.game.elapsedSec % 5 === 0) {
      persistCurrentGame();
    }
  }, 1000);
}

function persistCurrentGame() {
  if (!state.account || !state.game || state.game.isCompleted) return;
  const g = state.game;
  state.account = saveActiveGame(state.account.id, {
    variant: g.variant,
    difficulty: g.difficulty,
    seed: g.seed,
    levelNum: g.levelNum,
    displayLevel: g.displayLevel,
    dailyDate: g.dailyDate || null,
    challengeInfo: g.challengeInfo || null,
    puzzle: g.puzzle,
    solution: g.solution,
    cages: g.cages,
    board: g.board,
    notes: g.notes,
    undoStack: g.undoStack,
    elapsedSec: g.elapsedSec,
    mistakes: g.mistakes,
    hintsUsed: g.hintsUsed,
    isLevelProgression: Boolean(g.isLevelProgression),
  });
}

function createNewGame({ variant, difficulty, seed, levelNum, dailyDate = null, challengeInfo = null, isLevelProgression = false }) {
  const generated = generatePuzzle({ variant, difficulty, seed });
  const displayLevel = getDisplayLevel(state.account, variant, levelNum);

  state.game = {
    variant: generated.variant,
    difficulty: generated.difficulty,
    seed: generated.seed,
    levelNum,
    displayLevel,
    dailyDate,
    challengeInfo,
    isLevelProgression,
    puzzle: generated.puzzle,
    solution: generated.solution,
    cages: generated.cages,
    board: generated.puzzle.slice(),
    notes: Array.from({ length: 81 }, () => []),
    undoStack: [],
    selectedCell: generated.puzzle.findIndex((v) => v === 0),
    notesMode: false,
    fastMode: false,
    activeDigit: 0,
    elapsedSec: 0,
    mistakes: 0,
    hintsUsed: 0,
    hint: null,
    isPaused: false,
    isCompleted: false,
    isFailed: false,
    pulseCells: null,
    errorFlashCell: -1,
  };
  if (state.game.selectedCell === -1) state.game.selectedCell = 0;
  state.view = 'game';
  persistCurrentGame();
  render();
  startTimer();
}

function resumeSavedGame() {
  const saved = state.account?.activeGame;
  if (!saved) return;
  const isValid =
    Array.isArray(saved.board) &&
    saved.board.length === 81 &&
    Array.isArray(saved.puzzle) &&
    saved.puzzle.length === 81 &&
    Array.isArray(saved.solution) &&
    saved.solution.length === 81 &&
    ['classic', 'killer', 'diagonal'].includes(saved.variant);
  if (!isValid) {
    state.account = clearActiveGame(state.account.id);
    showToast('检测到异常存档，已自动清理');
    render();
    return;
  }
  const safeNotes =
    Array.isArray(saved.notes) && saved.notes.length === 81
      ? saved.notes.map((n) => (Array.isArray(n) ? n : []))
      : Array.from({ length: 81 }, () => []);
  const isLockedFail =
    state.account?.mistakeLimitEnabled !== false && (saved.mistakes || 0) >= 3;
  state.game = {
    ...saved,
    notes: safeNotes,
    undoStack: Array.isArray(saved.undoStack) ? saved.undoStack : [],
    selectedCell: saved.board.findIndex((v) => v === 0),
    notesMode: false,
    fastMode: false,
    activeDigit: 0,
    hint: null,
    isPaused: false,
    isCompleted: false,
    isFailed: isLockedFail,
    pulseCells: null,
    errorFlashCell: -1,
  };
  if (state.game.selectedCell === -1) state.game.selectedCell = 0;
  state.view = 'game';
  render();
  if (isLockedFail) {
    openModal(renderGameOverModal());
  } else {
    startTimer();
  }
}

function pushUndoSnapshot() {
  const g = state.game;
  g.undoStack.push({
    board: g.board.slice(),
    notes: g.notes.map((n) => n.slice()),
  });
  if (g.undoStack.length > 80) g.undoStack.shift();
}

function checkUnitCompletions(idx) {
  const g = state.game;
  const r = Math.floor(idx / 9);
  const c = idx % 9;
  const b = Math.floor(r / 3) * 3 + Math.floor(c / 3);
  const units = [ROW_UNITS[r], COL_UNITS[c], BOX_UNITS[b]];
  if (g.variant === 'diagonal') {
    if (r === c) units.push(DIAG_MAIN);
    if (r + c === 8) units.push(DIAG_ANTI);
  }
  if (g.variant === 'killer' && g.cages) {
    const cage = g.cages.find((cg) => cg.cells.includes(idx));
    if (cage) units.push(cage.cells);
  }
  const completed = new Set();

  for (const unit of units) {
    let ok = true;
    for (const ci of unit) {
      if (g.board[ci] === 0 || g.board[ci] !== g.solution[ci]) {
        ok = false;
        break;
      }
    }
    if (ok) {
      for (const ci of unit) completed.add(ci);
    }
  }
  return completed;
}

function applyDigitToCell(idx, digit) {
  const g = state.game;
  if (!g || g.isPaused || g.isCompleted || g.isFailed) return;
  if (g.puzzle[idx] !== 0) return;

  if (g.notesMode) {
    if (g.board[idx] !== 0) {
      if (g.solution && g.board[idx] !== g.solution[idx]) {
        pushUndoSnapshot();
        g.board[idx] = 0;
      } else {
        return;
      }
    } else {
      pushUndoSnapshot();
    }
    const list = g.notes[idx];
    const pos = list.indexOf(digit);
    if (pos >= 0) list.splice(pos, 1);
    else {
      list.push(digit);
      list.sort((a, b) => a - b);
    }
    g.hint = null;
    sound.note();
    persistCurrentGame();
    refreshGameUi();
    return;
  }

  // Normal placement: tapping the same wrong digit clears it cleanly
  if (g.board[idx] === digit) {
    if (g.solution && digit !== g.solution[idx]) {
      pushUndoSnapshot();
      g.board[idx] = 0;
      g.hint = null;
      sound.erase();
      persistCurrentGame();
      refreshGameUi();
    }
    return;
  }
  pushUndoSnapshot();
  g.board[idx] = digit;
  g.notes[idx] = [];
  g.hint = null;

  if (g.solution && digit !== g.solution[idx]) {
    g.mistakes += 1;
    g.errorFlashCell = idx;
    sound.error();
    setTimeout(() => {
      if (state.game) {
        state.game.errorFlashCell = -1;
        refreshGameUi();
      }
    }, 380);

    if (state.account.mistakeLimitEnabled !== false && g.mistakes >= 3) {
      g.isFailed = true;
      stopTimer();
      persistCurrentGame();
      refreshGameUi();
      openModal(renderGameOverModal());
      return;
    }
  } else {
    sound.place();
    if (state.account.autoRemoveNotes !== false) {
      for (const peer of getPeers(idx, g.variant)) {
        const pNotes = g.notes[peer];
        const pos = pNotes.indexOf(digit);
        if (pos >= 0) pNotes.splice(pos, 1);
      }
      if (g.variant === 'killer' && g.cages) {
        const cage = g.cages.find((cg) => cg.cells.includes(idx));
        if (cage) {
          for (const ci of cage.cells) {
            const cNotes = g.notes[ci];
            const pos = cNotes.indexOf(digit);
            if (pos >= 0) cNotes.splice(pos, 1);
          }
        }
      }
    }

    const pulse = checkUnitCompletions(idx);
    if (pulse.size > 0) {
      g.pulseCells = pulse;
      sound.unitComplete();
      setTimeout(() => {
        if (state.game) {
          state.game.pulseCells = null;
          refreshGameUi();
        }
      }, 600);
    }
  }

  persistCurrentGame();
  refreshGameUi();
  checkVictory();
}

function checkVictory() {
  const g = state.game;
  if (!g || g.isCompleted) return;
  if (!verifySolvedBoard(g.board, { variant: g.variant, cages: g.cages })) return;

  g.isCompleted = true;
  stopTimer();
  sound.victory();
  launchConfetti(state.account.theme);

  const res = recordVictory(state.account.id, {
    variant: g.variant,
    difficulty: g.difficulty,
    elapsedSec: g.elapsedSec,
    mistakes: g.mistakes,
    hintsUsed: g.hintsUsed,
    dailyDate: g.dailyDate,
    isLevelProgression: g.isLevelProgression,
  });
  state.account = res.account;
  openModal(renderVictoryModal({ game: g, victoryMeta: res }));
}

function handleCellClick(idx) {
  const g = state.game;
  if (!g || g.isPaused || g.isCompleted || g.isFailed) return;
  g.selectedCell = idx;

  if (g.fastMode && g.activeDigit > 0) {
    const isEditableEmptyOrWrong =
      g.puzzle[idx] === 0 &&
      (g.board[idx] === 0 || (g.solution && g.board[idx] !== g.solution[idx]));
    if (isEditableEmptyOrWrong) {
      applyDigitToCell(idx, g.activeDigit);
      return;
    }
    if (g.board[idx] > 0) {
      g.activeDigit = g.board[idx];
    }
  }
  refreshGameUi();
}

function handleNumKey(digit) {
  const g = state.game;
  if (!g || g.isPaused || g.isCompleted || g.isFailed) return;

  if (g.fastMode) {
    g.activeDigit = g.activeDigit === digit ? 0 : digit;
    refreshGameUi();
    return;
  }

  if (g.selectedCell !== null) {
    applyDigitToCell(g.selectedCell, digit);
  }
}

function refreshGameUi() {
  const g = state.game;
  if (!g || state.view !== 'game' || !state.boardDom) return;

  updateBoardDom(state.boardDom, g, state.account);

  const strip = document.getElementById('context-strip');
  if (strip) strip.innerHTML = renderContextBanner({ game: g });

  const mistakesEl = document.getElementById('metric-mistakes');
  if (mistakesEl) {
    const text =
      state.account.mistakeLimitEnabled !== false ? `${g.mistakes}/3` : `${g.mistakes}`;
    mistakesEl.textContent = `失误 ${text}`;
    mistakesEl.classList.toggle(
      'is-warn',
      g.mistakes >= 2 && state.account.mistakeLimitEnabled !== false
    );
  }

  const pauseCurtain = document.getElementById('pause-curtain');
  if (pauseCurtain) {
    pauseCurtain.style.display = g.isPaused ? 'flex' : 'none';
  }

  const btnNotes = document.getElementById('btn-notes');
  const badgeNotes = document.getElementById('badge-notes');
  if (btnNotes && badgeNotes) {
    btnNotes.classList.toggle('is-active', g.notesMode);
    badgeNotes.style.display = g.notesMode ? 'inline-block' : 'none';
  }

  const btnFast = document.getElementById('btn-fast');
  const badgeFast = document.getElementById('badge-fast');
  if (btnFast && badgeFast) {
    btnFast.classList.toggle('is-active', g.fastMode);
    badgeFast.style.display = g.fastMode ? 'inline-block' : 'none';
  }

  // Remaining count per digit 1..9 (exclude erroneous player entries)
  const counts = new Array(10).fill(0);
  for (let i = 0; i < 81; i++) {
    const v = g.board[i];
    if (v > 0 && (g.puzzle[i] !== 0 || !g.solution || v === g.solution[i])) {
      counts[v]++;
    }
  }
  for (let d = 1; d <= 9; d++) {
    const keyBtn = document.querySelector(`.num-key[data-digit="${d}"]`);
    const remEl = document.getElementById(`rem-${d}`);
    const rem = Math.max(0, 9 - counts[d]);
    if (remEl) remEl.textContent = rem === 0 ? '✓' : String(rem);
    if (keyBtn) {
      keyBtn.classList.toggle('is-done', rem === 0);
      keyBtn.classList.toggle('is-locked', g.fastMode && g.activeDigit === d);
    }
  }
}

function openModal(html) {
  state.modalHtml = renderModalRoot(html);
  renderModalLayer();
}

function renderModalRoot(wrappedHtml) {
  return wrappedHtml;
}

function closeModal() {
  state.modalHtml = '';
  renderModalLayer();
}

function renderModalLayer() {
  let layer = document.getElementById('modal-layer');
  if (!layer) {
    layer = document.createElement('div');
    layer.id = 'modal-layer';
    document.body.appendChild(layer);
  }
  layer.innerHTML = state.modalHtml;
}

function render() {
  const theme = state.account?.theme || document.documentElement.getAttribute('data-theme') || 'ivory';
  applyTheme(theme);
  sound.setEnabled(state.account?.soundEnabled !== false);

  if (!state.account) {
    state.view = 'login';
    stopTimer();
    appEl.innerHTML = renderLoginView({
      accounts: listAccounts(),
      currentTheme: theme,
      loginError: state.loginError,
      pendingChallenge: state.pendingChallenge,
    });
    const form = document.getElementById('login-form');
    if (form) {
      form.addEventListener('submit', handleLoginSubmit);
    }
    return;
  }

  if (state.view === 'game' && state.game) {
    appEl.innerHTML = renderGameShell({ game: state.game, account: state.account });
    const mount = document.getElementById('board-mount');
    state.boardDom = createBoardDom(mount, {
      variant: state.game.variant,
      cages: state.game.cages,
      onSelectCell: handleCellClick,
    });
    refreshGameUi();
    return;
  }

  state.view = 'home';
  stopTimer();
  appEl.innerHTML = renderHomeView({
    account: state.account,
    selectedVariant: state.selectedVariant,
    selectedDifficulty: state.selectedDifficulty,
  });
}

function afterLoginSuccess() {
  state.loginError = '';
  if (state.pendingChallenge) {
    const ch = state.pendingChallenge;
    state.pendingChallenge = null;
    clearChallengeUrlParams();
    createNewGame({
      variant: ch.variant,
      difficulty: ch.difficulty,
      seed: ch.seed,
      levelNum: state.account.levels?.[ch.variant] || 1,
      challengeInfo: { from: ch.from, time: ch.time },
      isLevelProgression: false,
    });
    return;
  }
  state.view = 'home';
  render();
}

function handleLoginSubmit(e) {
  e.preventDefault();
  const name = document.getElementById('login-name')?.value || '';
  const pin = document.getElementById('login-pin')?.value || '';
  const honorStart3000 = Boolean(document.getElementById('login-honor3000')?.checked);
  try {
    state.account = createOrLoginAccount({ name, pin, honorStart3000 });
    afterLoginSuccess();
  } catch (err) {
    state.loginError = err.message || '登录失败';
    render();
  }
}

function copyText(text, okMsg) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => showToast(okMsg)).catch(() => fallbackCopy(text, okMsg));
  } else {
    fallbackCopy(text, okMsg);
  }
}

function fallbackCopy(text, okMsg) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    showToast(okMsg);
  } catch {
    showToast('请手动长按输入框复制');
  }
  ta.remove();
}

function handleAction(action, target) {
  switch (action) {
    case 'set-theme': {
      const nextTheme = target.dataset.theme;
      applyTheme(nextTheme);
      if (state.account) {
        state.account = updateAccount(state.account.id, { theme: nextTheme });
        if (state.modalHtml && target.closest('.modal-sheet')) {
          openModal(renderSettingsModal(state.account, exportAccountSyncCode(state.account)));
        } else if (state.view !== 'game') {
          render();
        }
      } else {
        render();
      }
      break;
    }

    case 'quick-login': {
      const id = target.dataset.id;
      const pin = document.getElementById('login-pin')?.value || '';
      try {
        state.account = loginExistingById(id, pin);
        afterLoginSuccess();
      } catch (err) {
        state.loginError = err.message;
        render();
      }
      break;
    }

    case 'select-variant': {
      state.selectedVariant = target.dataset.variant;
      if (state.selectedVariant !== 'classic' && state.selectedDifficulty === 'master') {
        state.selectedDifficulty = 'expert';
      }
      render();
      break;
    }

    case 'select-diff': {
      state.selectedDifficulty = target.dataset.diff;
      render();
      break;
    }

    case 'start-level': {
      const v = state.selectedVariant;
      const d =
        v !== 'classic' && state.selectedDifficulty === 'master'
          ? 'expert'
          : state.selectedDifficulty;
      const lvl = state.account.levels?.[v] || 1;
      const seed = `xiaoyu-${v}-${lvl}-${d}`;
      createNewGame({
        variant: v,
        difficulty: d,
        seed,
        levelNum: lvl,
        isLevelProgression: true,
      });
      break;
    }

    case 'start-daily': {
      const dateStr = target.dataset.date;
      closeModal();
      createNewGame({
        variant: 'classic',
        difficulty: 'hard',
        seed: `daily-${dateStr}`,
        levelNum: 1,
        dailyDate: dateStr,
        isLevelProgression: false,
      });
      break;
    }

    case 'resume-game': {
      resumeSavedGame();
      break;
    }

    case 'back-home': {
      closeModal();
      if (state.game?.isFailed && state.account) {
        state.account = recordLoss(state.account.id, {
          variant: state.game.variant,
          difficulty: state.game.difficulty,
        });
        state.game = null;
      } else {
        persistCurrentGame();
      }
      state.view = 'home';
      render();
      break;
    }

    case 'open-calendar': {
      openModal(renderCalendarModal(state.account));
      break;
    }

    case 'open-settings': {
      openModal(renderSettingsModal(state.account, exportAccountSyncCode(state.account)));
      break;
    }

    case 'open-import-sync': {
      openModal(renderImportSyncModal());
      break;
    }

    case 'confirm-import-sync': {
      const raw = document.getElementById('sync-import-box')?.value || '';
      const verifyPin = document.getElementById('sync-import-pin')?.value || '';
      try {
        state.account = importAccountFromSyncCode(raw, { verifyPin });
        closeModal();
        showToast(`已恢复「${state.account.name}」的全部进度`);
        afterLoginSuccess();
      } catch (err) {
        openModal(renderImportSyncModal(err.message, err.code === 'PIN_REQUIRED', raw));
      }
      break;
    }

    case 'copy-sync-code': {
      const code = document.getElementById('sync-export-box')?.value || '';
      copyText(code, '已复制进度同步码');
      break;
    }

    case 'switch-account': {
      closeModal();
      logoutAccount();
      state.account = null;
      state.game = null;
      render();
      break;
    }

    case 'close-modal': {
      closeModal();
      break;
    }

    case 'close-modal-backdrop': {
      if (target && state.lastClickTarget === target && target.dataset.locked !== 'true') {
        closeModal();
      }
      break;
    }

    case 'revive-undo': {
      const g = state.game;
      if (!g) return;
      if (g.undoStack.length > 0) {
        const snap = g.undoStack.pop();
        g.board = snap.board;
        g.notes = snap.notes;
      } else {
        const errIdx = g.board.findIndex(
          (v, i) => g.puzzle[i] === 0 && v !== 0 && g.solution && v !== g.solution[i]
        );
        if (errIdx !== -1) g.board[errIdx] = 0;
      }
      g.mistakes = Math.max(0, g.mistakes - 1);
      g.isFailed = false;
      g.hint = null;
      closeModal();
      persistCurrentGame();
      refreshGameUi();
      startTimer();
      showToast('已撤销错格，可继续解题');
      break;
    }

    case 'revive-unlimited': {
      const g = state.game;
      if (!g || !state.account) return;
      state.account = updateAccount(state.account.id, { mistakeLimitEnabled: false });
      g.isFailed = false;
      g.hint = null;
      closeModal();
      persistCurrentGame();
      refreshGameUi();
      startTimer();
      showToast('已切换为无限试错模式，可继续解题');
      break;
    }

    case 'toggle-pause': {
      if (!state.game || state.game.isCompleted || state.game.isFailed) return;
      state.game.isPaused = !state.game.isPaused;
      refreshGameUi();
      break;
    }

    case 'num-key': {
      const digit = Number(target.dataset.digit);
      handleNumKey(digit);
      break;
    }

    case 'undo': {
      const g = state.game;
      if (!g || g.isPaused || g.isCompleted) return;
      if (g.isFailed) {
        handleAction('revive-undo', target);
        return;
      }
      if (g.undoStack.length === 0) return;
      const snap = g.undoStack.pop();
      g.board = snap.board;
      g.notes = snap.notes;
      g.hint = null;
      sound.erase();
      persistCurrentGame();
      refreshGameUi();
      break;
    }

    case 'erase': {
      const g = state.game;
      if (!g || g.isPaused || g.isCompleted || g.isFailed || g.selectedCell === null) return;
      const idx = g.selectedCell;
      if (g.puzzle[idx] !== 0) return;
      if (g.board[idx] === 0 && g.notes[idx].length === 0) return;
      pushUndoSnapshot();
      g.board[idx] = 0;
      g.notes[idx] = [];
      g.hint = null;
      sound.erase();
      persistCurrentGame();
      refreshGameUi();
      break;
    }

    case 'toggle-notes': {
      if (!state.game || state.game.isCompleted || state.game.isFailed) return;
      state.game.notesMode = !state.game.notesMode;
      refreshGameUi();
      break;
    }

    case 'toggle-fast': {
      if (!state.game || state.game.isCompleted || state.game.isFailed) return;
      state.game.fastMode = !state.game.fastMode;
      if (!state.game.fastMode) state.game.activeDigit = 0;
      refreshGameUi();
      break;
    }

    case 'smart-hint': {
      const g = state.game;
      if (!g || g.isPaused || g.isCompleted || g.isFailed) return;
      const hint = getSmartHint(g.board, g.solution, {
        variant: g.variant,
        cages: g.cages,
        userNotes: g.notes,
      });
      if (!hint) {
        showToast('当前盘面已全部完成');
        return;
      }
      g.hint = hint;
      g.hintsUsed += 1;
      g.selectedCell = hint.targetCell;
      persistCurrentGame();
      refreshGameUi();
      break;
    }

    case 'apply-hint': {
      const g = state.game;
      const h = g?.hint;
      if (!h || g.isCompleted || g.isFailed) return;
      if (h.technique === 'mistake_alert') {
        pushUndoSnapshot();
        g.board[h.targetCell] = 0;
        g.hint = null;
        sound.erase();
        persistCurrentGame();
        refreshGameUi();
        return;
      }
      if (h.value > 0) {
        const wasNotes = g.notesMode;
        g.notesMode = false;
        applyDigitToCell(h.targetCell, h.value);
        g.notesMode = wasNotes;
        return;
      }
      if (h.eliminations && h.eliminations.length > 0) {
        pushUndoSnapshot();
        for (const e of h.eliminations) {
          if (g.notes[e.cell] && g.notes[e.cell].length > 0) {
            g.notes[e.cell] = g.notes[e.cell].filter((d) => d !== e.digit);
          }
        }
        g.hint = null;
        sound.note();
        persistCurrentGame();
        refreshGameUi();
      }
      break;
    }

    case 'dismiss-hint': {
      if (state.game) {
        state.game.hint = null;
        refreshGameUi();
      }
      break;
    }

    case 'open-killer-combos': {
      const g = state.game;
      if (!g || !g.cages || g.selectedCell === null) return;
      const cage = g.cages.find((c) => c.cells.includes(g.selectedCell));
      if (cage) openModal(renderKillerCombosModal(cage, g.board));
      break;
    }

    case 'open-more-tools': {
      if (state.game) openModal(renderMoreToolsModal(state.game));
      break;
    }

    case 'auto-fill-notes': {
      const g = state.game;
      if (!g || g.isCompleted || g.isFailed) return;
      pushUndoSnapshot();
      let ignoredWrong = false;
      const cleanBoard = g.board.map((v, i) => {
        if (g.puzzle[i] === 0 && v !== 0 && g.solution && v !== g.solution[i]) {
          ignoredWrong = true;
          return 0;
        }
        return v;
      });
      const cands = computeCandidates(cleanBoard, { variant: g.variant, cages: g.cages });
      for (let i = 0; i < 81; i++) {
        if (g.board[i] === 0) {
          g.notes[i] = maskToDigits(cands[i]);
        }
      }
      closeModal();
      sound.note();
      persistCurrentGame();
      refreshGameUi();
      showToast(ignoredWrong ? '已生成全部合法候选数（已排除错格干扰）' : '已生成全部合法候选数');
      break;
    }

    case 'share-pk': {
      const g = state.game;
      if (!g) return;
      const url = new URL(`${window.location.origin}${window.location.pathname}`);
      url.searchParams.set('mode', g.variant);
      url.searchParams.set('diff', g.difficulty);
      url.searchParams.set('seed', g.seed);
      url.searchParams.set('from', state.account.name);
      if (g.isCompleted) url.searchParams.set('time', String(g.elapsedSec));
      closeModal();
      copyText(url.toString(), '已复制同题 PK 链接，发给 TA 即可同盘开战');
      break;
    }

    case 'restart-game': {
      const g = state.game;
      if (!g) return;
      closeModal();
      if (g.isFailed && state.account) {
        state.account = recordLoss(state.account.id, {
          variant: g.variant,
          difficulty: g.difficulty,
        });
      }
      createNewGame({
        variant: g.variant,
        difficulty: g.difficulty,
        seed: g.seed,
        levelNum: g.levelNum,
        dailyDate: g.dailyDate,
        challengeInfo: g.challengeInfo,
        isLevelProgression: g.isLevelProgression,
      });
      break;
    }

    case 'open-calendar-after-win': {
      closeModal();
      state.view = 'home';
      render();
      openModal(renderCalendarModal(state.account));
      break;
    }

    case 'next-level': {
      const g = state.game;
      if (!g) return;
      closeModal();
      const v = g.variant;
      const nextLvl = state.account.levels?.[v] || (g.levelNum + 1);
      createNewGame({
        variant: v,
        difficulty: g.difficulty,
        seed: `xiaoyu-${v}-${nextLvl}-${g.difficulty}`,
        levelNum: nextLvl,
        isLevelProgression: true,
      });
      break;
    }
  }
}

document.addEventListener('click', (e) => {
  const actionEl = e.target.closest('[data-action]');
  if (!actionEl) return;
  state.lastClickTarget = e.target;
  handleAction(actionEl.dataset.action, actionEl);
});

document.addEventListener('change', (e) => {
  const settingKey = e.target.dataset?.setting;
  if (!settingKey || !state.account) return;
  const val = Boolean(e.target.checked);
  state.account = updateAccount(state.account.id, { [settingKey]: val });
  sound.setEnabled(state.account.soundEnabled !== false);
  if (settingKey === 'mistakeLimitEnabled' && state.game) {
    if (!val && state.game.isFailed) {
      state.game.isFailed = false;
      closeModal();
      persistCurrentGame();
      startTimer();
    } else if (val && state.game.mistakes >= 3) {
      state.game.mistakes = 2;
      persistCurrentGame();
      showToast('已开启 3 次失误上限（当前余 1 次机会）');
    }
  }
  if (state.view === 'game') refreshGameUi();
});

document.addEventListener('keydown', (e) => {
  if (state.view !== 'game' || !state.game || state.modalHtml) return;
  const g = state.game;
  if (e.key >= '1' && e.key <= '9') {
    handleNumKey(Number(e.key));
  } else if (e.key === 'Backspace' || e.key === 'Delete') {
    handleAction('erase', document.body);
  } else if (e.key.toLowerCase() === 'n') {
    handleAction('toggle-notes', document.body);
  } else if (e.key.toLowerCase() === 'f') {
    handleAction('toggle-fast', document.body);
  } else if (e.key.toLowerCase() === 'z' && (e.ctrlKey || e.metaKey || !e.shiftKey)) {
    handleAction('undo', document.body);
  } else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
    e.preventDefault();
    const cur = g.selectedCell ?? 0;
    let r = Math.floor(cur / 9);
    let c = cur % 9;
    if (e.key === 'ArrowUp') r = (r + 8) % 9;
    if (e.key === 'ArrowDown') r = (r + 1) % 9;
    if (e.key === 'ArrowLeft') c = (c + 8) % 9;
    if (e.key === 'ArrowRight') c = (c + 1) % 9;
    g.selectedCell = r * 9 + c;
    refreshGameUi();
  }
});

// Boot
if (state.account && state.pendingChallenge) {
  afterLoginSuccess();
} else {
  render();
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
