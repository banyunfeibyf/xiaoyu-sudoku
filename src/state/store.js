/**
 * Account management, settings, statistics, daily progress, and active game persistence.
 */

import { hashString } from '../engine/prng.js';
import { decodeSyncCode, encodeSyncCode } from './syncCode.js';

const ACCOUNTS_KEY = 'xiaoyu_sudoku_accounts_v1';
const ACTIVE_ID_KEY = 'xiaoyu_sudoku_active_v1';

const memoryFallback = new Map();
function getStorage() {
  try {
    if (typeof localStorage !== 'undefined' && localStorage) return localStorage;
  } catch {
    // ignore
  }
  return {
    getItem: (k) => (memoryFallback.has(k) ? memoryFallback.get(k) : null),
    setItem: (k, v) => memoryFallback.set(k, String(v)),
    removeItem: (k) => memoryFallback.delete(k),
  };
}

function hashPin(pin) {
  const clean = String(pin || '').trim();
  if (!clean) return null;
  return hashString(`xy-pin:${clean}`).toString(16);
}

function defaultAccount(name, options = {}) {
  const trimmed = name.trim();
  const isXiaoyu = trimmed === '小于';
  return {
    id: `acc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: trimmed,
    pinHash: options.pin ? hashPin(options.pin) : null,
    theme: options.theme || 'ivory',
    soundEnabled: true,
    mistakeLimitEnabled: true,
    autoRemoveNotes: true,
    highlightSameDigits: true,
    honorStart3000: options.honorStart3000 !== undefined ? Boolean(options.honorStart3000) : isXiaoyu,
    levels: { classic: 1, killer: 1, diagonal: 1 },
    dailyCompleted: {},
    stats: {},
    activeGame: null,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

function loadAccountsMap() {
  const raw = getStorage().getItem(ACCOUNTS_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveAccountsMap(map) {
  getStorage().setItem(ACCOUNTS_KEY, JSON.stringify(map));
}

export function listAccounts() {
  const map = loadAccountsMap();
  return Object.values(map).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export function getActiveAccount() {
  const activeId = getStorage().getItem(ACTIVE_ID_KEY);
  if (!activeId) return null;
  const map = loadAccountsMap();
  return map[activeId] || null;
}

export function createOrLoginAccount({ name, pin = '', honorStart3000 }) {
  const clean = String(name || '').trim();
  if (!clean) throw new Error('请输入玩家昵称');
  if (clean.length > 16) throw new Error('昵称最多 16 个字符');

  const map = loadAccountsMap();
  const existing = Object.values(map).find(
    (a) => a.name.toLowerCase() === clean.toLowerCase()
  );

  if (existing) {
    if (existing.pinHash && existing.pinHash !== hashPin(pin)) {
      throw new Error('口令密码不正确');
    }
    existing.updatedAt = Date.now();
    map[existing.id] = existing;
    saveAccountsMap(map);
    getStorage().setItem(ACTIVE_ID_KEY, existing.id);
    return existing;
  }

  const created = defaultAccount(clean, { pin, honorStart3000 });
  map[created.id] = created;
  saveAccountsMap(map);
  getStorage().setItem(ACTIVE_ID_KEY, created.id);
  return created;
}

export function loginExistingById(accountId, pin = '') {
  const map = loadAccountsMap();
  const acc = map[accountId];
  if (!acc) throw new Error('未找到该玩家档案');
  if (acc.pinHash && acc.pinHash !== hashPin(pin)) {
    throw new Error('口令密码不正确');
  }
  acc.updatedAt = Date.now();
  map[acc.id] = acc;
  saveAccountsMap(map);
  getStorage().setItem(ACTIVE_ID_KEY, acc.id);
  return acc;
}

export function logoutAccount() {
  getStorage().removeItem(ACTIVE_ID_KEY);
}

export function updateAccount(accountId, updater) {
  const map = loadAccountsMap();
  const acc = map[accountId];
  if (!acc) return null;
  const next = typeof updater === 'function' ? updater({ ...acc }) : { ...acc, ...updater };
  next.updatedAt = Date.now();
  map[accountId] = next;
  saveAccountsMap(map);
  return next;
}

export function saveActiveGame(accountId, gameSnapshot) {
  return updateAccount(accountId, (acc) => {
    const trimmedUndo = Array.isArray(gameSnapshot.undoStack)
      ? gameSnapshot.undoStack.slice(-80)
      : [];
    return {
      ...acc,
      activeGame: {
        ...gameSnapshot,
        undoStack: trimmedUndo,
        savedAt: Date.now(),
      },
    };
  });
}

export function clearActiveGame(accountId) {
  return updateAccount(accountId, (acc) => ({ ...acc, activeGame: null }));
}

export function recordVictory(accountId, { variant, difficulty, elapsedSec, mistakes, hintsUsed, dailyDate, isLevelProgression }) {
  let metaOut = { isNewBest: false, totalWins: 0, displayLevelCompleted: 1 };
  const updated = updateAccount(accountId, (acc) => {
    const key = `${variant}:${difficulty}`;
    const prev = acc.stats[key] || {
      played: 0,
      won: 0,
      bestTimeSec: null,
      totalTimeSec: 0,
      currentStreak: 0,
      bestStreak: 0,
      zeroMistakeWins: 0,
    };
    const isNewBest = prev.bestTimeSec === null || elapsedSec < prev.bestTimeSec;
    const nextStreak = prev.currentStreak + 1;
    const nextStat = {
      played: prev.played + 1,
      won: prev.won + 1,
      bestTimeSec: isNewBest ? elapsedSec : prev.bestTimeSec,
      totalTimeSec: prev.totalTimeSec + elapsedSec,
      currentStreak: nextStreak,
      bestStreak: Math.max(prev.bestStreak, nextStreak),
      zeroMistakeWins: prev.zeroMistakeWins + (mistakes === 0 ? 1 : 0),
    };

    const nextLevels = { ...acc.levels };
    const currentLevel = nextLevels[variant] || 1;
    if (isLevelProgression) {
      nextLevels[variant] = currentLevel + 1;
    }

    const nextDaily = { ...acc.dailyCompleted };
    if (dailyDate) {
      const prevDaily = nextDaily[dailyDate];
      if (!prevDaily || elapsedSec < prevDaily.timeSec) {
        nextDaily[dailyDate] = { timeSec: elapsedSec, mistakes, hintsUsed };
      }
    }

    const nextStats = { ...acc.stats, [key]: nextStat };
    const totalWins = Object.values(nextStats).reduce((s, item) => s + (item.won || 0), 0);
    metaOut = {
      isNewBest,
      totalWins,
      displayLevelCompleted: getDisplayLevel(acc, variant, currentLevel),
    };

    return {
      ...acc,
      levels: nextLevels,
      dailyCompleted: nextDaily,
      stats: nextStats,
      activeGame: null,
    };
  });

  return { account: updated, ...metaOut };
}

export function recordLoss(accountId, { variant, difficulty }) {
  return updateAccount(accountId, (acc) => {
    const key = `${variant}:${difficulty}`;
    const prev = acc.stats[key] || {
      played: 0,
      won: 0,
      bestTimeSec: null,
      totalTimeSec: 0,
      currentStreak: 0,
      bestStreak: 0,
      zeroMistakeWins: 0,
    };
    return {
      ...acc,
      stats: {
        ...acc.stats,
        [key]: {
          ...prev,
          played: prev.played + 1,
          currentStreak: 0,
        },
      },
      activeGame: null,
    };
  });
}

export function getDisplayLevel(account, variant, rawLevel) {
  const lvl = rawLevel || (account?.levels?.[variant] || 1);
  if (variant === 'classic' && account?.honorStart3000) {
    return 3000 + lvl;
  }
  return lvl;
}

export function getAggregatedStats(account) {
  const entries = Object.values(account?.stats || {});
  let totalWins = 0;
  let totalPlayed = 0;
  let bestStreak = 0;
  let bestTimeSec = null;
  let zeroMistakeWins = 0;

  for (const s of entries) {
    totalWins += s.won || 0;
    totalPlayed += s.played || 0;
    bestStreak = Math.max(bestStreak, s.bestStreak || 0);
    zeroMistakeWins += s.zeroMistakeWins || 0;
    if (s.bestTimeSec !== null && (bestTimeSec === null || s.bestTimeSec < bestTimeSec)) {
      bestTimeSec = s.bestTimeSec;
    }
  }
  return { totalWins, totalPlayed, bestStreak, bestTimeSec, zeroMistakeWins };
}

export function exportAccountSyncCode(account) {
  return encodeSyncCode(account);
}

export function importAccountFromSyncCode(codeStr) {
  const data = decodeSyncCode(codeStr);
  const map = loadAccountsMap();
  const existing = Object.values(map).find(
    (a) => a.name.toLowerCase() === data.name.trim().toLowerCase()
  );

  const id = existing
    ? existing.id
    : `acc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

  const restored = {
    id,
    name: data.name.trim(),
    pinHash: data.pinHash || null,
    theme: data.theme || 'ivory',
    soundEnabled: data.soundEnabled !== false,
    mistakeLimitEnabled: data.mistakeLimitEnabled !== false,
    autoRemoveNotes: data.autoRemoveNotes !== false,
    highlightSameDigits: data.highlightSameDigits !== false,
    honorStart3000: Boolean(data.honorStart3000),
    levels: data.levels || { classic: 1, killer: 1, diagonal: 1 },
    dailyCompleted: data.dailyCompleted || {},
    stats: data.stats || {},
    activeGame: existing?.activeGame || null,
    createdAt: existing?.createdAt || Date.now(),
    updatedAt: Date.now(),
  };

  map[id] = restored;
  saveAccountsMap(map);
  getStorage().setItem(ACTIVE_ID_KEY, id);
  return restored;
}
