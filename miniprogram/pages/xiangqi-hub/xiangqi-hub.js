const XQ = require('../../engine/xiangqiEngine');
const WarChess = require('../../engine/campaignEngine');
const { getActiveAccount } = require('../../utils/store');
const { applyNavTheme, getSavedTheme } = require('../../utils/themes');

const VARIANT_META = [
  { id: 'barrage', name: '炮阵争锋', dim: '11×12', tag: '推荐', desc: '六炮四马两车 · 巧借炮架制敌' },
  { id: 'siege', name: '万炮攻城', dim: '13×14', tag: '火力', desc: '八炮四车九兵 · 连锁交织火网' },
  { id: 'cavalry', name: '游骑裂阵', dim: '13×14', tag: '机动', desc: '八马三车分路穿插 · 合围包抄' },
  { id: 'balanced', name: '雷火演武', dim: '11×12', tag: '均衡', desc: '三车四马四炮 · 稳健多线攻防' },
  { id: 'classic', name: '经典象棋', dim: '9×10', tag: '传统', desc: '九路十行三十二子 · 纯粹国粹' },
];

const INTEL_NAMES = {
  open: '明棋',
  disguise: '暗子潜伏',
  fog: '战争迷雾',
  both: '迷雾暗子',
};

Page({
  data: {
    theme: 'ivory',
    variants: VARIANT_META,
    duelResume: null,
    campaignResume: null,
    showRules: false,
  },

  onLoad() {
    this._refresh();
  },

  onShow() {
    this._refresh();
  },

  onShareAppMessage() {
    return {
      title: '炮火象棋 v0.13 · 迷雾暗子 / 5 大棋盘 / 14 关孤山远征',
      path: '/pages/xiangqi-hub/xiangqi-hub',
    };
  },

  _refresh() {
    const account = getActiveAccount();
    const theme = getSavedTheme(account);
    applyNavTheme(theme);

    let duelResume = null;
    let campaignResume = null;
    if (typeof wx !== 'undefined' && typeof wx.getStorageSync === 'function') {
      try {
        const rawXq = wx.getStorageSync('xiaoyu_xiangqi_save_v1');
        if (rawXq) {
          const parsed = typeof rawXq === 'string' ? JSON.parse(rawXq) : rawXq;
          if (parsed && parsed.state && Array.isArray(parsed.state.board)) {
            const vObj = XQ.variants.find((v) => v.id === parsed.state.variantId);
            const im = INTEL_NAMES[parsed.state.intelMode || 'open'] || '明棋';
            const cnt = Array.isArray(parsed.records) ? parsed.records.length : 0;
            duelResume = {
              title: `${vObj ? vObj.name : '炮火象棋'} · ${im}`,
              sub: `已弈 ${cnt} 手 · ${parsed.mode === 'human' ? '同屏双人' : '人机对弈'}`,
            };
          }
        }
        const rawCp = wx.getStorageSync('xiaoyu_campaign_save_v1');
        if (rawCp) {
          const parsedCp = typeof rawCp === 'string' ? JSON.parse(rawCp) : rawCp;
          if (WarChess.valid(parsedCp)) {
            const sc = WarChess.scenarios.find((s) => s.id === parsedCp.scenario);
            campaignResume = {
              title: sc ? sc.name : '孤山远征',
              sub: `${sc ? sc.subtitle : '战役进行中'} · 第 ${parsedCp.ply || 0} 手`,
            };
          }
        }
      } catch (_) {}
    }

    this.setData({ theme, duelResume, campaignResume });
  },

  onResumeDuel() {
    wx.navigateTo({ url: '/pages/xiangqi/xiangqi?resume=1' });
  },

  onPlayIntel(e) {
    const intel = (e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.intel) || 'both';
    wx.navigateTo({ url: `/pages/xiangqi/xiangqi?fresh=1&variant=barrage&intel=${intel}` });
  },

  onPlayPassAndPlay() {
    wx.navigateTo({ url: '/pages/xiangqi/xiangqi?fresh=1&variant=barrage&intel=both&mode=human' });
  },

  onPlayCampaign() {
    wx.navigateTo({ url: '/pages/campaign/campaign' });
  },

  onPlayVariant(e) {
    const v = (e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.variant) || 'barrage';
    wx.navigateTo({ url: `/pages/xiangqi/xiangqi?fresh=1&variant=${v}&intel=open` });
  },

  onPlayPillars() {
    wx.navigateTo({ url: '/pages/xiangqi/xiangqi?fresh=1&variant=barrage&map=pillars&intel=open' });
  },

  onPlayEditor() {
    wx.navigateTo({ url: '/pages/xiangqi/xiangqi?fresh=1&variant=barrage&editor=1' });
  },

  onOpenRules() {
    this.setData({ showRules: true });
  },

  onCloseRules() {
    this.setData({ showRules: false });
  },

  onNoop() {},
});
