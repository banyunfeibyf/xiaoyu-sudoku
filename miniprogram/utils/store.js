const { hashString } = require('../engine/prng');
const { decodeSyncCode, encodeSyncCode } = require('../engine/syncCode');

const ACCOUNTS_KEY = 'xiaoyu_sudoku_accounts_v1';
const ACTIVE_ID_KEY = 'xiaoyu_sudoku_active_v1';
const VALID_THEMES = new Set(['ivory', 'blush', 'celadon', 'midnight']);

const memoryFallback = new Map();

function storageGet(key) {
  if (typeof wx !== 'undefined' && typeof wx.getStorageSync === 'function') {
    try {
      const val = wx.getStorageSync(key);
      return val === '' || val === undefined ? null : val;
    } catch (_) {
      // fallback
    }
  }
  return memoryFallback.has(key) ? memoryFallback.get(key) : null;
}

function storageSet(key, val) {
  if (typeof wx !== 'undefined' && typeof wx.setStorageSync === 'function') {
    try {
      wx.setStorageSync(key, val);
      return;
    } catch (_) {
      // fallback
    }
  }
  memoryFallback.set(key, String(val));
}

function storageRemove(key) {
  if (typeof wx !== 'undefined' && typeof wx.removeStorageSync === 'function') {
    try {
      wx.removeStorageSync(key);
      return;
    } catch (_) {
      // fallback
    }
  }
  memoryFallback.delete(key);
}

function isPlainObj(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function toSafeInt(v, fallback = 1, min = 1, max = 999999) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(n)));
}

function sanitizeLevels(rawLevels) {
  const src = isPlainObj(rawLevels) ? rawLevels : {};
  return {
    classic: toSafeInt(src.classic, 1),
    killer: toSafeInt(src.killer, 1),
    diagonal: toSafeInt(src.diagonal, 1),
  };
}

function sanitizeDailyCompleted(rawDaily) {
  if (!isPlainObj(rawDaily)) return {};
  const out = {};
  for (const [k, v] of Object.entries(rawDaily)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || !isPlainObj(v)) continue;
    out[k] = {
      timeSec: toSafeInt(v.timeSec, 0, 0, 86400),
      mistakes: toSafeInt(v.mistakes, 0, 0, 999),
      hintsUsed: toSafeInt(v.hintsUsed, 0, 0, 999),
    };
  }
  return out;
}

function sanitizeStats(rawStats) {
  if (!isPlainObj(rawStats)) return {};
  const out = {};
  for (const [k, v] of Object.entries(rawStats)) {
    if (!/^(classic|killer|diagonal):(easy|medium|hard|expert|master)$/.test(k) || !isPlainObj(v)) continue;
    out[k] = {
      played: toSafeInt(v.played, 0, 0, 999999),
      won: toSafeInt(v.won, 0, 0, 999999),
      bestTimeSec: v.bestTimeSec === null || v.bestTimeSec === undefined ? null : toSafeInt(v.bestTimeSec, 0, 0, 86400),
      totalTimeSec: toSafeInt(v.totalTimeSec, 0, 0, 99999999),
      currentStreak: toSafeInt(v.currentStreak, 0, 0, 999999),
      bestStreak: toSafeInt(v.bestStreak, 0, 0, 999999),
      zeroMistakeWins: toSafeInt(v.zeroMistakeWins, 0, 0, 999999),
    };
  }
  return out;
}

function sanitizeAccount(raw) {
  if (!isPlainObj(raw) || typeof raw.id !== 'string' || typeof raw.name !== 'string') return null;
  const cleanName = raw.name.trim().slice(0, 16);
  if (!cleanName) return null;
  return {
    id: raw.id,
    name: cleanName,
    pinHash: typeof raw.pinHash === 'string' && raw.pinHash ? raw.pinHash : null,
    theme: VALID_THEMES.has(raw.theme) ? raw.theme : 'ivory',
    soundEnabled: raw.soundEnabled !== false,
    hapticEnabled: raw.hapticEnabled !== false,
    mistakeLimitEnabled: raw.mistakeLimitEnabled !== false,
    autoRemoveNotes: raw.autoRemoveNotes !== false,
    highlightSameDigits: raw.highlightSameDigits !== false,
    honorStart3000: Boolean(raw.honorStart3000),
    levels: sanitizeLevels(raw.levels),
    dailyCompleted: sanitizeDailyCompleted(raw.dailyCompleted),
    stats: sanitizeStats(raw.stats),
    activeGame: isPlainObj(raw.activeGame) ? raw.activeGame : null,
    createdAt: Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
    updatedAt: Number.isFinite(raw.updatedAt) ? raw.updatedAt : Date.now(),
  };
}

function hashPin(pin) {
  const clean = String(pin || '').trim();
  if (!clean) return null;
  return hashString(`xy-pin:${clean}`).toString(16);
}

function defaultAccount(name, options = {}) {
  const trimmed = name.trim().slice(0, 16);
  const isXiaoyu = trimmed === '小于';
  return {
    id: `acc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: trimmed,
    pinHash: options.pin ? hashPin(options.pin) : null,
    theme: options.theme || 'ivory',
    soundEnabled: true,
    hapticEnabled: true,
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
  const raw = storageGet(ACCOUNTS_KEY);
  if (!raw) return {};
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!isPlainObj(parsed)) return {};
    const clean = {};
    for (const [k, v] of Object.entries(parsed)) {
      const acc = sanitizeAccount(v);
      if (acc) clean[k] = acc;
    }
    return clean;
  } catch (_) {
    return {};
  }
}

function saveAccountsMap(map) {
  storageSet(ACCOUNTS_KEY, JSON.stringify(map));
}

function listAccounts() {
  const map = loadAccountsMap();
  return Object.values(map).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

function getActiveAccount() {
  const activeId = storageGet(ACTIVE_ID_KEY);
  if (!activeId) return null;
  const map = loadAccountsMap();
  return map[activeId] || null;
}

function createOrLoginAccount({ name, pin = '', honorStart3000 }) {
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
    if (!existing.pinHash && String(pin || '').trim()) {
      existing.pinHash = hashPin(pin);
    }
    existing.updatedAt = Date.now();
    map[existing.id] = existing;
    saveAccountsMap(map);
    storageSet(ACTIVE_ID_KEY, existing.id);
    return existing;
  }

  const created = defaultAccount(clean, { pin, honorStart3000 });
  map[created.id] = created;
  saveAccountsMap(map);
  storageSet(ACTIVE_ID_KEY, created.id);
  return created;
}

function loginExistingById(accountId, pin = '') {
  const map = loadAccountsMap();
  const acc = map[accountId];
  if (!acc) throw new Error('未找到该玩家档案');
  if (acc.pinHash && acc.pinHash !== hashPin(pin)) {
    throw new Error('口令密码不正确');
  }
  acc.updatedAt = Date.now();
  map[acc.id] = acc;
  saveAccountsMap(map);
  storageSet(ACTIVE_ID_KEY, acc.id);
  return acc;
}

function logoutAccount() {
  storageRemove(ACTIVE_ID_KEY);
}

function updateAccount(accountId, updater) {
  const map = loadAccountsMap();
  const acc = map[accountId];
  if (!acc) return null;
  const next = typeof updater === 'function' ? updater({ ...acc }) : { ...acc, ...updater };
  next.updatedAt = Date.now();
  map[accountId] = next;
  saveAccountsMap(map);
  return next;
}

function saveActiveGame(accountId, gameSnapshot) {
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

function clearActiveGame(accountId) {
  return updateAccount(accountId, (acc) => ({ ...acc, activeGame: null }));
}

function getDisplayLevel(account, variant, rawLevel) {
  const levels = account?.levels;
  const hasLvl = levels && Object.prototype.hasOwnProperty.call(levels, variant);
  const lvl = rawLevel || (hasLvl ? levels[variant] : 1);
  if (variant === 'classic' && account?.honorStart3000) {
    return 3000 + lvl;
  }
  return lvl;
}

function recordVictory(accountId, { variant, difficulty, elapsedSec, mistakes, hintsUsed, dailyDate, isLevelProgression }) {
  let metaOut = { isNewBest: false, totalWins: 0, displayLevelCompleted: 1 };
  const updated = updateAccount(accountId, (acc) => {
    const key = `${variant}:${difficulty}`;
    const prevStats = sanitizeStats(acc.stats);
    const prev = prevStats[key] || {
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

    const nextLevels = sanitizeLevels(acc.levels);
    const currentLevel = Object.prototype.hasOwnProperty.call(nextLevels, variant) ? nextLevels[variant] : 1;
    if (isLevelProgression && Object.prototype.hasOwnProperty.call(nextLevels, variant)) {
      nextLevels[variant] = currentLevel + 1;
    }

    const nextDaily = sanitizeDailyCompleted(acc.dailyCompleted);
    if (dailyDate) {
      const prevDaily = nextDaily[dailyDate];
      if (!prevDaily || elapsedSec < prevDaily.timeSec) {
        nextDaily[dailyDate] = { timeSec: elapsedSec, mistakes, hintsUsed };
      }
    }

    const nextStats = { ...prevStats, [key]: nextStat };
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

function recordLoss(accountId, { variant, difficulty }) {
  return updateAccount(accountId, (acc) => {
    const key = `${variant}:${difficulty}`;
    const prevStats = sanitizeStats(acc.stats);
    const prev = prevStats[key] || {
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
        ...prevStats,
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

function getAggregatedStats(account) {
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

function exportAccountSyncCode(account) {
  return encodeSyncCode(account);
}

function importAccountFromSyncCode(codeStr, { verifyPin = '' } = {}) {
  const data = decodeSyncCode(codeStr);
  const cleanName = String(data.name || '').trim().slice(0, 16);
  if (!cleanName) throw new Error('同步码中昵称无效');

  const map = loadAccountsMap();
  const existing = Object.values(map).find(
    (a) => a.name.toLowerCase() === cleanName.toLowerCase()
  );

  if (existing && existing.pinHash) {
    const pinOk =
      (typeof data.pinHash === 'string' && data.pinHash === existing.pinHash) ||
      (String(verifyPin || '').trim() && hashPin(verifyPin) === existing.pinHash);
    if (!pinOk) {
      const err = new Error('本地已存在受口令保护的同名账号，请输入该账号原口令以确认覆盖');
      err.code = 'PIN_REQUIRED';
      throw err;
    }
  }

  const id = existing
    ? existing.id
    : `acc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

  const restored = {
    id,
    name: cleanName,
    pinHash:
      existing?.pinHash ||
      (typeof data.pinHash === 'string' && data.pinHash ? data.pinHash : null),
    theme: VALID_THEMES.has(data.theme) ? data.theme : 'ivory',
    soundEnabled: data.soundEnabled !== false,
    hapticEnabled: existing ? existing.hapticEnabled !== false : true,
    mistakeLimitEnabled: data.mistakeLimitEnabled !== false,
    autoRemoveNotes: data.autoRemoveNotes !== false,
    highlightSameDigits: data.highlightSameDigits !== false,
    honorStart3000: Boolean(data.honorStart3000),
    levels: sanitizeLevels(data.levels),
    dailyCompleted: sanitizeDailyCompleted(data.dailyCompleted),
    stats: sanitizeStats(data.stats),
    activeGame: existing?.activeGame || null,
    createdAt: existing?.createdAt || Date.now(),
    updatedAt: Date.now(),
  };

  map[id] = restored;
  saveAccountsMap(map);
  storageSet(ACTIVE_ID_KEY, id);
  return restored;
}

module.exports = {
  listAccounts,
  getActiveAccount,
  createOrLoginAccount,
  loginExistingById,
  logoutAccount,
  updateAccount,
  saveActiveGame,
  clearActiveGame,
  getDisplayLevel,
  recordVictory,
  recordLoss,
  getAggregatedStats,
  exportAccountSyncCode,
  importAccountFromSyncCode,
};
