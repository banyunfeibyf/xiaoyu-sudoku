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

test('Mocked-wx E2E lifecycle: home -> xiangqi duel (AI, undo, human privacy curtain) & campaign (14 maps, AI rotation, pause)', async () => {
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
    // 1. Ensure active account exists via login
    const loginPage = loadPage('pages/login/login');
    loginPage.onSubmitLogin();
    const homePage = loadPage('pages/home/home');
    homePage.onOpenXiangqi();
    assert.equal(navLog.at(-1).url, '/pages/xiangqi/xiangqi');
    homePage.onOpenCampaign();
    assert.equal(navLog.at(-1).url, '/pages/campaign/campaign');

    // 2. Xiangqi Page lifecycle
    const xqPage = loadPage('pages/xiangqi/xiangqi');
    assert.equal(xqPage.data.variantId, 'barrage');
    assert.equal(xqPage.data.cells.length, 11 * 12);
    assert.equal(xqPage.data.turn, 'red');

    // Pick a red piece with legal moves and play it
    const redPieceCell = xqPage.data.cells.find((c) => c.pieceSide === 'red');
    assert.ok(redPieceCell);
    xqPage.onTapCell(tapEvt({ x: redPieceCell.x, y: redPieceCell.y }));
    const legalCell = xqPage.data.cells.find((c) => c.isLegal);
    assert.ok(legalCell, 'Selected red piece should display legal targets');

    xqPage.onTapCell(tapEvt({ x: legalCell.x, y: legalCell.y }));
    assert.equal(xqPage.data.turn, 'black');
    assert.equal(xqPage.data.aiBusy, true);

    // Wait for AI move timer (120ms + 140ms max + buffer)
    await waitMs(480);
    assert.equal(xqPage.data.aiBusy, false, 'AI should finish its move cleanly');
    assert.equal(xqPage.data.turn, 'red');
    assert.equal(xqPage.data.moveCount, 2);

    // Undo should roll back both AI and player move
    xqPage.onUndo();
    assert.equal(xqPage.data.moveCount, 0);
    assert.equal(xqPage.data.turn, 'red');

    // Flip perspective
    const flippedBefore = xqPage.data.flipped;
    xqPage.onFlip();
    assert.equal(xqPage.data.flipped, !flippedBefore);

    // Switch to pass-and-play + 'both' fog/disguise mode and test privacy curtain
    xqPage.onOpenSetup();
    xqPage.onDraftVariant(tapEvt({ id: 'classic' }));
    xqPage.onDraftIntel(tapEvt({ id: 'both' }));
    xqPage.onDraftMode(tapEvt({ id: 'human' }));
    xqPage.onApplySetup();

    assert.equal(xqPage.data.variantId, 'classic');
    assert.equal(xqPage.data.cells.length, 9 * 10);
    assert.equal(xqPage.data.showIntelSummary, true);

    // Find a red piece that has legal moves (e.g. king or pawn)
    let movedInHuman = false;
    for (const c of xqPage.data.cells.filter((cell) => cell.pieceSide === 'red')) {
      xqPage.onTapCell(tapEvt({ x: c.x, y: c.y }));
      const target = xqPage.data.cells.find((cell) => cell.isLegal);
      if (target) {
        xqPage.onTapCell(tapEvt({ x: target.x, y: target.y }));
        movedInHuman = true;
        break;
      }
    }
    assert.equal(movedInHuman, true);
    assert.equal(xqPage.data.awaitingHandoff, true, 'Pass-and-play fog mode must show privacy curtain after move');
    xqPage.onRevealHandoff();
    assert.equal(xqPage.data.awaitingHandoff, false);

    const shareXq = xqPage.onShareAppMessage();
    assert.equal(shareXq.path, '/pages/xiangqi/xiangqi');
    xqPage.onUnload();

    // Persistence check on reload
    const xqReloaded = loadPage('pages/xiangqi/xiangqi');
    assert.equal(xqReloaded.data.variantId, 'classic');
    assert.equal(xqReloaded.data.moveCount, 1);

    // 3. Campaign Page lifecycle
    const cpPage = loadPage('pages/campaign/campaign');
    assert.equal(cpPage.data.coreScenarios.length, 4);
    assert.equal(cpPage.data.campaignScenarios.length, 10);
    assert.equal(cpPage.data.cells.length, 15 * 16);

    // Switch to helm Middle-earth map with easy AI and lance formation
    cpPage.onOpenSetup();
    cpPage.onDraftScenario(tapEvt({ id: 'helm' }));
    cpPage.onDraftFormation(tapEvt({ id: 'lance' }));
    cpPage.onDraftDifficulty(tapEvt({ id: 'easy' }));
    cpPage.onStartCampaign();

    assert.equal(cpPage.data.scenarioId, 'helm');
    assert.equal(cpPage.data.turn, 0);

    // Make one player move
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
    assert.equal(cpPage.data.ply >= 1, true);

    // Let AI step at least once, then pause cleanly
    await waitMs(350);
    cpPage.onTogglePause();
    assert.equal(cpPage.data.paused, true);
    assert.equal(cpPage.data.ply >= 2, true);

    const shareCp = cpPage.onShareAppMessage();
    assert.equal(shareCp.path, '/pages/campaign/campaign');
    cpPage.onUnload();

    // Reload restores saved helm campaign
    const cpReloaded = loadPage('pages/campaign/campaign');
    assert.equal(cpReloaded.data.scenarioId, 'helm');

    // Home page recognizes both saves exist
    const homeRevisit = loadPage('pages/home/home');
    assert.equal(homeRevisit.data.hasXiangqiSave, true);
    assert.equal(homeRevisit.data.hasCampaignSave, true);
  } finally {
    for (const p of loadedPages) {
      if (p && typeof p.onUnload === 'function') p.onUnload();
    }
  }
});
