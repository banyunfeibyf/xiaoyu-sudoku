import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

import { encodeSyncCode as webEncodeSyncCode, decodeSyncCode as webDecodeSyncCode } from '../src/state/syncCode.js';

const require = createRequire(import.meta.url);
const MP_ROOT = '/Users/banyunfei/Projects/xiaoyu-sudoku/miniprogram';

const mpSync = require('../miniprogram/engine/syncCode.js');
const mpGen = require('../miniprogram/engine/generator.js');
const mpSolver = require('../miniprogram/engine/solver.js');
const mpLogic = require('../miniprogram/engine/logicSolver.js');

test('Mini Program manifest, pages, and WXML integrity checks pass', () => {
  const projCfg = JSON.parse(fs.readFileSync(path.join(MP_ROOT, 'project.config.json'), 'utf8'));
  const appJson = JSON.parse(fs.readFileSync(path.join(MP_ROOT, 'app.json'), 'utf8'));
  assert.equal(projCfg.compileType, 'miniprogram');
  assert.ok(Array.isArray(appJson.pages) && appJson.pages.length === 7);
  assert.equal(appJson.pages[0], 'pages/hub/hub');
  assert.equal(appJson.pages.includes('pages/xiangqi-hub/xiangqi-hub'), true);
  assert.equal(appJson.pages.includes('pages/xiangqi/xiangqi'), true);
  assert.equal(appJson.pages.includes('pages/campaign/campaign'), true);

  for (const pagePath of appJson.pages) {
    for (const ext of ['.js', '.json', '.wxml', '.wxss']) {
      const full = path.join(MP_ROOT, `${pagePath}${ext}`);
      assert.equal(fs.existsSync(full), true, `Missing ${full}`);
    }
    const wxml = fs.readFileSync(path.join(MP_ROOT, `${pagePath}.wxml`), 'utf8');
    assert.equal(wxml.includes('<svg'), false, `${pagePath}.wxml must not contain <svg>`);
    // Check balanced <view>/<text>/<button> open vs close tags
    for (const tag of ['view', 'text', 'button']) {
      const opens = (wxml.match(new RegExp(`<${tag}(\\s|>)`, 'g')) || []).length;
      const closes = (wxml.match(new RegExp(`</${tag}>`, 'g')) || []).length;
      assert.equal(opens, closes, `${pagePath}.wxml unbalanced <${tag}>: ${opens} vs ${closes}`);
    }
  }

  // Ensure no file inside miniprogram/ imports from ../../src
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'node_modules') continue;
        walk(p);
      }
      else if (entry.name.endsWith('.js') || entry.name.endsWith('.mjs')) {
        const txt = fs.readFileSync(p, 'utf8');
        assert.equal(txt.includes('../src/'), false, `${p} must be self-contained`);
      }
    }
  }
  walk(MP_ROOT);
});

test('Web ESM and Mini Program CJS Sync Code produce byte-identical output and cross-decode', () => {
  const sample = {
    name: '小于🌟',
    pinHash: 'abcd1234',
    theme: 'midnight',
    soundEnabled: true,
    mistakeLimitEnabled: false,
    autoRemoveNotes: true,
    highlightSameDigits: true,
    honorStart3000: true,
    levels: { classic: 25, killer: 7, diagonal: 3 },
    dailyCompleted: { '2026-12-15': { timeSec: 142, mistakes: 0, hintsUsed: 1 } },
    stats: {
      'classic:expert': {
        played: 10,
        won: 9,
        bestTimeSec: 142,
        totalTimeSec: 2100,
        currentStreak: 5,
        bestStreak: 7,
        zeroMistakeWins: 6,
      },
    },
  };

  const webCode = webEncodeSyncCode(sample);
  const mpCode = mpSync.encodeSyncCode(sample);
  assert.equal(mpCode, webCode, 'Sync codes must be byte-for-byte identical across Web and WeChat');

  const decodedByMp = mpSync.decodeSyncCode(webCode);
  const decodedByWeb = webDecodeSyncCode(mpCode);
  assert.deepEqual(decodedByMp, decodedByWeb);
  assert.equal(decodedByMp.name, '小于🌟');
  assert.equal(decodedByMp.levels.classic, 25);
});

test('Mini Program engine enforces unique solutions and non-looping Smart Hint', () => {
  for (const tc of [
    { variant: 'classic', difficulty: 'hard', seed: 'mp-cls-1' },
    { variant: 'classic', difficulty: 'expert', seed: 'qa-classic-expert-4' },
    { variant: 'killer', difficulty: 'hard', seed: 'mp-kill-1' },
    { variant: 'diagonal', difficulty: 'hard', seed: 'mp-diag-1' },
  ]) {
    const g = mpGen.generatePuzzle(tc);
    assert.equal(mpSolver.verifySolvedBoard(g.solution, { variant: g.variant, cages: g.cages }), true);
    const cnt = mpSolver.countSolutions(g.puzzle, { variant: g.variant, cages: g.cages }, 2);
    assert.equal(cnt.count, 1);

    const board = g.puzzle.slice();
    const seen = new Set();
    while (board.includes(0)) {
      const hint = mpLogic.getSmartHint(board, g.solution, { variant: g.variant, cages: g.cages });
      assert.ok(hint && hint.value >= 1 && hint.value <= 9);
      assert.equal(seen.has(hint.targetCell), false);
      seen.add(hint.targetCell);
      assert.equal(hint.value, g.solution[hint.targetCell]);
      board[hint.targetCell] = hint.value;
    }
  }
});

test('Full Mocked-wx Page E2E lifecycle: login -> home -> mistake recovery -> fast mode -> smart hint -> victory -> PK', () => {
  const storage = new Map();
  const navLog = [];
  const toasts = [];
  let appInstance = { globalData: { pendingChallenge: null } };
  let capturedPageDef = null;

  global.getApp = () => appInstance;
  global.Page = (def) => {
    capturedPageDef = def;
  };
  global.App = (def) => {
    appInstance = { ...def, globalData: { ...(def.globalData || {}) } };
  };
  global.wx = {
    getStorageSync: (k) => (storage.has(k) ? storage.get(k) : ''),
    setStorageSync: (k, v) => storage.set(k, v),
    removeStorageSync: (k) => storage.delete(k),
    setNavigationBarColor: () => {},
    vibrateShort: () => {},
    showToast: (opts) => toasts.push(opts.title),
    setClipboardData: (opts) => {
      if (opts.success) opts.success();
    },
    redirectTo: (opts) => navLog.push({ type: 'redirectTo', url: opts.url }),
    navigateTo: (opts) => navLog.push({ type: 'navigateTo', url: opts.url }),
    reLaunch: (opts) => navLog.push({ type: 'reLaunch', url: opts.url }),
    navigateBack: (opts) => {
      navLog.push({ type: 'navigateBack' });
      if (opts && opts.fail) opts.fail();
    },
  };

  const loadedPages = [];

  function loadPage(relPath, query = {}) {
    const abs = path.join(MP_ROOT, `${relPath}.js`);
    delete require.cache[require.resolve(abs)];
    capturedPageDef = null;
    require(abs);
    assert.ok(capturedPageDef, `Page() not called in ${relPath}`);
    const instance = {
      ...capturedPageDef,
      data: JSON.parse(JSON.stringify(capturedPageDef.data || {})),
      setData(patch) {
        Object.assign(this.data, patch);
      },
    };
    loadedPages.push(instance);
    if (instance.onLoad) instance.onLoad(query);
    if (instance.onShow) instance.onShow();
    return instance;
  }

  const tapEvt = (dataset) => ({ currentTarget: { dataset }, detail: {} });
  const inputEvt = (value, dataset = {}) => ({ currentTarget: { dataset }, detail: { value } });

  try {
    // 1. Login as 小于
    const loginPage = loadPage('pages/login/login');
    assert.equal(loginPage.data.name, '小于');
    loginPage.onSubmitLogin();
    assert.equal(navLog.at(-1).url, '/pages/home/home');

    // 2. Home Hub checks
    const homePage = loadPage('pages/home/home');
    assert.equal(homePage.data.displayLevel, 3001);
    homePage.onSelectVariant(tapEvt({ variant: 'classic' }));
    homePage.onSelectDiff(tapEvt({ diff: 'master' }));
    homePage.onSelectVariant(tapEvt({ variant: 'killer' }));
    assert.equal(homePage.data.selectedDifficulty, 'expert');
    homePage.onSelectVariant(tapEvt({ variant: 'classic' }));
    homePage.onSelectDiff(tapEvt({ diff: 'easy' }));
    homePage.onStartLevel();
    assert.ok(navLog.at(-1).url.startsWith('/pages/game/game?mode=classic&diff=easy'));

    // 3. Game Page: row conflict, tap-same-clear, notes replace, 3/3 reload persistence, revive-undo, revive-unlimited, autoFillNotes
    let gamePage = loadPage('pages/game/game', { mode: 'classic', diff: 'easy', progression: '1' });
    const g = gamePage._game;
    let row0GivenDigit = 0;
    let row0GivenIdx = -1;
    let row0EmptyIdx = -1;
    for (let c = 0; c < 9; c++) {
      if (g.puzzle[c] !== 0 && row0GivenDigit === 0) {
        row0GivenDigit = g.puzzle[c];
        row0GivenIdx = c;
      } else if (g.puzzle[c] === 0 && row0EmptyIdx === -1) {
        row0EmptyIdx = c;
      }
    }
    const remBefore = Number(gamePage.data.numKeys[row0GivenDigit - 1].remText);
    gamePage.onCellTap(tapEvt({ idx: row0EmptyIdx }));
    gamePage.onNumTap(tapEvt({ digit: row0GivenDigit }));

    assert.equal(gamePage.data.cells[row0EmptyIdx].isError, true);
    assert.equal(gamePage.data.cells[row0GivenIdx].isConflictPeer, true);
    assert.equal(gamePage.data.mistakesText, '1/3');
    assert.equal(gamePage.data.contextMode, 'wrong');
    assert.equal(Number(gamePage.data.numKeys[row0GivenDigit - 1].remText), remBefore);

    // Tap same wrong digit clears
    gamePage.onNumTap(tapEvt({ digit: row0GivenDigit }));
    assert.equal(gamePage.data.cells[row0EmptyIdx].val, 0);

    // Re-enter wrong digit (2/3), Notes ON, tap 4 -> clears & adds note 4
    gamePage.onNumTap(tapEvt({ digit: row0GivenDigit }));
    assert.equal(gamePage.data.mistakesText, '2/3');
    gamePage.onToggleNotes();
    gamePage.onNumTap(tapEvt({ digit: 4 }));
    assert.equal(gamePage.data.cells[row0EmptyIdx].val, 0);
    assert.equal(gamePage.data.cells[row0EmptyIdx].noteCells[3].show, true);
    gamePage.onToggleNotes();

    // 3rd mistake -> locked Game Over modal + reload preserves 3/3!
    gamePage.onNumTap(tapEvt({ digit: row0GivenDigit }));
    assert.equal(gamePage.data.showGameOverModal, true);
    gamePage.onHide();

    gamePage = loadPage('pages/game/game', { resume: '1' });
    assert.equal(gamePage.data.showGameOverModal, true);
    assert.equal(gamePage.data.mistakesText, '3/3');

    // Revive via Undo -> 2/3, accepts true digit
    gamePage.onReviveUndo();
    assert.equal(gamePage.data.showGameOverModal, false);
    assert.equal(gamePage.data.mistakesText, '2/3');
    gamePage.onCellTap(tapEvt({ idx: row0EmptyIdx }));
    gamePage.onNumTap(tapEvt({ digit: gamePage._game.solution[row0EmptyIdx] }));
    assert.equal(gamePage.data.cells[row0EmptyIdx].val, gamePage._game.solution[row0EmptyIdx]);

    // 3rd mistake again -> Revive Unlimited -> 4th mistake + autoFillNotes preserves true candidate
    const empty2 = gamePage._game.puzzle.findIndex((v, i) => v === 0 && i !== row0EmptyIdx);
    const wrong2 = (gamePage._game.solution[empty2] % 9) + 1;
    gamePage.onCellTap(tapEvt({ idx: empty2 }));
    gamePage.onNumTap(tapEvt({ digit: wrong2 }));
    assert.equal(gamePage.data.showGameOverModal, true);
    gamePage.onReviveUnlimited();
    assert.equal(gamePage.data.showGameOverModal, false);
    assert.equal(gamePage.data.mistakesText, '3');

    const wrong2b = (wrong2 % 9) + 1 === gamePage._game.solution[empty2] ? ((wrong2 + 1) % 9) + 1 : (wrong2 % 9) + 1;
    gamePage.onNumTap(tapEvt({ digit: wrong2b }));
    assert.equal(gamePage.data.showGameOverModal, false);

    const r2 = Math.floor(empty2 / 9);
    const peerTrueIdx = Array.from({ length: 9 }, (_, c) => r2 * 9 + c).find(
      (idx) => idx !== empty2 && gamePage._game.puzzle[idx] === 0 && gamePage._game.solution[idx] === wrong2b
    );
    if (peerTrueIdx !== undefined) {
      gamePage.onAutoFillNotes();
      assert.equal(gamePage.data.cells[peerTrueIdx].noteCells[wrong2b - 1].show, true);
    }
    gamePage.onCellTap(tapEvt({ idx: empty2 }));
    gamePage.onNumTap(tapEvt({ digit: gamePage._game.solution[empty2] }));

    // Fast Mode safety: tapping valid cell switches locked digit without penalty
    gamePage.onToggleFast();
    const otherD = (gamePage._game.solution[row0EmptyIdx] % 9) + 1;
    gamePage.onNumTap(tapEvt({ digit: otherD }));
    const mBeforeFast = gamePage.data.mistakesText;
    gamePage.onCellTap(tapEvt({ idx: row0EmptyIdx }));
    assert.equal(gamePage.data.mistakesText, mBeforeFast);
    assert.equal(gamePage.data.activeDigit, gamePage._game.solution[row0EmptyIdx]);
    gamePage.onToggleFast();

    // Solve Classic board to Victory & confirm post-victory Undo/Erase blocked
    for (let i = 0; i < 81; i++) {
      if (gamePage._game.board[i] === gamePage._game.solution[i]) continue;
      gamePage.onCellTap(tapEvt({ idx: i }));
      gamePage.onNumTap(tapEvt({ digit: gamePage._game.solution[i] }));
    }
    assert.equal(gamePage.data.showVictoryModal, true);
    assert.equal(gamePage.data.victoryView.title, '第 3001 关 通关');
    gamePage.onDismissVictoryBackdrop();
    gamePage.onUndo();
    gamePage.onErase();
    assert.equal(gamePage.data.cells.filter((c) => c.val === 0).length, 0);

    // 4. Killer + Diagonal + Daily Victory + PK Share Card + Malicious Query
    const killerPage = loadPage('pages/game/game', { mode: 'killer', diff: 'easy', progression: '1' });
    const kEmpty = killerPage._game.puzzle.findIndex((v) => v === 0);
    killerPage.onCellTap(tapEvt({ idx: kEmpty }));
    if (killerPage.data.killerInfo && killerPage.data.killerInfo.empty > 0) {
      killerPage.onOpenKillerCombos();
      assert.equal(killerPage.data.showKillerCombos, true);
      killerPage.onCloseKillerCombos();
    }
    for (let i = 0; i < 81; i++) {
      if (killerPage._game.board[i] === killerPage._game.solution[i]) continue;
      killerPage.onCellTap(tapEvt({ idx: i }));
      killerPage.onNumTap(tapEvt({ digit: killerPage._game.solution[i] }));
    }
    assert.equal(killerPage.data.showVictoryModal, true);

    const diagPage = loadPage('pages/game/game', { mode: 'diagonal', diff: 'easy', progression: '1' });
    for (let i = 0; i < 81; i++) {
      if (diagPage._game.board[i] === diagPage._game.solution[i]) continue;
      diagPage.onCellTap(tapEvt({ idx: i }));
      diagPage.onNumTap(tapEvt({ digit: diagPage._game.solution[i] }));
    }
    assert.equal(diagPage.data.showVictoryModal, true);

    const dailyPage = loadPage('pages/game/game', { daily: '2026-12-15' });
    for (let i = 0; i < 81; i++) {
      if (dailyPage._game.board[i] === dailyPage._game.solution[i]) continue;
      dailyPage.onCellTap(tapEvt({ idx: i }));
      dailyPage.onNumTap(tapEvt({ digit: dailyPage._game.solution[i] }));
    }
    assert.equal(dailyPage.data.showVictoryModal, true);
    assert.equal(dailyPage.data.isDaily, true);
    const shareInfo = dailyPage.onShareAppMessage();
    assert.ok(shareInfo.path.startsWith('/pages/game/game?mode=classic'));

    // Smart Hint 6 steps on qa-classic-expert-4
    const hintPage = loadPage('pages/game/game', {
      mode: 'classic',
      diff: 'expert',
      seed: 'qa-classic-expert-4',
      from: '大飞',
      time: '600',
    });
    assert.equal(hintPage.data.contextMode, 'challenge');
    let prevFilled = hintPage.data.cells.filter((c) => c.val > 0).length;
    for (let step = 0; step < 6; step++) {
      hintPage.onSmartHint();
      assert.equal(hintPage.data.contextMode, 'hint');
      hintPage.onApplyHint();
      const nowFilled = hintPage.data.cells.filter((c) => c.val > 0).length;
      assert.equal(nowFilled, prevFilled + 1);
      prevFilled = nowFilled;
    }

    // Malicious query safely ignored
    const badPage = loadPage('pages/game/game', { mode: '__proto__', diff: 'bad', seed: 'x', time: '-5' });
    assert.equal(badPage._game.variant, 'classic');
    assert.equal(badPage._game.challengeInfo, null);
  } finally {
    for (const p of loadedPages) {
      if (typeof p.onUnload === 'function') p.onUnload();
    }
    delete global.wx;
    delete global.Page;
    delete global.App;
    delete global.getApp;
  }
});
