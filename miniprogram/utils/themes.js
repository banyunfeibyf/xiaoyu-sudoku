const THEMES = [
  { id: 'ivory', name: '晨曦宣纸', bg: '#FAF6F0', frontColor: '#000000' },
  { id: 'blush', name: '樱雾微醺', bg: '#FCF7F8', frontColor: '#000000' },
  { id: 'celadon', name: '雨过青瓷', bg: '#F3F7F5', frontColor: '#000000' },
  { id: 'midnight', name: '深夜星墨', bg: '#15171C', frontColor: '#ffffff' },
];

function getThemeMeta(themeId) {
  return THEMES.find((t) => t.id === themeId) || THEMES[0];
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
  applyNavTheme,
  formatTime,
  haptic,
};
