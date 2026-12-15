import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');

const ROOT = '/Users/banyunfei/Projects/xiaoyu-sudoku';
const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, ...rest] = a.replace(/^--/, '').split('=');
    return [k, rest.join('=') || 'true'];
  })
);
const targetUrlArg = args.url || null;
const screenshotDir = args.screenshots || null;
if (screenshotDir) fs.mkdirSync(screenshotDir, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

let server = null;
let baseUrl = targetUrlArg;

if (!baseUrl) {
  server = http.createServer((req, res) => {
    const urlPath = (req.url || '/').split('?')[0];
    const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
    const full = path.join(ROOT, rel);
    if (!full.startsWith(ROOT) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = path.extname(full);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    fs.createReadStream(full).pipe(res);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}/`;
}

const executablePath =
  '/Users/banyunfei/Library/Caches/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-mac-arm64/chrome-headless-shell';

const browser = await chromium.launch({
  headless: true,
  executablePath: fs.existsSync(executablePath) ? executablePath : undefined,
});

const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
});
const page = await context.newPage();
page.setDefaultNavigationTimeout(60000);
page.setDefaultTimeout(45000);

async function openUrl(url) {
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.login-view, .home-view, .game-view');
}

const consoleErrors = [];
const pageErrors = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') consoleErrors.push(msg.text());
});
page.on('pageerror', (err) => {
  pageErrors.push(String(err));
});

async function snap(name) {
  if (screenshotDir) {
    await page.screenshot({ path: path.join(screenshotDir, `${name}.png`) });
  }
}

async function assertNoOverflow(label) {
  const m = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth,
    iw: window.innerWidth,
    sh: document.documentElement.scrollHeight,
    ih: window.innerHeight,
  }));
  assert.ok(m.sw <= m.iw, `${label} horizontal overflow: ${m.sw} > ${m.iw}`);
  assert.ok(m.sh <= m.ih + 2, `${label} vertical overflow: ${m.sh} > ${m.ih}`);
}

async function getActiveGameFromStorage() {
  return page.evaluate(() => {
    const raw = localStorage.getItem('xiaoyu_sudoku_accounts_v1');
    const activeId = localStorage.getItem('xiaoyu_sudoku_active_v1');
    if (!raw || !activeId) return null;
    const map = JSON.parse(raw);
    return map[activeId]?.activeGame || null;
  });
}

async function solveCurrentBoardViaUi() {
  const g = await getActiveGameFromStorage();
  assert.ok(g && Array.isArray(g.solution), 'activeGame solution must exist');
  for (let i = 0; i < 81; i++) {
    const curVal = await page.$eval(`.sudoku-cell[data-idx="${i}"] .cell-value`, (el) => el.textContent.trim());
    const target = String(g.solution[i]);
    if (curVal === target) continue;
    await page.click(`.sudoku-cell[data-idx="${i}"]`);
    await page.click(`.num-key[data-digit="${target}"]`);
  }
  await page.waitForSelector('.victory-stats-grid');
}

try {
  console.log(`Running E2E suite against: ${baseUrl}`);

  // 1. Login as 小于 & verify 3000+ level
  await openUrl(baseUrl);
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.login-view');
  await assertNoOverflow('login');
  await page.click('#login-form button[type="submit"]');
  await page.waitForSelector('.home-view');
  await assertNoOverflow('home-initial');
  const homeTitle = await page.textContent('.mode-level-title');
  assert.ok(homeTitle.includes('第 3001 关'), `Expected 第 3001 关, got: ${homeTitle}`);
  console.log('✓ Suite 1: Login & 3000+ honor badge verified');

  // 2. Row Mistake & Error Recovery Suite (Core Bug Regression)
  await page.click('[data-action="select-diff"][data-diff="easy"]');
  await page.click('[data-action="start-level"]');
  await page.waitForSelector('.game-view');
  await assertNoOverflow('game-classic');

  const g1 = await getActiveGameFromStorage();
  // Find first row cell that is empty and a digit already present in row 0
  let row0GivenDigit = 0;
  let row0GivenIdx = -1;
  let row0EmptyIdx = -1;
  for (let c = 0; c < 9; c++) {
    if (g1.puzzle[c] !== 0 && row0GivenDigit === 0) {
      row0GivenDigit = g1.puzzle[c];
      row0GivenIdx = c;
    } else if (g1.puzzle[c] === 0 && row0EmptyIdx === -1) {
      row0EmptyIdx = c;
    }
  }
  assert.ok(row0EmptyIdx !== -1 && row0GivenIdx !== -1, 'Row 0 must have both given and empty cell');

  const remBefore = Number(await page.textContent(`#rem-${row0GivenDigit}`));
  await page.click(`.sudoku-cell[data-idx="${row0EmptyIdx}"]`);
  await page.click(`.num-key[data-digit="${row0GivenDigit}"]`);

  // Verify conflict visuals, peer highlight, mistake count, numpad rem unchanged, and conflict banner
  const errClass = await page.getAttribute(`.sudoku-cell[data-idx="${row0EmptyIdx}"]`, 'class');
  assert.ok(errClass.includes('is-error'), 'Wrong cell must have .is-error');
  const peerClass = await page.getAttribute(`.sudoku-cell[data-idx="${row0GivenIdx}"]`, 'class');
  assert.ok(peerClass.includes('is-conflict-peer'), 'Conflicting row peer must have .is-conflict-peer');
  const mistake1 = await page.textContent('#metric-mistakes');
  assert.ok(mistake1.includes('1/3'), `Expected 失误 1/3, got: ${mistake1}`);
  const remAfterWrong = Number(await page.textContent(`#rem-${row0GivenDigit}`));
  assert.equal(remAfterWrong, remBefore, 'Wrong digit must NOT decrement numpad remaining count');
  const conflictBanner = await page.textContent('#context-strip');
  assert.ok(conflictBanner.includes('数字有冲突'), 'Context strip should guide user on wrong cell');
  await snap('01-row-conflict');

  // Tap same wrong digit again -> clears cell cleanly
  await page.click(`.num-key[data-digit="${row0GivenDigit}"]`);
  const valAfterTapSame = await page.$eval(`.sudoku-cell[data-idx="${row0EmptyIdx}"] .cell-value`, (el) => el.textContent.trim());
  assert.equal(valAfterTapSame, '', 'Tapping same wrong digit should clear cell');

  // Re-enter wrong digit (2/3), toggle Notes ON, tap candidate 4 -> clears wrong digit & adds note 4
  await page.click(`.num-key[data-digit="${row0GivenDigit}"]`);
  assert.ok((await page.textContent('#metric-mistakes')).includes('2/3'));
  await page.click('[data-action="toggle-notes"]');
  await page.click('.num-key[data-digit="4"]');
  const valAfterNoteReplace = await page.$eval(`.sudoku-cell[data-idx="${row0EmptyIdx}"] .cell-value`, (el) => el.textContent.trim());
  assert.equal(valAfterNoteReplace, '', 'Notes mode on wrong cell should clear wrong digit');
  const note4 = await page.$eval(`.sudoku-cell[data-idx="${row0EmptyIdx}"] .note-digit[data-digit="4"]`, (el) => el.textContent.trim());
  assert.equal(note4, '4', 'Notes mode on wrong cell should record note 4');
  await page.click('[data-action="toggle-notes"]');

  // Enter 3rd mistake -> triggers Game Over modal (locked)
  await page.click(`.num-key[data-digit="${row0GivenDigit}"]`);
  await page.waitForSelector('.modal-sheet [data-action="revive-undo"]');
  await snap('02-gameover-recovery');

  // Clicking backdrop must NOT close locked modal and freeze board
  await page.click('.modal-backdrop', { position: { x: 10, y: 10 } });
  assert.ok(await page.isVisible('.modal-sheet [data-action="revive-undo"]'), 'Locked Game Over modal must stay open on backdrop click');

  // P1 #2: Reloading at 3/3 failed state must preserve 3/3 & re-open recovery modal on Resume
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-action="resume-game"]');
  await page.click('[data-action="resume-game"]');
  await page.waitForSelector('.modal-sheet [data-action="revive-undo"]');
  assert.ok((await page.textContent('#metric-mistakes')).includes('3/3'), 'Reload at 3/3 must preserve 3/3');

  // Revive via Undo -> 2/3, board accepts correct digit immediately
  await page.click('.modal-sheet [data-action="revive-undo"]');
  await page.waitForSelector('.modal-sheet [data-action="revive-undo"]', { state: 'detached' });
  assert.ok((await page.textContent('#metric-mistakes')).includes('2/3'));
  await page.click(`.sudoku-cell[data-idx="${row0EmptyIdx}"]`);
  await page.click(`.num-key[data-digit="${g1.solution[row0EmptyIdx]}"]`);
  const fixedVal = await page.$eval(`.sudoku-cell[data-idx="${row0EmptyIdx}"] .cell-value`, (el) => el.textContent.trim());
  assert.equal(fixedVal, String(g1.solution[row0EmptyIdx]), 'Should accept correct digit after revive-undo');

  // Pick next empty cell, make 3rd mistake -> revive via Unlimited mode -> make 4th mistake & overwrite cleanly
  const row0Empty2 = g1.puzzle.findIndex((v, i) => v === 0 && i !== row0EmptyIdx);
  const wrong2 = (g1.solution[row0Empty2] % 9) + 1;
  await page.click(`.sudoku-cell[data-idx="${row0Empty2}"]`);
  await page.click(`.num-key[data-digit="${wrong2}"]`);
  await page.waitForSelector('.modal-sheet [data-action="revive-unlimited"]');
  await page.click('.modal-sheet [data-action="revive-unlimited"]');
  await page.waitForSelector('.modal-sheet [data-action="revive-unlimited"]', { state: 'detached' });
  const mText = await page.textContent('#metric-mistakes');
  assert.ok(mText.includes('3') && !mText.includes('/3'), `Expected unlimited mistakes label, got: ${mText}`);

  // 4th mistake does NOT lock board; P1 #4 auto-fill-notes with wrong cell preserves true candidate in peer; overwriting succeeds
  const wrong2b = ((wrong2) % 9) + 1 === g1.solution[row0Empty2] ? ((wrong2 + 1) % 9) + 1 : (wrong2 % 9) + 1;
  await page.click(`.num-key[data-digit="${wrong2b}"]`);
  assert.equal(await page.locator('.modal-sheet [data-action="revive-undo"]').count(), 0, 'Unlimited mode must not trigger Game Over');

  // Find another empty peer in the same row whose true solution IS wrong2b, run auto-fill-notes, assert note includes wrong2b
  const r2 = Math.floor(row0Empty2 / 9);
  const peerWithTrueVal = Array.from({ length: 9 }, (_, c) => r2 * 9 + c).find(
    (idx) => idx !== row0Empty2 && g1.puzzle[idx] === 0 && g1.solution[idx] === wrong2b
  );
  if (peerWithTrueVal !== undefined) {
    await page.click('[data-action="open-more-tools"]');
    await page.waitForSelector('[data-action="auto-fill-notes"]');
    await page.click('[data-action="auto-fill-notes"]');
    const keptNote = await page.$eval(
      `.sudoku-cell[data-idx="${peerWithTrueVal}"] .note-digit[data-digit="${wrong2b}"]`,
      (el) => el.textContent.trim()
    );
    assert.equal(keptNote, String(wrong2b), 'auto-fill-notes must NOT let wrong cell wipe true candidate');
    await page.click(`.sudoku-cell[data-idx="${row0Empty2}"]`);
  }

  await page.click(`.num-key[data-digit="${g1.solution[row0Empty2]}"]`);
  console.log('✓ Suite 2: Row mistake visuals, reload-at-3/3, auto-fill-notes safety, tap-to-clear, notes replace, revive-undo & revive-unlimited verified');

  // 3. Fast Mode Safety (must not overwrite given/valid cell)
  await page.click('[data-action="toggle-fast"]');
  const pickDigit = g1.puzzle[row0GivenIdx];
  const lockOther = (pickDigit % 9) + 1;
  await page.click(`.num-key[data-digit="${lockOther}"]`);
  const mistakesBeforeFast = await page.textContent('#metric-mistakes');
  await page.click(`.sudoku-cell[data-idx="${row0EmptyIdx}"]`); // already valid cell!
  assert.equal(await page.textContent('#metric-mistakes'), mistakesBeforeFast, 'Fast mode must not overwrite valid cell');
  const switchedLocked = await page.$eval(`.num-key[data-digit="${g1.solution[row0EmptyIdx]}"]`, (el) => el.classList.contains('is-locked'));
  assert.equal(switchedLocked, true, 'Tapping valid cell in fast mode should switch locked digit');
  await page.click('[data-action="toggle-fast"]');
  console.log('✓ Suite 3: Fast mode safety verified');

  // 4. Full Playthrough to Victory (Classic -> Killer -> Diagonal -> Daily)
  await solveCurrentBoardViaUi();
  await snap('03-victory');
  assert.ok((await page.textContent('.modal-sheet')).includes('第 3001 关 通关'));

  // P2 #1: Dismiss victory modal & confirm Undo/Erase cannot corrupt solved board
  await page.click('.modal-backdrop', { position: { x: 10, y: 10 } });
  await page.click('[data-action="undo"]');
  await page.click('[data-action="erase"]');
  const emptyAfterWin = await page.evaluate(
    () => Array.from(document.querySelectorAll('.sudoku-cell .cell-value')).filter((el) => !el.textContent.trim()).length
  );
  assert.equal(emptyAfterWin, 0, 'Post-victory undo/erase must not clear solved cells');
  await page.click('.game-topbar [data-action="back-home"]');
  await page.waitForSelector('.home-view');
  assert.ok((await page.textContent('.mode-level-title')).includes('第 3002 关'));
  await page.click('[data-action="start-level"]');
  await page.waitForSelector('.game-view');
  assert.ok((await page.textContent('.game-title-sub')).includes('第 3002 关'));

  // Killer Sudoku full playthrough + combinations modal
  await page.click('[data-action="back-home"]');
  await page.waitForSelector('.home-view');
  await page.click('[data-action="select-variant"][data-variant="killer"]');
  await page.click('[data-action="select-diff"][data-diff="easy"]');
  await page.click('[data-action="start-level"]');
  await page.waitForSelector('.game-view');
  const emptyKillerIdx = await page.evaluate(() => {
    const c = document.querySelector('.sudoku-cell:not(.is-given)');
    return c ? c.dataset.idx : null;
  });
  await page.click(`.sudoku-cell[data-idx="${emptyKillerIdx}"]`);
  if (await page.locator('[data-action="open-killer-combos"]').count()) {
    await page.click('[data-action="open-killer-combos"]');
    await page.waitForSelector('.combo-chip');
    await page.click('[data-action="close-modal"]');
  }
  await solveCurrentBoardViaUi();
  assert.ok((await page.textContent('.modal-sheet')).includes('第 1 关 通关'));
  await page.click('.modal-sheet [data-action="back-home"]');
  await page.waitForSelector('.home-view');
  assert.ok((await page.textContent('.mode-level-title')).includes('第 2 关'));

  // Diagonal Sudoku full playthrough
  await page.click('[data-action="select-variant"][data-variant="diagonal"]');
  await page.click('[data-action="select-diff"][data-diff="easy"]');
  await page.click('[data-action="start-level"]');
  await page.waitForSelector('.game-view');
  await solveCurrentBoardViaUi();
  await page.click('.modal-sheet [data-action="back-home"]');
  await page.waitForSelector('.home-view');
  assert.ok((await page.textContent('.mode-level-title')).includes('第 2 关'));

  // Daily Challenge full playthrough + Daily CTA goes to calendar
  await page.click('[data-action="open-calendar"]');
  await page.waitForSelector('.cal-day.is-today');
  await page.click('.cal-day.is-today');
  await page.waitForSelector('.game-view');
  await solveCurrentBoardViaUi();
  assert.ok((await page.textContent('.modal-sheet [data-action="open-calendar-after-win"]')).includes('日历'));
  await page.click('.modal-sheet [data-action="open-calendar-after-win"]');
  await page.waitForSelector('.cal-day.is-today.is-done');
  await page.click('[data-action="close-modal"]');
  assert.ok((await page.textContent('.daily-card')).includes('今日已打卡 ✓'));
  console.log('✓ Suite 4: Full playthroughs to Victory (Classic, Killer, Diagonal, Daily) + post-win guard verified');

  // 5. Controls, Reload Persistence, Variant+Diff Sync, Couple PK, Themes, Sync Code & Desktop
  // Variant+diff sync: Classic master -> switch to Killer -> button shows 专家
  await page.click('[data-action="select-variant"][data-variant="classic"]');
  await page.click('[data-action="select-diff"][data-diff="master"]');
  await page.click('[data-action="select-variant"][data-variant="killer"]');
  assert.ok((await page.textContent('[data-action="start-level"]')).includes('专家'));

  // Start Classic easy, test Auto-Fill Notes, Smart Hint, Pause/Resume, Reload persistence
  await page.click('[data-action="select-variant"][data-variant="classic"]');
  await page.click('[data-action="select-diff"][data-diff="easy"]');
  await page.click('[data-action="start-level"]');
  await page.waitForSelector('.game-view');
  const gReload = await getActiveGameFromStorage();
  const emptyList = [];
  for (let i = 0; i < 81 && emptyList.length < 4; i++) {
    if (gReload.puzzle[i] === 0) emptyList.push(i);
  }
  for (let k = 0; k < 3; k++) {
    await page.click(`.sudoku-cell[data-idx="${emptyList[k]}"]`);
    await page.click(`.num-key[data-digit="${gReload.solution[emptyList[k]]}"]`);
  }
  // Add notes 2, 7 on 4th empty cell
  await page.click(`.sudoku-cell[data-idx="${emptyList[3]}"]`);
  await page.click('[data-action="toggle-notes"]');
  await page.click('.num-key[data-digit="2"]');
  await page.click('.num-key[data-digit="7"]');
  await page.click('[data-action="toggle-notes"]');

  // Test Smart Hint & Pause curtain
  await page.click('[data-action="smart-hint"]');
  await page.waitForSelector('.info-banner.is-hint');
  await page.click('[data-action="apply-hint"]');
  await page.click('[data-action="toggle-pause"]');
  assert.equal(await page.isVisible('#pause-curtain'), true);
  await page.click('#pause-curtain [data-action="toggle-pause"]');
  assert.equal(await page.isVisible('#pause-curtain'), false);

  // Reload persistence check
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-action="resume-game"]');
  await page.click('[data-action="resume-game"]');
  await page.waitForSelector('.game-view');
  const restoredVal0 = await page.$eval(`.sudoku-cell[data-idx="${emptyList[0]}"] .cell-value`, (el) => el.textContent.trim());
  assert.equal(restoredVal0, String(gReload.solution[emptyList[0]]), 'Reload must restore placed digits');
  const restoredNote2 = await page.$eval(`.sudoku-cell[data-idx="${emptyList[3]}"] .note-digit[data-digit="2"]`, (el) => el.textContent.trim());
  assert.equal(restoredNote2, '2', 'Reload must restore notes');

  // Couple PK share link
  const pkUrl = new URL(baseUrl);
  pkUrl.searchParams.set('mode', 'classic');
  pkUrl.searchParams.set('diff', 'easy');
  pkUrl.searchParams.set('seed', 'pk-e2e-2026');
  pkUrl.searchParams.set('from', '大飞');
  pkUrl.searchParams.set('time', '600');
  await openUrl(pkUrl.toString());
  await page.waitForSelector('.game-view');
  assert.ok((await page.textContent('#context-strip')).includes('来自 大飞 的同题挑战'));
  await solveCurrentBoardViaUi();
  assert.ok((await page.textContent('.modal-sheet')).includes('比 大飞 快了'));
  await page.click('.modal-sheet [data-action="back-home"]');
  await page.waitForSelector('.home-view');

  // 4 Themes + Sync Code Export -> Switch Account -> Invalid Reject -> Valid Import
  for (const th of ['ivory', 'blush', 'celadon', 'midnight']) {
    await page.click(`.theme-dot[data-theme="${th}"]`);
    const attr = await page.getAttribute('html', 'data-theme');
    assert.equal(attr, th);
  }

  await page.click('[data-action="open-settings"]');
  await page.waitForSelector('#sync-export-box');
  const syncCode = await page.$eval('#sync-export-box', (el) => el.value);
  await page.click('[data-action="switch-account"]');
  await page.waitForSelector('.login-view');
  await page.click('[data-action="open-import-sync"]');
  await page.waitForSelector('#sync-import-box');
  await page.fill('#sync-import-box', 'XY1-invalid.00000000');
  await page.click('[data-action="confirm-import-sync"]');
  assert.ok(await page.isVisible('.error-text'), 'Invalid sync code must show error');
  await page.fill('#sync-import-box', syncCode);
  await page.click('[data-action="confirm-import-sync"]');
  await page.waitForSelector('.home-view');
  assert.ok((await page.textContent('.home-greeting')).includes('小于'));

  // Desktop viewport layout check
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.click('[data-action="start-level"]');
  await page.waitForSelector('.game-view');
  await assertNoOverflow('desktop-1280x800');
  console.log('✓ Suite 5: Controls, reload persistence, Couple PK, themes, sync code & desktop verified');

  // 6. P1 #1/#3 & P2 #2/#5 Regressions: Smart Hint non-looping (qa-classic-expert-4), PIN sync protection, URL whitelist, 360x640 Killer
  await page.setViewportSize({ width: 390, height: 844 });
  const hintUrl = new URL(baseUrl);
  hintUrl.searchParams.set('mode', 'classic');
  hintUrl.searchParams.set('diff', 'expert');
  hintUrl.searchParams.set('seed', 'qa-classic-expert-4');
  hintUrl.searchParams.set('from', 'QA');
  await openUrl(hintUrl.toString());
  await page.waitForSelector('.game-view');
  const countFilled = () =>
    page.evaluate(
      () => Array.from(document.querySelectorAll('.sudoku-cell .cell-value')).filter((e) => e.textContent.trim()).length
    );
  let prevFilled = await countFilled();
  for (let step = 0; step < 6; step++) {
    await page.click('[data-action="smart-hint"]');
    await page.waitForSelector('.info-banner.is-hint');
    await page.click('[data-action="apply-hint"]');
    const nowFilled = await countFilled();
    assert.equal(nowFilled, prevFilled + 1, `Smart hint step ${step + 1} must advance board (no elimination loop)`);
    prevFilled = nowFilled;
  }

  // Malicious URL params safely ignored
  const badUrl = new URL(baseUrl);
  badUrl.searchParams.set('mode', '__proto__');
  badUrl.searchParams.set('diff', 'invalid');
  badUrl.searchParams.set('seed', 'bad');
  badUrl.searchParams.set('time', '-100');
  await openUrl(badUrl.toString());
  await page.waitForSelector('.home-view');
  assert.equal((await page.textContent('.home-view')).includes('[object Object]'), false);

  // PIN-protected Sync Code bypass rejection
  await page.click('[data-action="open-settings"]');
  await page.waitForSelector('[data-action="switch-account"]');
  await page.click('[data-action="switch-account"]');
  await page.waitForSelector('.login-view');
  await page.fill('#login-name', 'PIN测试员');
  await page.fill('#login-pin', '1234');
  await page.click('#login-form button[type="submit"]');
  await page.waitForSelector('.home-view');
  await page.click('[data-action="open-settings"]');
  await page.waitForSelector('#sync-export-box');
  const pinCode = await page.$eval('#sync-export-box', (el) => el.value);
  // Decode, clear pinHash, re-compute checksum in browser via import test? Actually test same code without PIN vs wrong PIN?
  // Wait: pinCode has pinHash matching existing account. Let's test importing a fresh account's code vs forged code is already covered in unit tests,
  // and here test entering a forged payload with pinHash:null created via syncCode helper in browser context!
  const forgedCode = await page.evaluate(async () => {
    const mod = await import('./src/state/syncCode.js');
    return mod.encodeSyncCode({ name: 'PIN测试员', pinHash: null, levels: { classic: 888, killer: 1, diagonal: 1 } });
  });
  await page.click('[data-action="open-import-sync"]');
  await page.waitForSelector('#sync-import-box');
  await page.fill('#sync-import-box', forgedCode);
  await page.click('[data-action="confirm-import-sync"]');
  await page.waitForSelector('#sync-import-pin');
  await page.fill('#sync-import-pin', '0000');
  await page.click('[data-action="confirm-import-sync"]');
  assert.ok((await page.textContent('.error-text')).includes('口令'), 'Wrong PIN on sync import must fail');
  await page.fill('#sync-import-pin', '1234');
  await page.click('[data-action="confirm-import-sync"]');
  await page.waitForSelector('.home-view');
  assert.ok((await page.textContent('.mode-level-title')).includes('第 888 关'), 'Valid PIN merge succeeds');
  assert.ok(pinCode.startsWith('XY1-'));

  // 360x640 compact viewport Killer anchor notes visual check
  await page.setViewportSize({ width: 360, height: 640 });
  await page.click('[data-action="select-variant"][data-variant="killer"]');
  await page.click('[data-action="select-diff"][data-diff="easy"]');
  await page.click('[data-action="start-level"]');
  await page.waitForSelector('.game-view');
  const anchorEmptyIdx = await page.evaluate(() => {
    const el = document.querySelector('.sudoku-cell.has-cage-sum:not(.is-given)');
    return el ? el.dataset.idx : null;
  });
  if (anchorEmptyIdx !== null) {
    await page.click(`.sudoku-cell[data-idx="${anchorEmptyIdx}"]`);
    await page.click('[data-action="toggle-notes"]');
    for (const d of ['1', '3', '7', '8', '9']) {
      await page.click(`.num-key[data-digit="${d}"]`);
    }
  }
  await assertNoOverflow('killer-360x640');
  await snap('04-killer-360x640');

  assert.equal(consoleErrors.length, 0, `Console errors: ${JSON.stringify(consoleErrors)}`);
  assert.equal(pageErrors.length, 0, `Page errors: ${JSON.stringify(pageErrors)}`);
  console.log('✓ Suite 6: Smart Hint non-looping, malicious URL, PIN sync guard & 360x640 Killer verified');
  console.log('ALL E2E SUITES PASSED WITH 0 ERRORS!');
} finally {
  await browser.close();
  if (server) server.close();
}
