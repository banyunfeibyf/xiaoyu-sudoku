const { DIFFICULTIES, VARIANT_INFO, generatePuzzle, getKillerCombinations } = require('../../engine/generator');
const { computeCandidates, getSmartHint } = require('../../engine/logicSolver');
const {
  BOX_UNITS,
  COL_UNITS,
  DIAG_ANTI,
  DIAG_MAIN,
  ROW_UNITS,
  findConflicts,
  getPeers,
  maskToDigits,
  verifySolvedBoard,
} = require('../../engine/solver');
const {
  clearActiveGame,
  getActiveAccount,
  getDisplayLevel,
  recordLoss,
  recordVictory,
  saveActiveGame,
  updateAccount,
} = require('../../utils/store');
const { THEMES, applyNavTheme, formatTime, haptic } = require('../../utils/themes');

function parseChallengeParams(query) {
  if (!query || !query.mode || !query.seed) return null;
  const VALID_MODES = ['classic', 'killer', 'diagonal'];
  const VALID_DIFFS = ['easy', 'medium', 'hard', 'expert', 'master'];
  if (!VALID_MODES.includes(query.mode)) return null;
  let diff = VALID_DIFFS.includes(query.diff) ? query.diff : 'medium';
  if (query.mode !== 'classic' && diff === 'master') diff = 'expert';
  const cleanSeed = decodeURIComponent(String(query.seed)).trim().slice(0, 64);
  if (!cleanSeed) return null;
  const from = decodeURIComponent(String(query.from || '好友')).trim().slice(0, 16) || '好友';
  const parsedTime = query.time !== undefined ? Number(query.time) : NaN;
  const time = Number.isFinite(parsedTime) && parsedTime > 0 && parsedTime <= 86400 ? Math.floor(parsedTime) : null;
  return { variant: query.mode, difficulty: diff, seed: cleanSeed, from, time };
}

function computeCageLayout(cages) {
  const layout = Array.from({ length: 81 }, () => ({ sum: '', cls: '' }));
  if (!cages || cages.length === 0) return layout;
  for (const cage of cages) {
    const cellSet = new Set(cage.cells);
    const has = (r, c) => r >= 0 && r < 9 && c >= 0 && c < 9 && cellSet.has(r * 9 + c);
    for (const idx of cage.cells) {
      const r = Math.floor(idx / 9);
      const c = idx % 9;
      const clsList = [];
      if (!has(r - 1, c)) clsList.push('ct');
      if (!has(r + 1, c)) clsList.push('cb');
      if (!has(r, c - 1)) clsList.push('cl');
      if (!has(r, c + 1)) clsList.push('cr');
      layout[idx] = {
        sum: idx === cage.anchorCell ? String(cage.sum) : '',
        cls: clsList.join(' '),
      };
    }
  }
  return layout;
}

Page({
  data: {
    theme: 'ivory',
    themes: THEMES,
    account: null,
    variantLabel: '经典数独',
    subLabel: '',
    mistakesText: '0/3',
    mistakesWarn: false,
    timerText: '00:00',
    isPaused: false,
    notesMode: false,
    fastMode: false,
    activeDigit: 0,
    cells: [],
    numKeys: [],
    contextMode: 'default', // 'hint' | 'failed' | 'wrong' | 'killer' | 'challenge' | 'default'
    contextText: '',
    hintView: null,
    killerInfo: null,
    showMoreModal: false,
    showSettingsModal: false,
    showKillerCombos: false,
    killerCombosData: { targetSum: 0, remSum: 0, emptyCount: 0, usedText: '', combos: [] },
    showGameOverModal: false,
    showVictoryModal: false,
    victoryView: null,
    gameSeed: '',
    isDaily: false,
  },

  _game: null,
  _cageLayout: null,
  _timerHandle: null,
  _pulseTimer: null,

  onLoad(options) {
    const query = options || {};
    const app = typeof getApp === 'function' ? getApp() : null;
    const challengeFromQuery = parseChallengeParams(query);
    const pendingChallenge = challengeFromQuery || (query.challenge === '1' ? app?.globalData?.pendingChallenge : null);
    if (pendingChallenge && app?.globalData) {
      app.globalData.pendingChallenge = pendingChallenge;
    }

    const account = getActiveAccount();
    if (!account) {
      wx.redirectTo({ url: '/pages/login/login' });
      return;
    }

    if (app?.globalData) app.globalData.pendingChallenge = null;
    applyNavTheme(account.theme);
    this.setData({ theme: account.theme, account });

    if (pendingChallenge) {
      this._startNewGame({
        variant: pendingChallenge.variant,
        difficulty: pendingChallenge.difficulty,
        seed: pendingChallenge.seed,
        levelNum: (account.levels && account.levels[pendingChallenge.variant]) || 1,
        challengeInfo: { from: pendingChallenge.from, time: pendingChallenge.time },
        isLevelProgression: false,
      });
      return;
    }

    if (query.resume === '1' && account.activeGame) {
      this._resumeSavedGame(account);
      return;
    }

    if (query.daily) {
      const dateStr = /^\d{4}-\d{2}-\d{2}$/.test(query.daily) ? query.daily : '';
      if (dateStr) {
        this._startNewGame({
          variant: 'classic',
          difficulty: 'hard',
          seed: `daily-${dateStr}`,
          levelNum: 1,
          dailyDate: dateStr,
          isLevelProgression: false,
        });
        return;
      }
    }

    const VALID_MODES = ['classic', 'killer', 'diagonal'];
    const VALID_DIFFS = ['easy', 'medium', 'hard', 'expert', 'master'];
    const v = VALID_MODES.includes(query.mode) ? query.mode : 'classic';
    let d = VALID_DIFFS.includes(query.diff) ? query.diff : 'hard';
    if (v !== 'classic' && d === 'master') d = 'expert';
    const lvl = (account.levels && account.levels[v]) || 1;
    this._startNewGame({
      variant: v,
      difficulty: d,
      seed: `xiaoyu-${v}-${lvl}-${d}`,
      levelNum: lvl,
      isLevelProgression: true,
    });
  },

  onShow() {
    if (this._game && !this._game.isPaused && !this._game.isCompleted && !this._game.isFailed) {
      this._startTimer();
    }
  },

  onHide() {
    this._stopTimer();
    this._persistCurrentGame();
  },

  onUnload() {
    this._stopTimer();
    if (this._pulseTimer) clearTimeout(this._pulseTimer);
    this._persistCurrentGame();
  },

  onShareAppMessage() {
    const g = this._game;
    const acc = this.data.account;
    if (!g || !acc) {
      return { title: '小于数独 · 献给闯过 3000 关的逻辑收藏家', path: '/pages/login/login' };
    }
    const vName = VARIANT_INFO[g.variant]?.label || '经典数独';
    const timeParam = g.isCompleted ? `&time=${g.elapsedSec}` : '';
    const title = g.isCompleted
      ? `我用 ${formatTime(g.elapsedSec)} 通关了这局「${vName}」，来同题 PK！`
      : `邀请你同题 PK 这局「${vName}」`;
    return {
      title,
      path: `/pages/game/game?mode=${g.variant}&diff=${g.difficulty}&seed=${encodeURIComponent(g.seed)}&from=${encodeURIComponent(acc.name)}${timeParam}`,
    };
  },

  _startNewGame({ variant, difficulty, seed, levelNum, dailyDate = null, challengeInfo = null, isLevelProgression = false }) {
    const acc = this.data.account;
    const generated = generatePuzzle({ variant, difficulty, seed });
    const displayLevel = getDisplayLevel(acc, variant, levelNum);

    this._game = {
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
    };
    if (this._game.selectedCell === -1) this._game.selectedCell = 0;
    this._cageLayout = computeCageLayout(this._game.cages);
    this._persistCurrentGame();
    this._syncView({ showVictoryModal: false, showGameOverModal: false });
    this._startTimer();
  },

  _resumeSavedGame(account) {
    const saved = account.activeGame;
    const isValid =
      saved &&
      Array.isArray(saved.board) &&
      saved.board.length === 81 &&
      Array.isArray(saved.puzzle) &&
      saved.puzzle.length === 81 &&
      Array.isArray(saved.solution) &&
      saved.solution.length === 81 &&
      ['classic', 'killer', 'diagonal'].includes(saved.variant);

    if (!isValid) {
      clearActiveGame(account.id);
      wx.showToast({ title: '异常存档已清理', icon: 'none' });
      wx.navigateBack({ fail: () => wx.redirectTo({ url: '/pages/home/home' }) });
      return;
    }

    const safeNotes =
      Array.isArray(saved.notes) && saved.notes.length === 81
        ? saved.notes.map((n) => (Array.isArray(n) ? n : []))
        : Array.from({ length: 81 }, () => []);
    const isLockedFail = account.mistakeLimitEnabled !== false && (saved.mistakes || 0) >= 3;

    this._game = {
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
    };
    if (this._game.selectedCell === -1) this._game.selectedCell = 0;
    this._cageLayout = computeCageLayout(this._game.cages);
    this._syncView({ showGameOverModal: isLockedFail, showVictoryModal: false });
    if (!isLockedFail) this._startTimer();
  },

  _startTimer() {
    this._stopTimer();
    this._timerHandle = setInterval(() => {
      const g = this._game;
      if (!g || g.isPaused || g.isCompleted || g.isFailed) return;
      g.elapsedSec += 1;
      this.setData({ timerText: formatTime(g.elapsedSec) });
      if (g.elapsedSec % 5 === 0) this._persistCurrentGame();
    }, 1000);
  },

  _stopTimer() {
    if (this._timerHandle) {
      clearInterval(this._timerHandle);
      this._timerHandle = null;
    }
  },

  _persistCurrentGame() {
    const g = this._game;
    const acc = this.data.account;
    if (!acc || !g || g.isCompleted) return;
    const updated = saveActiveGame(acc.id, {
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
    if (updated) this.setData({ account: updated });
  },

  _pushUndoSnapshot() {
    const g = this._game;
    g.undoStack.push({
      board: g.board.slice(),
      notes: g.notes.map((n) => n.slice()),
    });
    if (g.undoStack.length > 80) g.undoStack.shift();
  },

  _checkUnitCompletions(idx) {
    const g = this._game;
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
  },

  _applyDigitToCell(idx, digit) {
    const g = this._game;
    const acc = this.data.account;
    if (!g || !acc || g.isPaused || g.isCompleted || g.isFailed) return;
    if (g.puzzle[idx] !== 0) return;

    if (g.notesMode) {
      if (g.board[idx] !== 0) {
        if (g.solution && g.board[idx] !== g.solution[idx]) {
          this._pushUndoSnapshot();
          g.board[idx] = 0;
        } else {
          return;
        }
      } else {
        this._pushUndoSnapshot();
      }
      const list = g.notes[idx];
      const pos = list.indexOf(digit);
      if (pos >= 0) list.splice(pos, 1);
      else {
        list.push(digit);
        list.sort((a, b) => a - b);
      }
      g.hint = null;
      haptic('light', acc.hapticEnabled);
      this._persistCurrentGame();
      this._syncView();
      return;
    }

    if (g.board[idx] === digit) {
      if (g.solution && digit !== g.solution[idx]) {
        this._pushUndoSnapshot();
        g.board[idx] = 0;
        g.hint = null;
        haptic('light', acc.hapticEnabled);
        this._persistCurrentGame();
        this._syncView();
      }
      return;
    }

    this._pushUndoSnapshot();
    g.board[idx] = digit;
    g.notes[idx] = [];
    g.hint = null;

    if (g.solution && digit !== g.solution[idx]) {
      g.mistakes += 1;
      haptic('heavy', acc.hapticEnabled);

      if (acc.mistakeLimitEnabled !== false && g.mistakes >= 3) {
        g.isFailed = true;
        this._stopTimer();
        this._persistCurrentGame();
        this._syncView({ showGameOverModal: true });
        return;
      }
    } else {
      haptic('light', acc.hapticEnabled);
      if (acc.autoRemoveNotes !== false) {
        for (const peer of getPeers(idx, g.variant)) {
          const pos = g.notes[peer].indexOf(digit);
          if (pos >= 0) g.notes[peer].splice(pos, 1);
        }
        if (g.variant === 'killer' && g.cages) {
          const cage = g.cages.find((cg) => cg.cells.includes(idx));
          if (cage) {
            for (const ci of cage.cells) {
              const pos = g.notes[ci].indexOf(digit);
              if (pos >= 0) g.notes[ci].splice(pos, 1);
            }
          }
        }
      }

      const pulse = this._checkUnitCompletions(idx);
      if (pulse.size > 0) {
        g.pulseCells = pulse;
        if (this._pulseTimer) clearTimeout(this._pulseTimer);
        this._pulseTimer = setTimeout(() => {
          if (this._game) {
            this._game.pulseCells = null;
            this._syncView();
          }
        }, 550);
      }
    }

    this._persistCurrentGame();
    this._syncView();
    this._checkVictory();
  },

  _checkVictory() {
    const g = this._game;
    const acc = this.data.account;
    if (!g || !acc || g.isCompleted) return;
    if (!verifySolvedBoard(g.board, { variant: g.variant, cages: g.cages })) return;

    g.isCompleted = true;
    this._stopTimer();
    haptic('medium', acc.hapticEnabled);

    const res = recordVictory(acc.id, {
      variant: g.variant,
      difficulty: g.difficulty,
      elapsedSec: g.elapsedSec,
      mistakes: g.mistakes,
      hintsUsed: g.hintsUsed,
      dailyDate: g.dailyDate,
      isLevelProgression: g.isLevelProgression,
    });

    let challengeCompare = '';
    if (g.challengeInfo && g.challengeInfo.time) {
      const diff = g.elapsedSec - Number(g.challengeInfo.time);
      challengeCompare =
        diff < 0
          ? `比 ${g.challengeInfo.from || 'TA'} 快了 ${Math.abs(diff)} 秒！`
          : diff === 0
            ? `与 ${g.challengeInfo.from || 'TA'} 完全打平！`
            : `比 ${g.challengeInfo.from || 'TA'} 慢了 ${diff} 秒，再来一局？`;
    }

    this.setData({ account: res.account });
    this._syncView({
      showVictoryModal: true,
      victoryView: {
        isNewBest: res.isNewBest,
        title: g.dailyDate ? '今日挑战已通关' : `第 ${g.displayLevel} 关 通关`,
        timeText: formatTime(g.elapsedSec),
        mistakes: g.mistakes,
        hintsUsed: g.hintsUsed,
        challengeCompare,
      },
    });
  },

  _syncView(extra = {}) {
    const g = this._game;
    const acc = this.data.account;
    if (!g || !acc) return;

    const conflicts = findConflicts(g.board, { variant: g.variant, cages: g.cages });
    const selRow = g.selectedCell !== null ? Math.floor(g.selectedCell / 9) : -1;
    const selCol = g.selectedCell !== null ? g.selectedCell % 9 : -1;
    const selBox = g.selectedCell !== null ? Math.floor(selRow / 3) * 3 + Math.floor(selCol / 3) : -1;
    const selMainDiag = g.selectedCell !== null && selRow === selCol;
    const selAntiDiag = g.selectedCell !== null && selRow + selCol === 8;

    let activeCageSet = null;
    if (g.variant === 'killer' && g.cages && g.selectedCell !== null) {
      const found = g.cages.find((cg) => cg.cells.includes(g.selectedCell));
      if (found) activeCageSet = new Set(found.cells);
    }

    const highlightDigit =
      acc.highlightSameDigits !== false
        ? g.activeDigit || (g.selectedCell !== null && g.board[g.selectedCell] ? g.board[g.selectedCell] : 0)
        : 0;

    const hintEvidenceSet = g.hint?.evidenceCells ? new Set(g.hint.evidenceCells) : null;
    const hintTarget = g.hint?.targetCell ?? -1;
    const cageLayout = this._cageLayout || computeCageLayout(g.cages);

    const cells = [];
    for (let i = 0; i < 81; i++) {
      const r = Math.floor(i / 9);
      const c = i % 9;
      const b = Math.floor(r / 3) * 3 + Math.floor(c / 3);
      const val = g.board[i];
      const isGiven = g.puzzle[i] !== 0;
      const isPeer =
        g.selectedCell !== null &&
        i !== g.selectedCell &&
        (r === selRow ||
          c === selCol ||
          b === selBox ||
          (g.variant === 'diagonal' && ((selMainDiag && r === c) || (selAntiDiag && r + c === 8))) ||
          (activeCageSet && activeCageSet.has(i)));
      const isSameDigit = highlightDigit > 0 && val === highlightDigit && i !== g.selectedCell;
      const isError = !isGiven && val !== 0 && (conflicts.has(i) || (g.solution && val !== g.solution[i]));
      const isConflictPeer = !isError && val !== 0 && conflicts.has(i);
      const cellNotes = g.notes[i] || [];
      const showNotes = !g.isPaused && val === 0 && cellNotes.length > 0;
      const noteCells = showNotes
        ? [1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => ({
            d,
            show: cellNotes.includes(d),
            match: highlightDigit === d,
          }))
        : [];

      cells.push({
        idx: i,
        val: g.isPaused ? 0 : val,
        isGiven,
        isEntry: !isGiven && val !== 0,
        isSelected: i === g.selectedCell,
        isPeer: Boolean(isPeer),
        isSameDigit,
        isError,
        isConflictPeer,
        isHintTarget: i === hintTarget,
        isHintEvidence: Boolean(hintEvidenceSet && hintEvidenceSet.has(i) && i !== hintTarget),
        isPulse: Boolean(g.pulseCells && g.pulseCells.has(i)),
        isDiag: g.variant === 'diagonal' && (r === c || r + c === 8),
        boxRight: c === 2 || c === 5,
        boxBottom: r === 2 || r === 5,
        cageSum: cageLayout[i].sum,
        cageClass: cageLayout[i].cls,
        showNotes,
        noteCells,
      });
    }

    const counts = new Array(10).fill(0);
    for (let i = 0; i < 81; i++) {
      const v = g.board[i];
      if (v > 0 && (g.puzzle[i] !== 0 || !g.solution || v === g.solution[i])) {
        counts[v]++;
      }
    }
    const numKeys = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => {
      const rem = Math.max(0, 9 - counts[d]);
      return {
        d,
        remText: rem === 0 ? '✓' : String(rem),
        isDone: rem === 0,
        isLocked: g.fastMode && g.activeDigit === d,
      };
    });

    // Context strip priority: hint -> isFailed -> isWrongSelected -> killer -> challenge -> default
    let contextMode = 'default';
    let contextText = g.fastMode
      ? '连点模式已开：先点数字再连点空格'
      : g.notesMode
        ? '笔记模式已开：轻点数字记录候选数'
        : '点选格子填数，或开启「连点」极速通关';
    let hintView = null;
    let killerInfo = null;

    if (g.hint) {
      contextMode = 'hint';
      let actionLabel = '';
      if (g.hint.technique === 'mistake_alert') actionLabel = '擦除此格';
      else if (g.hint.value > 0) actionLabel = `填入 ${g.hint.value}`;
      else if (g.hint.eliminations && g.hint.eliminations.length > 0) actionLabel = '标记删减';
      hintView = {
        titleZh: g.hint.titleZh,
        explanationZh: g.hint.explanationZh,
        actionLabel,
      };
    } else if (g.isFailed) {
      contextMode = 'failed';
    } else if (
      g.selectedCell !== null &&
      g.puzzle[g.selectedCell] === 0 &&
      g.board[g.selectedCell] !== 0 &&
      g.solution &&
      g.board[g.selectedCell] !== g.solution[g.selectedCell]
    ) {
      contextMode = 'wrong';
      contextText = `数字有冲突：点新数字可直接覆盖，或再点 ${g.board[g.selectedCell]} 擦除`;
    } else if (g.variant === 'killer' && g.selectedCell !== null && g.cages) {
      const cage = g.cages.find((c) => c.cells.includes(g.selectedCell));
      if (cage) {
        let sum = 0;
        let empty = 0;
        for (const ci of cage.cells) {
          if (g.board[ci]) sum += g.board[ci];
          else empty++;
        }
        const rem = cage.sum - sum;
        contextMode = 'killer';
        killerInfo = {
          sum: cage.sum,
          empty,
          rem,
          statusText: empty > 0 ? `还需 ${empty} 格凑 ${rem}` : rem === 0 ? '已完成 ✓' : '和值异常',
        };
      }
    } else if (g.challengeInfo) {
      contextMode = 'challenge';
      contextText = `来自 ${g.challengeInfo.from || 'TA'} 的同题挑战${
        g.challengeInfo.time ? `（目标 ${formatTime(g.challengeInfo.time)}）` : ''
      }`;
    }

    const diffLabel = DIFFICULTIES.find((d) => d.id === g.difficulty)?.label || '进阶';
    const subLabel = g.dailyDate
      ? `每日挑战 · ${g.dailyDate}`
      : g.challengeInfo
        ? `同题 PK · ${diffLabel}`
        : `第 ${g.displayLevel} 关 · ${diffLabel}`;

    const mistakesText = acc.mistakeLimitEnabled !== false ? `${g.mistakes}/3` : `${g.mistakes}`;

    this.setData({
      variantLabel: VARIANT_INFO[g.variant]?.label || '经典数独',
      subLabel,
      mistakesText,
      mistakesWarn: acc.mistakeLimitEnabled !== false && g.mistakes >= 2,
      timerText: formatTime(g.elapsedSec),
      isPaused: g.isPaused,
      notesMode: g.notesMode,
      fastMode: g.fastMode,
      activeDigit: g.activeDigit,
      cells,
      numKeys,
      contextMode,
      contextText,
      hintView,
      killerInfo,
      gameSeed: g.seed,
      isDaily: Boolean(g.dailyDate),
      ...extra,
    });
  },

  onCellTap(e) {
    const idx = Number(e.currentTarget.dataset.idx);
    const g = this._game;
    if (!g || g.isPaused || g.isCompleted || g.isFailed) return;
    g.selectedCell = idx;

    if (g.fastMode && g.activeDigit > 0) {
      const isEditableEmptyOrWrong =
        g.puzzle[idx] === 0 &&
        (g.board[idx] === 0 || (g.solution && g.board[idx] !== g.solution[idx]));
      if (isEditableEmptyOrWrong) {
        this._applyDigitToCell(idx, g.activeDigit);
        return;
      }
      if (g.board[idx] > 0) {
        g.activeDigit = g.board[idx];
      }
    }
    this._syncView();
  },

  onNumTap(e) {
    const digit = Number(e.currentTarget.dataset.digit);
    const g = this._game;
    if (!g || g.isPaused || g.isCompleted || g.isFailed) return;
    if (g.fastMode) {
      g.activeDigit = g.activeDigit === digit ? 0 : digit;
      this._syncView();
      return;
    }
    if (g.selectedCell !== null) {
      this._applyDigitToCell(g.selectedCell, digit);
    }
  },

  onUndo() {
    const g = this._game;
    if (!g || g.isPaused || g.isCompleted) return;
    if (g.isFailed) {
      this.onReviveUndo();
      return;
    }
    if (g.undoStack.length === 0) return;
    const snap = g.undoStack.pop();
    g.board = snap.board;
    g.notes = snap.notes;
    g.hint = null;
    this._persistCurrentGame();
    this._syncView();
  },

  onErase() {
    const g = this._game;
    if (!g || g.isPaused || g.isCompleted || g.isFailed || g.selectedCell === null) return;
    const idx = g.selectedCell;
    if (g.puzzle[idx] !== 0) return;
    if (g.board[idx] === 0 && g.notes[idx].length === 0) return;
    this._pushUndoSnapshot();
    g.board[idx] = 0;
    g.notes[idx] = [];
    g.hint = null;
    this._persistCurrentGame();
    this._syncView();
  },

  onToggleNotes() {
    const g = this._game;
    if (!g || g.isCompleted || g.isFailed) return;
    g.notesMode = !g.notesMode;
    this._syncView();
  },

  onToggleFast() {
    const g = this._game;
    if (!g || g.isCompleted || g.isFailed) return;
    g.fastMode = !g.fastMode;
    if (!g.fastMode) g.activeDigit = 0;
    this._syncView();
  },

  onSmartHint() {
    const g = this._game;
    if (!g || g.isPaused || g.isCompleted || g.isFailed) return;
    const hint = getSmartHint(g.board, g.solution, {
      variant: g.variant,
      cages: g.cages,
      userNotes: g.notes,
    });
    if (!hint) {
      wx.showToast({ title: '当前盘面已全部完成', icon: 'none' });
      return;
    }
    g.hint = hint;
    g.hintsUsed += 1;
    g.selectedCell = hint.targetCell;
    this._persistCurrentGame();
    this._syncView();
  },

  onApplyHint() {
    const g = this._game;
    const h = g?.hint;
    if (!h || g.isCompleted || g.isFailed) return;
    if (h.technique === 'mistake_alert') {
      this._pushUndoSnapshot();
      g.board[h.targetCell] = 0;
      g.hint = null;
      this._persistCurrentGame();
      this._syncView();
      return;
    }
    if (h.value > 0) {
      const wasNotes = g.notesMode;
      g.notesMode = false;
      this._applyDigitToCell(h.targetCell, h.value);
      g.notesMode = wasNotes;
      return;
    }
    if (h.eliminations && h.eliminations.length > 0) {
      this._pushUndoSnapshot();
      for (const e of h.eliminations) {
        if (g.notes[e.cell] && g.notes[e.cell].length > 0) {
          g.notes[e.cell] = g.notes[e.cell].filter((d) => d !== e.digit);
        }
      }
      g.hint = null;
      this._persistCurrentGame();
      this._syncView();
    }
  },

  onDismissHint() {
    if (this._game) {
      this._game.hint = null;
      this._syncView();
    }
  },

  onTogglePause() {
    const g = this._game;
    if (!g || g.isCompleted || g.isFailed) return;
    g.isPaused = !g.isPaused;
    this._syncView();
  },

  onReviveUndo() {
    const g = this._game;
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
    this._persistCurrentGame();
    this._syncView({ showGameOverModal: false });
    this._startTimer();
    wx.showToast({ title: '已撤销错格继续', icon: 'none' });
  },

  onReviveUnlimited() {
    const g = this._game;
    const acc = this.data.account;
    if (!g || !acc) return;
    const nextAcc = updateAccount(acc.id, { mistakeLimitEnabled: false });
    g.isFailed = false;
    g.hint = null;
    this.setData({ account: nextAcc });
    this._persistCurrentGame();
    this._syncView({ showGameOverModal: false });
    this._startTimer();
    wx.showToast({ title: '已切换无限试错', icon: 'none' });
  },

  onOpenKillerCombos() {
    const g = this._game;
    if (!g || !g.cages || g.selectedCell === null) return;
    const cage = g.cages.find((c) => c.cells.includes(g.selectedCell));
    if (!cage) return;
    const used = new Set();
    let filledSum = 0;
    let emptyCount = 0;
    for (const idx of cage.cells) {
      if (g.board[idx]) {
        used.add(g.board[idx]);
        filledSum += g.board[idx];
      } else {
        emptyCount++;
      }
    }
    const remSum = cage.sum - filledSum;
    const combos = getKillerCombinations(remSum, emptyCount, used);
    this.setData({
      showKillerCombos: true,
      killerCombosData: {
        targetSum: cage.sum,
        remSum,
        emptyCount,
        usedText: used.size > 0 ? `已用 ${Array.from(used).sort().join('、')}` : '',
        combos: combos.map((c) => c.join(' + ')),
      },
    });
  },

  onCloseKillerCombos() {
    this.setData({ showKillerCombos: false });
  },

  onOpenMoreTools() {
    this.setData({ showMoreModal: true });
  },

  onCloseMoreTools() {
    this.setData({ showMoreModal: false });
  },

  onAutoFillNotes() {
    const g = this._game;
    if (!g || g.isCompleted || g.isFailed) return;
    this._pushUndoSnapshot();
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
      if (g.board[i] === 0) g.notes[i] = maskToDigits(cands[i]);
    }
    this.setData({ showMoreModal: false });
    this._persistCurrentGame();
    this._syncView();
    wx.showToast({
      title: ignoredWrong ? '已填候选(已排错格)' : '已生成全部候选数',
      icon: 'none',
    });
  },

  onOpenSettingsFromGame() {
    this.setData({ showMoreModal: false, showSettingsModal: true });
  },

  onCloseSettingsFromGame() {
    this.setData({ showSettingsModal: false });
  },

  onSelectTheme(e) {
    const theme = e.currentTarget.dataset.theme;
    const acc = this.data.account;
    if (!acc) return;
    applyNavTheme(theme);
    const nextAcc = updateAccount(acc.id, { theme });
    this.setData({ theme, account: nextAcc });
  },

  onToggleSetting(e) {
    const key = e.currentTarget.dataset.key;
    const val = Boolean(e.detail.value);
    const acc = this.data.account;
    if (!acc || !key) return;
    const nextAcc = updateAccount(acc.id, { [key]: val });
    this.setData({ account: nextAcc });
    if (key === 'mistakeLimitEnabled' && this._game) {
      if (!val && this._game.isFailed) {
        this._game.isFailed = false;
        this.setData({ showGameOverModal: false });
        this._persistCurrentGame();
        this._startTimer();
      } else if (val && this._game.mistakes >= 3) {
        this._game.mistakes = 2;
        this._persistCurrentGame();
        wx.showToast({ title: '已开启上限(余1次)', icon: 'none' });
      }
    }
    this._syncView();
  },

  onRestartGame() {
    const g = this._game;
    const acc = this.data.account;
    if (!g || !acc) return;
    this._stopTimer();
    if (g.isFailed) {
      const nextAcc = recordLoss(acc.id, { variant: g.variant, difficulty: g.difficulty });
      this.setData({ account: nextAcc });
    }
    this.setData({ showMoreModal: false, showGameOverModal: false });
    this._startNewGame({
      variant: g.variant,
      difficulty: g.difficulty,
      seed: g.seed,
      levelNum: g.levelNum,
      dailyDate: g.dailyDate,
      challengeInfo: g.challengeInfo,
      isLevelProgression: g.isLevelProgression,
    });
  },

  onNextLevel() {
    const g = this._game;
    const acc = this.data.account;
    if (!g || !acc) return;
    const v = g.variant;
    const nextLvl = (acc.levels && acc.levels[v]) || g.levelNum + 1;
    this.setData({ showVictoryModal: false });
    this._startNewGame({
      variant: v,
      difficulty: g.difficulty,
      seed: `xiaoyu-${v}-${nextLvl}-${g.difficulty}`,
      levelNum: nextLvl,
      isLevelProgression: true,
    });
  },

  onOpenCalendarAfterWin() {
    this.setData({ showVictoryModal: false });
    wx.reLaunch({ url: '/pages/home/home?openCalendar=1' });
  },

  onBackHome() {
    this._stopTimer();
    if (this._game?.isFailed && this.data.account) {
      const nextAcc = recordLoss(this.data.account.id, {
        variant: this._game.variant,
        difficulty: this._game.difficulty,
      });
      this.setData({ account: nextAcc });
      this._game = null;
    } else {
      this._persistCurrentGame();
    }
    this.setData({ showGameOverModal: false, showVictoryModal: false, showMoreModal: false });
    wx.navigateBack({
      fail: () => wx.redirectTo({ url: '/pages/home/home' }),
    });
  },

  onDismissVictoryBackdrop() {
    this.setData({ showVictoryModal: false });
  },

  onNoop() {},
});
