const UI_THEME_KEY = 'xiaoyu_ui_theme_v1';

const THEMES = [
  { id: 'ivory', name: '极简瓷白', bg: '#F5F5F7', frontColor: '#000000' },
  { id: 'blush', name: '星光樱粉', bg: '#FAF5F6', frontColor: '#000000' },
  { id: 'celadon', name: '远峰青瓷', bg: '#F2F6F5', frontColor: '#000000' },
  { id: 'midnight', name: '午夜深空', bg: '#000000', frontColor: '#ffffff' },
];

function getThemeMeta(themeId) {
  return THEMES.find((t) => t.id === themeId) || THEMES[0];
}

function saveUiTheme(themeId) {
  const valid = getThemeMeta(themeId).id;
  if (typeof wx !== 'undefined' && typeof wx.setStorageSync === 'function') {
    try {
      wx.setStorageSync(UI_THEME_KEY, valid);
    } catch (_) {}
  }
  return valid;
}

function getSavedTheme(account) {
  if (account && account.theme && THEMES.some((t) => t.id === account.theme)) {
    return account.theme;
  }
  if (typeof wx !== 'undefined' && typeof wx.getStorageSync === 'function') {
    try {
      const saved = wx.getStorageSync(UI_THEME_KEY);
      if (saved && THEMES.some((t) => t.id === saved)) return saved;
    } catch (_) {}
  }
  return 'ivory';
}

function applyNavTheme(themeId) {
  const meta = getThemeMeta(themeId);
  if (typeof wx !== 'undefined' && typeof wx.setNavigationBarColor === 'function') {
    try {
      wx.setNavigationBarColor({
        frontColor: meta.frontColor,
        backgroundColor: meta.bg,
        animation: { duration: 150, timingFunc: 'easeIn' },
      });
    } catch (_) {
      // ignore if called off-page
    }
  }
  return meta;
}

function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function haptic(type, enabled) {
  if (enabled === false) return;
  if (typeof wx !== 'undefined' && typeof wx.vibrateShort === 'function') {
    try {
      wx.vibrateShort({ type: type || 'light' });
    } catch (_) {
      // ignore
    }
  }
}

module.exports = {
  THEMES,
  getThemeMeta,
  getSavedTheme,
  saveUiTheme,
  applyNavTheme,
  formatTime,
  haptic,
};
