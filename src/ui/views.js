/**
 * Pure view templates and crisp inline SVG icons for 小于数独.
 */

import { DIFFICULTIES, VARIANT_INFO, getKillerCombinations } from '../engine/generator.js';
import { todayDateKey } from '../engine/prng.js';
import { getAggregatedStats, getDisplayLevel } from '../state/store.js';

export const THEMES = [
  { id: 'ivory', name: '晨曦宣纸', metaColor: '#FAF6F0' },
  { id: 'blush', name: '樱雾微醺', metaColor: '#FCF7F8' },
  { id: 'celadon', name: '雨过青瓷', metaColor: '#F3F7F5' },
  { id: 'midnight', name: '深夜星墨', metaColor: '#15171C' },
];

export const ICONS = {
  back: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>`,
  settings: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`,
  more: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/></svg>`,
  undo: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/></svg>`,
  erase: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 20H7L3 16c-.8-.8-.8-2 0-2.8l9.9-9.9c.8-.8 2-.8 2.8 0l5 5c.8.8.8 2 0 2.8L12 20"/></svg>`,
  pencil: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 1 1 3 3L7 19l-4 1 1-4Z"/></svg>`,
  bolt: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
  bulb: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6"/><path d="M10 22h4"/><path d="M15.09 14c.18-.98.65-1.74 1.41-2.5A4.65 4.65 0 0 0 18 8 6 6 0 0 0 6 8c0 1 .23 2.23 1.5 3.5A4.61 4.61 0 0 1 8.91 14"/></svg>`,
  calendar: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>`,
  share: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.59 13.51 6.83 3.98M15.41 6.51l-6.82 3.98"/></svg>`,
  close: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>`,
  pause: `<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>`,
};

export function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderThemeDots(activeTheme) {
  return `<div class="theme-dots" role="group" aria-label="切换主题">
    ${THEMES.map(
      (t) => `<button type="button" class="theme-dot ${t.id === activeTheme ? 'is-active' : ''}" data-theme="${t.id}" data-action="set-theme" title="${t.name}" aria-label="${t.name}"></button>`
    ).join('')}
  </div>`;
}

export function renderLoginView({ accounts, currentTheme, loginError, pendingChallenge }) {
  return `
    <main class="login-view">
      <section class="brand-hero">
        <div class="brand-emblem">
          <img src="./icons/icon.svg" alt="小于数独" />
        </div>
        <h1 class="brand-title">小于数独</h1>
        <p class="brand-subtitle">献给闯过 3000 关的逻辑收藏家</p>
        ${
          pendingChallenge
            ? `<span class="pill pill-accent">收到 ${escHtml(pendingChallenge.from || '好友')} 的同题挑战，登录后立即开局</span>`
            : ''
        }
      </section>

      <section class="card login-card">
        ${
          accounts.length > 0
            ? `<div>
                <span class="field-label">快捷进入已有档案</span>
                <div class="saved-accounts">
                  ${accounts
                    .map(
                      (a) => `<button type="button" class="account-chip" data-action="quick-login" data-id="${escHtml(a.id)}">
                        <span>${escHtml(a.name)}</span>
                        ${a.honorStart3000 ? '<span class="pill pill-gold" style="padding:1px 6px;font-size:10px;">3000+</span>' : ''}
                      </button>`
                    )
                    .join('')}
                </div>
              </div>
              <div class="divider"></div>`
            : ''
        }

        <form id="login-form" class="login-form" style="display:flex;flex-direction:column;gap:12px;">
          <div>
            <label class="field-label" for="login-name">玩家昵称</label>
            <input id="login-name" class="text-input" type="text" maxlength="16" placeholder="输入昵称（例如：小于）" value="${accounts.length === 0 ? '小于' : ''}" autocomplete="nickname" required />
          </div>

          <div>
            <label class="field-label" for="login-pin">专属口令（可选 · 用于简单保护本地进度）</label>
            <input id="login-pin" class="text-input" type="password" inputmode="numeric" maxlength="12" placeholder="留空表示免密直接进入" />
          </div>

          <label class="check-row">
            <span>开启 <strong>3000+ 关大师荣耀</strong>（经典模式从第 3001 关接续）</span>
            <input id="login-honor3000" type="checkbox" checked />
          </label>

          ${loginError ? `<div class="error-text">${escHtml(loginError)}</div>` : ''}

          <button type="submit" class="btn-primary">进入小于数独</button>
        </form>

        <div class="login-footer-row">
          <button type="button" class="btn-secondary" data-action="open-import-sync" style="padding:7px 11px;font-size:12px;">
            导入同步码恢复进度
          </button>
          ${renderThemeDots(currentTheme)}
        </div>
      </section>
    </main>
  `;
}

export function renderHomeView({ account, selectedVariant, selectedDifficulty }) {
  const agg = getAggregatedStats(account);
  const todayKey = todayDateKey();
  const now = new Date();
  const todayDone = account.dailyCompleted?.[todayKey];
  const displayLevel = getDisplayLevel(account, selectedVariant);
  const variantInfo = VARIANT_INFO[selectedVariant];

  const availableDiffs =
    selectedVariant === 'classic'
      ? DIFFICULTIES
      : DIFFICULTIES.filter((d) => d.id !== 'master');

  const activeDiff = availableDiffs.some((d) => d.id === selectedDifficulty)
    ? selectedDifficulty
    : selectedVariant !== 'classic' && selectedDifficulty === 'master'
      ? 'expert'
      : availableDiffs[1].id;

  const variantDescriptions = {
    classic: '纯逻辑唯一解，涵盖区块排除、数对、X-Wing 与摩天楼等高阶技巧。',
    killer: '虚线笼子内数字不重复且和等于标值，心算与 45 法则的巅峰体验。',
    diagonal: '在经典规则基础上，两条主对角线同样要求 1–9 不重复。',
  };

  return `
    <main class="home-view">
      <header class="home-header">
        <div class="home-greeting-wrap">
          <span class="home-brand-mini">小于数独 · XIAOYU SUDOKU</span>
          <h1 class="home-greeting">
            <span>你好，${escHtml(account.name)}</span>
            ${account.honorStart3000 ? '<span class="pill pill-gold">3000+ 逻辑大师</span>' : ''}
          </h1>
        </div>
        <div class="home-header-actions">
          ${renderThemeDots(account.theme)}
          <button type="button" class="icon-btn" data-action="open-settings" aria-label="设置与同步">${ICONS.settings}</button>
        </div>
      </header>

      ${
        account.activeGame
          ? `<section class="card resume-card">
              <div class="resume-meta">
                <span class="resume-title">继续上次进度 · ${VARIANT_INFO[account.activeGame.variant]?.label || '经典数独'}</span>
                <span class="resume-sub">${
                  account.activeGame.dailyDate
                    ? `每日挑战 ${account.activeGame.dailyDate}`
                    : `第 ${account.activeGame.displayLevel || account.activeGame.levelNum} 关`
                } · 已用时 ${formatTime(account.activeGame.elapsedSec)}</span>
              </div>
              <button type="button" class="btn-primary" style="width:auto;padding:9px 16px;font-size:13.5px;" data-action="resume-game">继续</button>
            </section>`
          : ''
      }

      <section class="card daily-card">
        <div class="daily-left">
          <div class="daily-date-box">
            <span class="daily-date-month">${now.getMonth() + 1}月</span>
            <span class="daily-date-day">${now.getDate()}</span>
          </div>
          <div class="resume-meta">
            <span class="resume-title">每日挑战 · ${todayDone ? '今日已打卡 ✓' : '今日新题待解'}</span>
            <span class="resume-sub">${
              todayDone
                ? `最佳成绩 ${formatTime(todayDone.timeSec)} · ${todayDone.mistakes} 次失误`
                : '全球同一逻辑种子 · 每天一局保持手感'
            }</span>
          </div>
        </div>
        <div class="daily-actions">
          <button type="button" class="icon-btn" data-action="open-calendar" aria-label="每日挑战日历">${ICONS.calendar}</button>
          <button type="button" class="btn-secondary" data-action="start-daily" data-date="${todayKey}">
            ${todayDone ? '再刷一次' : '去挑战'}
          </button>
        </div>
      </section>

      <section class="card mode-card">
        <div class="mode-tabs" role="tablist">
          ${['classic', 'killer', 'diagonal']
            .map(
              (v) => `<button type="button" role="tab" class="mode-tab ${v === selectedVariant ? 'is-active' : ''}" data-action="select-variant" data-variant="${v}">${VARIANT_INFO[v].label}</button>`
            )
            .join('')}
        </div>

        <div class="mode-desc-row">
          <span class="mode-level-title">${variantInfo.label} · 第 ${displayLevel} 关</span>
          <span class="pill">${selectedVariant === 'classic' && account.honorStart3000 ? `本机通关 ${(account.levels?.classic || 1) - 1}` : `已通 ${(account.levels?.[selectedVariant] || 1) - 1} 关`}</span>
        </div>
        <p class="mode-desc" style="margin:0;">${variantDescriptions[selectedVariant]}</p>

        <div class="diff-grid">
          ${availableDiffs
            .map(
              (d) => `<button type="button" class="diff-pill ${d.id === activeDiff ? 'is-active' : ''}" data-action="select-diff" data-diff="${d.id}">${d.label}</button>`
            )
            .join('')}
        </div>

        <button type="button" class="btn-primary" data-action="start-level">
          开始第 ${displayLevel} 关（${availableDiffs.find((d) => d.id === activeDiff)?.label}）
        </button>
      </section>

      <section class="stats-strip">
        <div class="card stat-tile">
          <span class="stat-num">${agg.totalWins}</span>
          <span class="stat-lbl">总胜局</span>
        </div>
        <div class="card stat-tile">
          <span class="stat-num">${agg.bestStreak}</span>
          <span class="stat-lbl">最高连胜</span>
        </div>
        <div class="card stat-tile">
          <span class="stat-num">${agg.zeroMistakeWins}</span>
          <span class="stat-lbl">零失误</span>
        </div>
        <div class="card stat-tile">
          <span class="stat-num">${agg.bestTimeSec !== null ? formatTime(agg.bestTimeSec) : '--:--'}</span>
          <span class="stat-lbl">最快纪录</span>
        </div>
      </section>
    </main>
  `;
}

export function renderGameShell({ game, account }) {
  const variantLabel = VARIANT_INFO[game.variant]?.label || '经典数独';
  const diffLabel = DIFFICULTIES.find((d) => d.id === game.difficulty)?.label || '进阶';
  const subLabel = game.dailyDate
    ? `每日挑战 · ${game.dailyDate}`
    : game.challengeInfo
      ? `同题 PK · ${diffLabel}`
      : `第 ${game.displayLevel} 关 · ${diffLabel}`;

  const mistakeText =
    account.mistakeLimitEnabled !== false ? `${game.mistakes}/3` : `${game.mistakes}`;

  return `
    <main class="game-view">
      <header class="game-topbar">
        <button type="button" class="icon-btn" data-action="back-home" aria-label="返回主页">${ICONS.back}</button>
        <div class="game-title-group">
          <span class="game-title-main">${variantLabel}</span>
          <span class="game-title-sub">${escHtml(subLabel)}</span>
        </div>
        <div class="game-metrics">
          <span id="metric-mistakes" class="metric-badge ${game.mistakes >= 2 && account.mistakeLimitEnabled !== false ? 'is-warn' : ''}">
            失误 ${mistakeText}
          </span>
          <button type="button" id="metric-timer" class="metric-badge" data-action="toggle-pause" aria-label="暂停计时">
            ${ICONS.pause}
            <span id="timer-text">${formatTime(game.elapsedSec)}</span>
          </button>
          <button type="button" class="icon-btn" data-action="open-more-tools" aria-label="更多工具">${ICONS.more}</button>
        </div>
      </header>

      <section id="context-strip" class="context-strip"></section>

      <section class="board-stage">
        <div class="board-frame">
          <div id="board-mount" style="width:100%;height:100%;"></div>
          <div id="pause-curtain" class="pause-curtain" style="display:none;">
            <span style="font-family:var(--font-serif);font-size:20px;font-weight:700;">已暂停思考</span>
            <span class="text-muted">计时器已静止 · 盘面内容已保护</span>
            <button type="button" class="btn-primary" style="width:auto;padding:10px 24px;" data-action="toggle-pause">继续解题</button>
          </div>
        </div>
      </section>

      <section class="game-controls">
        <div class="action-bar">
          <button type="button" class="action-btn" data-action="undo">
            ${ICONS.undo}
            <span>撤销</span>
          </button>
          <button type="button" class="action-btn" data-action="erase">
            ${ICONS.erase}
            <span>擦除</span>
          </button>
          <button type="button" id="btn-notes" class="action-btn" data-action="toggle-notes">
            ${ICONS.pencil}
            <span>笔记</span>
            <span id="badge-notes" class="action-badge" style="display:none;">ON</span>
          </button>
          <button type="button" id="btn-fast" class="action-btn" data-action="toggle-fast">
            ${ICONS.bolt}
            <span>连点</span>
            <span id="badge-fast" class="action-badge" style="display:none;">ON</span>
          </button>
          <button type="button" class="action-btn" data-action="smart-hint">
            ${ICONS.bulb}
            <span>提示</span>
          </button>
        </div>

        <div id="numpad" class="numpad">
          ${[1, 2, 3, 4, 5, 6, 7, 8, 9]
            .map(
              (d) => `<button type="button" class="num-key" data-action="num-key" data-digit="${d}">
                <span class="num-main">${d}</span>
                <span class="num-rem" id="rem-${d}">9</span>
              </button>`
            )
            .join('')}
        </div>
      </section>
    </main>
  `;
}

export function renderContextBanner({ game }) {
  if (game.hint) {
    const h = game.hint;
    let actionBtn = '';
    if (h.technique === 'mistake_alert') {
      actionBtn = `<button type="button" class="mini-btn" data-action="apply-hint">擦除此格</button>`;
    } else if (h.value > 0) {
      actionBtn = `<button type="button" class="mini-btn" data-action="apply-hint">填入 ${h.value}</button>`;
    } else if (h.eliminations && h.eliminations.length > 0) {
      actionBtn = `<button type="button" class="mini-btn" data-action="apply-hint">标记删减</button>`;
    }
    return `
      <div class="info-banner is-hint">
        <div class="hint-head">
          <span class="hint-title">${escHtml(h.titleZh)}</span>
          <div class="hint-actions">
            ${actionBtn}
            <button type="button" class="mini-btn ghost" data-action="dismiss-hint">收起</button>
          </div>
        </div>
        <div class="hint-body">${escHtml(h.explanationZh)}</div>
      </div>
    `;
  }

  if (game.isFailed) {
    return `
      <div class="info-banner" style="border-color:var(--error);background:var(--error-bg);">
        <span style="color:var(--error);font-weight:600;">失误已达 3 次</span>
        <div class="hint-actions">
          <button type="button" class="mini-btn" data-action="revive-undo">撤销继续</button>
          <button type="button" class="mini-btn ghost" data-action="revive-unlimited">无限试错</button>
        </div>
      </div>
    `;
  }

  if (game.selectedCell !== null) {
    const selVal = game.board[game.selectedCell];
    const isWrongSelected =
      game.puzzle[game.selectedCell] === 0 &&
      selVal !== 0 &&
      game.solution &&
      selVal !== game.solution[game.selectedCell];
    if (isWrongSelected) {
      return `
        <div class="info-banner" style="border-color:rgba(201,74,74,0.35);background:var(--error-bg);">
          <span style="color:var(--error);font-size:11.5px;font-weight:600;">数字有冲突：点新数字可直接覆盖，或再点 ${selVal} 擦除</span>
          <button type="button" class="mini-btn ghost" data-action="erase">擦除</button>
        </div>
      `;
    }
  }

  if (game.variant === 'killer' && game.selectedCell !== null && game.cages) {
    const cage = game.cages.find((c) => c.cells.includes(game.selectedCell));
    if (cage) {
      let sum = 0;
      let empty = 0;
      for (const idx of cage.cells) {
        if (game.board[idx]) sum += game.board[idx];
        else empty++;
      }
      const rem = cage.sum - sum;
      return `
        <div class="info-banner">
          <span>虚线笼和 <strong>${cage.sum}</strong> · ${
            empty > 0 ? `还需 ${empty} 格凑 <strong>${rem}</strong>` : rem === 0 ? '已完成 ✓' : '和值异常'
          }</span>
          ${
            empty > 0 && empty <= 4
              ? `<button type="button" class="mini-btn" data-action="open-killer-combos">和值拆分</button>`
              : `<button type="button" class="mini-btn ghost" data-action="share-pk">${ICONS.share} 分享同题</button>`
          }
        </div>
      `;
    }
  }

  if (game.challengeInfo) {
    return `
      <div class="info-banner">
        <span>来自 <strong>${escHtml(game.challengeInfo.from || 'TA')}</strong> 的同题挑战${
          game.challengeInfo.time ? `（目标 ${formatTime(game.challengeInfo.time)}）` : ''
        }</span>
        <button type="button" class="mini-btn ghost" data-action="share-pk">${ICONS.share} 转发</button>
      </div>
    `;
  }

  return `
    <div class="info-banner">
      <span class="text-muted">${
        game.fastMode
          ? '连点模式已开：先点数字再连点空格'
          : game.notesMode
            ? '笔记模式已开：轻点数字记录候选数'
            : '点选格子填数，或开启「连点」极速通关'
      }</span>
      <button type="button" class="mini-btn ghost" data-action="share-pk">${ICONS.share} 情侣同题</button>
    </div>
  `;
}

export function renderModal(innerHtml, { locked = false } = {}) {
  return `<div class="modal-backdrop" data-action="close-modal-backdrop" ${locked ? 'data-locked="true"' : ''}><div class="modal-sheet">${innerHtml}</div></div>`;
}

export function renderCalendarModal(account) {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const firstDow = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const todayDay = now.getDate();

  const dows = ['日', '一', '二', '三', '四', '五', '六']
    .map((d) => `<div class="cal-dow">${d}</div>`)
    .join('');

  const blanks = Array.from({ length: firstDow }, () => '<div></div>').join('');
  const days = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const done = account.dailyCompleted?.[key];
    const isFuture = d > todayDay;
    const isToday = d === todayDay;
    days.push(`
      <button type="button" class="cal-day ${done ? 'is-done' : ''} ${isToday ? 'is-today' : ''} ${isFuture ? 'is-future' : ''}" data-action="start-daily" data-date="${key}">
        <span>${d}</span>
        ${done ? '<span style="font-size:9px;">✓</span>' : ''}
      </button>
    `);
  }

  return renderModal(`
    <div class="modal-header">
      <h2 class="modal-title">${year} 年 ${month + 1} 月每日挑战</h2>
      <button type="button" class="icon-btn" data-action="close-modal">${ICONS.close}</button>
    </div>
    <p class="text-muted" style="margin:0;">点击本月任意已解锁日期即可补卡，每日同一逻辑种子。</p>
    <div class="calendar-grid">${dows}${blanks}${days.join('')}</div>
  `);
}

export function renderSettingsModal(account, syncCode) {
  return renderModal(`
    <div class="modal-header">
      <h2 class="modal-title">主题、偏好与跨机同步</h2>
      <button type="button" class="icon-btn" data-action="close-modal">${ICONS.close}</button>
    </div>

    <div>
      <span class="field-label">视觉皮肤（实时切换）</span>
      <div class="diff-grid">
        ${THEMES.map(
          (t) => `<button type="button" class="diff-pill ${t.id === account.theme ? 'is-active' : ''}" data-action="set-theme" data-theme="${t.id}">${t.name}</button>`
        ).join('')}
      </div>
    </div>

    <label class="check-row">
      <span>按键轻柔音效</span>
      <input type="checkbox" data-setting="soundEnabled" ${account.soundEnabled !== false ? 'checked' : ''} />
    </label>
    <label class="check-row">
      <span>3 次失误上限（关闭即休闲无限试错）</span>
      <input type="checkbox" data-setting="mistakeLimitEnabled" ${account.mistakeLimitEnabled !== false ? 'checked' : ''} />
    </label>
    <label class="check-row">
      <span>填数时自动清除同行/列/宫冲突笔记</span>
      <input type="checkbox" data-setting="autoRemoveNotes" ${account.autoRemoveNotes !== false ? 'checked' : ''} />
    </label>
    <label class="check-row">
      <span>高亮相同数字及对应候选数</span>
      <input type="checkbox" data-setting="highlightSameDigits" ${account.highlightSameDigits !== false ? 'checked' : ''} />
    </label>

    <div class="divider"></div>

    <div>
      <span class="field-label">一键同步码（换手机或清缓存时复制保存）</span>
      <textarea id="sync-export-box" class="sync-textarea" readonly>${escHtml(syncCode)}</textarea>
      <div style="display:flex;gap:8px;margin-top:8px;">
        <button type="button" class="btn-secondary" style="flex:1;" data-action="copy-sync-code">复制同步码</button>
        <button type="button" class="btn-secondary" style="flex:1;" data-action="open-import-sync">导入其他同步码</button>
      </div>
    </div>

    <button type="button" class="btn-secondary" data-action="switch-account" style="color:var(--error);">切换 / 退出当前玩家 (${escHtml(account.name)})</button>
  `);
}

export function renderImportSyncModal(errorMsg = '', needPin = false, prevCode = '') {
  return renderModal(`
    <div class="modal-header">
      <h2 class="modal-title">导入进度同步码</h2>
      <button type="button" class="icon-btn" data-action="close-modal">${ICONS.close}</button>
    </div>
    <p class="text-muted" style="margin:0;">粘贴此前导出的 <code>XY1-...</code> 同步码，即可恢复关卡数、每日打卡和统计。</p>
    <textarea id="sync-import-box" class="sync-textarea" placeholder="在此粘贴 XY1- 开头的同步码...">${escHtml(prevCode)}</textarea>
    ${
      needPin
        ? `<div>
            <label class="field-label" for="sync-import-pin">原账号口令（覆盖受口令保护的同名档案需验证）</label>
            <input id="sync-import-pin" class="text-input" type="password" inputmode="numeric" maxlength="12" placeholder="请输入原口令" />
          </div>`
        : ''
    }
    ${errorMsg ? `<div class="error-text">${escHtml(errorMsg)}</div>` : ''}
    <button type="button" class="btn-primary" data-action="confirm-import-sync">校验并恢复进度</button>
  `);
}

export function renderKillerCombosModal(cage, board) {
  const used = new Set();
  let filledSum = 0;
  let emptyCount = 0;
  for (const idx of cage.cells) {
    if (board[idx]) {
      used.add(board[idx]);
      filledSum += board[idx];
    } else {
      emptyCount++;
    }
  }
  const remSum = cage.sum - filledSum;
  const combos = getKillerCombinations(remSum, emptyCount, used);

  return renderModal(`
    <div class="modal-header">
      <h2 class="modal-title">杀手笼和值拆分 · 目标 ${cage.sum}</h2>
      <button type="button" class="icon-btn" data-action="close-modal">${ICONS.close}</button>
    </div>
    <p class="text-muted" style="margin:0;">剩余 ${emptyCount} 格需凑和值 <strong>${remSum}</strong>${
      used.size > 0 ? `（已用数字：${Array.from(used).sort().join('、')}）` : ''
    }：</p>
    <div class="combo-chips">
      ${
        combos.length > 0
          ? combos.map((c) => `<span class="combo-chip">${c.join(' + ')}</span>`).join('')
          : '<span class="error-text">当前已填数字下无合法拆分，请检查笼内数字。</span>'
      }
    </div>
  `);
}

export function renderMoreToolsModal(game) {
  return renderModal(`
    <div class="modal-header">
      <h2 class="modal-title">本局辅助工具</h2>
      <button type="button" class="icon-btn" data-action="close-modal">${ICONS.close}</button>
    </div>
    <button type="button" class="btn-secondary" data-action="auto-fill-notes" style="justify-content:flex-start;padding:12px 14px;">
      ✎ 一键生成全部合法候选数（高难局推荐）
    </button>
    <button type="button" class="btn-secondary" data-action="share-pk" style="justify-content:flex-start;padding:12px 14px;">
      ♡ 生成同题 PK 链接发送给 TA
    </button>
    <button type="button" class="btn-secondary" data-action="open-settings" style="justify-content:flex-start;padding:12px 14px;">
      ◐ 切换纸质/深色护眼主题与设置
    </button>
    <button type="button" class="btn-secondary" data-action="restart-game" style="justify-content:flex-start;padding:12px 14px;color:var(--error);">
      ↺ 重新开始当前棋局（种子 ${escHtml(game.seed)}）
    </button>
  `);
}

export function renderVictoryModal({ game, victoryMeta }) {
  const challenge = game.challengeInfo;
  let challengeCompare = '';
  if (challenge && challenge.time) {
    const diff = game.elapsedSec - Number(challenge.time);
    const msg =
      diff < 0
        ? `比 ${escHtml(challenge.from || 'TA')} 快了 ${Math.abs(diff)} 秒！`
        : diff === 0
          ? `与 ${escHtml(challenge.from || 'TA')} 完全打平！`
          : `比 ${escHtml(challenge.from || 'TA')} 慢了 ${diff} 秒，再来一局？`;
    challengeCompare = `<div class="pill pill-accent" style="align-self:center;padding:6px 12px;">${msg}</div>`;
  }

  return renderModal(`
    <div style="text-align:center;display:flex;flex-direction:column;gap:8px;">
      <span class="pill pill-gold" style="align-self:center;">
        ${victoryMeta?.isNewBest ? '新个人最快纪录 ✦' : '完美破解'}
      </span>
      <h2 class="modal-title" style="font-size:22px;">
        ${game.dailyDate ? '今日挑战已通关' : `第 ${game.displayLevel} 关 通关`}
      </h2>
      ${challengeCompare}
    </div>

    <div class="victory-stats-grid">
      <div class="victory-stat">
        <div class="stat-num">${formatTime(game.elapsedSec)}</div>
        <div class="stat-lbl">用时</div>
      </div>
      <div class="victory-stat">
        <div class="stat-num">${game.mistakes}</div>
        <div class="stat-lbl">失误</div>
      </div>
      <div class="victory-stat">
        <div class="stat-num">${game.hintsUsed}</div>
        <div class="stat-lbl">提示</div>
      </div>
    </div>

    <div style="display:flex;gap:8px;">
      <button type="button" class="btn-secondary" style="flex:1;" data-action="share-pk">${ICONS.share} 挑战 TA</button>
      <button type="button" class="btn-secondary" style="flex:1;" data-action="back-home">返回首页</button>
    </div>
    ${
      game.dailyDate
        ? `<button type="button" class="btn-primary" data-action="open-calendar-after-win">查看每日挑战日历</button>`
        : `<button type="button" class="btn-primary" data-action="next-level">继续下一关</button>`
    }
  `);
}

export function renderGameOverModal() {
  return renderModal(
    `
    <div style="text-align:center;display:flex;flex-direction:column;gap:8px;">
      <h2 class="modal-title" style="font-size:20px;">本局失误已达 3 次</h2>
      <p class="text-muted" style="margin:0;">可直接撤销刚才那步错格继续，或关闭上限开启无限试错。</p>
    </div>
    <button type="button" class="btn-primary" data-action="revive-undo">撤销刚才的错格并继续</button>
    <button type="button" class="btn-secondary" data-action="revive-unlimited">关闭 3 次上限，无限试错继续</button>
    <div style="display:flex;gap:8px;">
      <button type="button" class="btn-secondary" style="flex:1;" data-action="restart-game">重开本局</button>
      <button type="button" class="btn-secondary" style="flex:1;" data-action="back-home">返回首页</button>
    </div>
  `,
    { locked: true }
  );
}
