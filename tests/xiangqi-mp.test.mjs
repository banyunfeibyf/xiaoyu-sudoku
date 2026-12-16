import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const MP_ROOT = '/Users/banyunfei/Projects/xiaoyu-sudoku/miniprogram';

const XQ = require('../miniprogram/engine/xiangqiEngine.js');
const WarChess = require('../miniprogram/engine/campaignEngine.js');

function waitMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

test('xiangqiEngine supports all 5 variants, 4 intel modes, pillars, AI moves, and fog projection', () => {
  for (const variant of XQ.variants) {
    const s = XQ.createGame(variant.id, 'classic', 'plain', 'open');
    assert.deepEqual(XQ.validateSetup(s), [], `${variant.id} open setup invalid`);
    const moves = XQ.allLegalMoves(s, 'red');
    assert.ok(moves.length > 0, `${variant.id} should have opening moves`);
  }

  for (const im of ['open', 'disguise', 'fog', 'both']) {
    const s = XQ.createGame('barrage', 'classic', 'pillars', im);
    assert.equal(XQ.obstacles(s).length, 2, 'pillars map should have 2 obstacles');
    const view = XQ.projectState(s, 'red');
    assert.ok(Array.isArray(view.board) && view.board.length > 0);
    if (im === 'disguise' || im === 'both') {
      const hiddenEnemy = view.board.filter((p) => p.side === 'black' && p.type === 'H');
      assert.ok(hiddenEnemy.length > 0 || im === 'both');
      assert.ok(view.intelSummary && view.intelSummary.ownDisguisedTotal > 0);
    }
    if (im === 'fog' || im === 'both') {
      assert.ok(Array.isArray(view.visible) && view.visible.length > 0);
    }
    const redMoves = XQ.allLegalMoves(s, 'red');
    const next = XQ.applyMove(s, redMoves[0].pieceId, redMoves[0].x, redMoves[0].y);
    assert.ok(next && next.turn === 'black');

    const aiMove = XQ.chooseAIMove(next, { level: 'easy', timeMs: 100 });
    assert.ok(aiMove && aiMove.pieceId);
    const afterAi = XQ.applyMove(next, aiMove.pieceId, aiMove.x, aiMove.y);
    assert.ok(afterAi && afterAi.turn === 'red');
  }
});

test('campaignEngine supports all 14 scenarios, custom formations, neutral garrison, and bounded AI search', () => {
  assert.equal(WarChess.scenarios.length, 14);
  for (const sc of WarChess.scenarios) {
    const s = WarChess.create(sc.id, {
      formation: 'lance',
      ally: 'riders',
      levels: ['normal', 'easy', 'easy', 'easy'],
    });
    assert.equal(WarChess.valid(s), true, `${sc.id} created invalid state`);
    const legal = WarChess.legal(s, 0);
    assert.ok(legal.length > 0, `${sc.id} should have player opening moves`);

    const n = WarChess.move(s, legal[0]);
    assert.ok(n && n.turn === 1, `${sc.id} should advance to army 1`);
    const ai = WarChess.chooseDetailed(n, 'easy', { maxMs: 90 });
    assert.ok(ai && ai.move, `${sc.id} AI must return a move`);
    const n2 = WarChess.move(n, ai.move);
    assert.ok(n2, `${sc.id} AI move must apply cleanly`);
  }

  const valley = WarChess.create('valley', { ally: 'guard' });
  assert.equal(valley.armies.length, 5);
  assert.ok(Array.isArray(WarChess.neutralChoices(valley)));
});

test('Mocked-wx E2E lifecycle: hub -> xiangqi-hub -> v0.13 intel modes -> editor workbench -> AI/undo/human curtain -> campaign', async () => {
  const storage = new Map();
  const navLog = [];
  let appInstance = { globalData: {} };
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
    showToast: () => {},
    redirectTo: (opts) => navLog.push({ type: 'redirectTo', url: opts.url }),
    navigateTo: (opts) => navLog.push({ type: 'navigateTo', url: opts.url }),
    reLaunch: (opts) => navLog.push({ type: 'reLaunch', url: opts.url }),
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

  try {
    // 1. Hub Directory before login
    const hubUnauth = loadPage('pages/hub/hub');
    hubUnauth.onSelectTheme(tapEvt({ theme: 'midnight' }));
    assert.equal(hubUnauth.data.theme, 'midnight');
    hubUnauth.onEnterSudoku();
    assert.equal(navLog.at(-1).url, '/pages/login/login');
    hubUnauth.onEnterXiangqiHub();
    assert.equal(navLog.at(-1).url, '/pages/xiangqi-hub/xiangqi-hub');

    // Login creates active account -> Hub now routes Sudoku straight to /pages/home/home
    const loginPage = loadPage('pages/login/login');
    loginPage.onSubmitLogin();
    const hubAuthed = loadPage('pages/hub/hub');
    hubAuthed.onEnterSudoku();
    assert.equal(navLog.at(-1).url, '/pages/home/home');

    // Home can return to Hub cleanly
    const homePage = loadPage('pages/home/home');
    homePage.onBackHub();
    assert.equal(navLog.at(-1).url, '/pages/hub/hub');

    // 2. Xiangqi Hub Directory launches every upgraded mode
    const xqHub = loadPage('pages/xiangqi-hub/xiangqi-hub');
    assert.equal(xqHub.data.theme, 'midnight');
    xqHub.onPlayIntel(tapEvt({ intel: 'both' }));
    assert.equal(navLog.at(-1).url, '/pages/xiangqi/xiangqi?fresh=1&variant=barrage&intel=both');
    xqHub.onPlayPillars();
    assert.equal(navLog.at(-1).url, '/pages/xiangqi/xiangqi?fresh=1&variant=barrage&map=pillars&intel=open');
    xqHub.onPlayEditor();
    assert.equal(navLog.at(-1).url, '/pages/xiangqi/xiangqi?fresh=1&variant=barrage&editor=1');
    xqHub.onPlayCampaign();
    assert.equal(navLog.at(-1).url, '/pages/campaign/campaign');

    // 3. Xiangqi Page: fresh launch into 迷雾暗子 (both)
    const xqIntel = loadPage('pages/xiangqi/xiangqi', { fresh: '1', variant: 'barrage', intel: 'both' });
    assert.equal(xqIntel.data.intelMode, 'both');
    assert.equal(xqIntel.data.showIntelSummary, true);
    assert.ok(xqIntel.data.cells.some((c) => c.inFog), 'Fog mode should render mist cells');
    assert.equal(xqIntel.data.armyStats.length, 4);

    // Inline Segmented Control switches immediately to open mode
    xqIntel.onQuickIntel(tapEvt({ id: 'open' }));
    assert.equal(xqIntel.data.intelMode, 'open');
    assert.equal(xqIntel.data.showIntelSummary, false);

    // AI move & undo verification in open mode
    const redPieceCell = xqIntel.data.cells.find((c) => c.pieceSide === 'red');
    assert.ok(redPieceCell);
    xqIntel.onTapCell(tapEvt({ x: redPieceCell.x, y: redPieceCell.y }));
    const legalCell = xqIntel.data.cells.find((c) => c.isLegal);
    assert.ok(legalCell);
    xqIntel.onTapCell(tapEvt({ x: legalCell.x, y: legalCell.y }));
    assert.equal(xqIntel.data.aiBusy, true);

    await waitMs(480);
    assert.equal(xqIntel.data.aiBusy, false);
    assert.equal(xqIntel.data.turn, 'red');
    assert.equal(xqIntel.data.moveCount, 2);

    xqIntel.onUndo();
    assert.equal(xqIntel.data.moveCount, 0);

    // 4. Custom Board Editor (自由布阵工作台)
    xqIntel.onToggleEditor();
    assert.equal(xqIntel.data.editing, true);

    // Place a Red Cannon symmetrically at (4, 8)
    xqIntel.onEditorSide(tapEvt({ side: 'red' }));
    xqIntel.onEditorPiece(tapEvt({ type: 'C' }));
    xqIntel.onTapCell(tapEvt({ x: 4, y: 8 }));
    const placedRed = xqIntel.data.cells.find((c) => c.x === 4 && c.y === 8);
    const mirroredBlack = xqIntel.data.cells.find((c) => c.x === 11 - 1 - 4 && c.y === 12 - 1 - 8);
    assert.equal(placedRed.pieceSide, 'red');
    assert.equal(mirroredBlack.pieceSide, 'black');

    // Removing red king fails setup validation cleanly
    const redKing = xqIntel.data.cells.find((c) => c.pieceSide === 'red' && c.pieceGlyph === '帅');
    assert.ok(redKing);
    xqIntel.onEditorPiece(tapEvt({ type: 'remove' }));
    xqIntel.onTapCell(tapEvt({ x: redKing.x, y: redKing.y }));
    xqIntel.onEditorConfirm();
    assert.equal(xqIntel.data.editing, true);
    assert.ok(xqIntel.data.setupErrors.length > 0, 'Missing king must report validation errors');

    // Cancel editor cleanly restores previous valid board
    xqIntel.onEditorCancel();
    assert.equal(xqIntel.data.editing, false);

    // Switch to pass-and-play fog mode and test privacy curtain
    xqIntel.onOpenSetup();
    xqIntel.onDraftVariant(tapEvt({ id: 'classic' }));
    xqIntel.onDraftIntel(tapEvt({ id: 'both' }));
    xqIntel.onDraftMode(tapEvt({ id: 'human' }));
    xqIntel.onApplySetup();

    let movedHuman = false;
    for (const c of xqIntel.data.cells.filter((cell) => cell.pieceSide === 'red')) {
      xqIntel.onTapCell(tapEvt({ x: c.x, y: c.y }));
      const target = xqIntel.data.cells.find((cell) => cell.isLegal);
      if (target) {
        xqIntel.onTapCell(tapEvt({ x: target.x, y: target.y }));
        movedHuman = true;
        break;
      }
    }
    assert.equal(movedHuman, true);
    assert.equal(xqIntel.data.awaitingHandoff, true);
    xqIntel.onRevealHandoff();
    assert.equal(xqIntel.data.awaitingHandoff, false);
    xqIntel.onUnload();

    // 5. Campaign Page lifecycle
    const cpPage = loadPage('pages/campaign/campaign');
    assert.equal(cpPage.data.coreScenarios.length, 4);
    assert.equal(cpPage.data.campaignScenarios.length, 10);
    cpPage.onOpenSetup();
    cpPage.onDraftScenario(tapEvt({ id: 'helm' }));
    cpPage.onDraftFormation(tapEvt({ id: 'lance' }));
    cpPage.onDraftDifficulty(tapEvt({ id: 'easy' }));
    cpPage.onStartCampaign();

    let movedCampaign = false;
    for (const c of cpPage.data.cells.filter((cell) => cell.army === 0)) {
      cpPage.onTapCell(tapEvt({ x: c.x, y: c.y }));
      const target = cpPage.data.cells.find((cell) => cell.isLegal);
      if (target) {
        cpPage.onTapCell(tapEvt({ x: target.x, y: target.y }));
        movedCampaign = true;
        break;
      }
    }
    assert.equal(movedCampaign, true);
    await waitMs(350);
    cpPage.onTogglePause();
    assert.equal(cpPage.data.paused, true);
    assert.equal(cpPage.data.ply >= 2, true);
    cpPage.onUnload();

    // Hub reflects both saved duel & saved campaign
    const hubWithSaves = loadPage('pages/hub/hub');
    assert.equal(hubWithSaves.data.hasXiangqiSave, true);
    assert.equal(hubWithSaves.data.hasCampaignSave, true);
  } finally {
    for (const p of loadedPages) {
      if (p && typeof p.onUnload === 'function') p.onUnload();
    }
  }
});
