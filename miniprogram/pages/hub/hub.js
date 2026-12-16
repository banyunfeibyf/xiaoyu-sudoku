const { getActiveAccount, getDisplayLevel, updateAccount } = require('../../utils/store');
const { THEMES, applyNavTheme, getSavedTheme, saveUiTheme } = require('../../utils/themes');

const INTEL_NAMES = {
  open: '明棋',
  disguise: '暗子潜伏',
  fog: '战争迷雾',
  both: '迷雾暗子',
};

Page({
  data: {
    theme: 'ivory',
    themes: THEMES,
    sudokuBadge: '点击开启档案',
    sudokuSub: '经典 · 杀手 · 对角线 · 每日挑战',
    xiangqiBadge: 'v0.13 升级版',
    xiangqiSub: '迷雾暗子 · 五大棋盘 · 自由布阵 · 14 关战役',
    hasSudokuResume: false,
    hasXiangqiSave: false,
    hasCampaignSave: false,
  },

  onLoad() {
    this._refresh();
  },

  onShow() {
    this._refresh();
  },

  onShareAppMessage() {
    return {
      title: '游艺馆 · 小于数独 & 炮火象棋升级版',
      path: '/pages/hub/hub',
    };
  },

  _refresh() {
    const account = getActiveAccount();
    const theme = getSavedTheme(account);
    applyNavTheme(theme);

    let sudokuBadge = '点击登录档案';
    let hasSudokuResume = false;
    if (account) {
      const lv = getDisplayLevel(account, 'classic');
      sudokuBadge = `${account.name} · 第 ${lv} 关`;
      hasSudokuResume = Boolean(account.activeGame && Array.isArray(account.activeGame.board));
    }

    let xiangqiBadge = 'v0.13 · 迷雾暗子';
    let hasXiangqiSave = false;
    let hasCampaignSave = false;
    if (typeof wx !== 'undefined' && typeof wx.getStorageSync === 'function') {
      try {
        const rawXq = wx.getStorageSync('xiaoyu_xiangqi_save_v1');
        if (rawXq) {
          const parsed = typeof rawXq === 'string' ? JSON.parse(rawXq) : rawXq;
          if (parsed && parsed.state) {
            hasXiangqiSave = true;
            const im = INTEL_NAMES[parsed.state.intelMode || 'open'] || '明棋';
            const cnt = Array.isArray(parsed.records) ? parsed.records.length : 0;
            xiangqiBadge = `进行中 · ${im} · 第 ${cnt} 手`;
          }
        }
        const rawCp = wx.getStorageSync('xiaoyu_campaign_save_v1');
        if (rawCp) hasCampaignSave = true;
      } catch (_) {}
    }

    this.setData({
      theme,
      sudokuBadge,
      hasSudokuResume,
      xiangqiBadge,
      hasXiangqiSave,
      hasCampaignSave,
    });
  },

  onSelectTheme(e) {
    const theme = e.currentTarget.dataset.theme;
    const valid = saveUiTheme(theme);
    const acc = getActiveAccount();
    if (acc) updateAccount(acc.id, { theme: valid });
    applyNavTheme(valid);
    this.setData({ theme: valid });
  },

  onEnterSudoku() {
    const acc = getActiveAccount();
    if (acc) {
      wx.navigateTo({ url: '/pages/home/home' });
    } else {
      wx.navigateTo({ url: '/pages/login/login' });
    }
  },

  onEnterXiangqiHub() {
    wx.navigateTo({ url: '/pages/xiangqi-hub/xiangqi-hub' });
  },
});
