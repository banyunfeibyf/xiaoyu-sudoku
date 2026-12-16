const { DIFFICULTIES, VARIANT_INFO } = require('../../engine/generator');
const { todayDateKey } = require('../../engine/prng');
const {
  exportAccountSyncCode,
  getActiveAccount,
  getAggregatedStats,
  getDisplayLevel,
  importAccountFromSyncCode,
  logoutAccount,
  updateAccount,
} = require('../../utils/store');
const { THEMES, applyNavTheme, formatTime } = require('../../utils/themes');

const VARIANT_DESCS = {
  classic: '纯逻辑唯一解，涵盖区块排除、数对、X-Wing 与摩天楼等高阶技巧。',
  killer: '虚线笼子内数字不重复且和等于标值，心算与 45 法则的巅峰体验。',
  diagonal: '在经典规则基础上，两条主对角线同样要求 1–9 不重复。',
};

Page({
  data: {
    theme: 'ivory',
    themes: THEMES,
    account: null,
    selectedVariant: 'classic',
    selectedDifficulty: 'hard',
    availableDiffs: DIFFICULTIES,
    variantDesc: VARIANT_DESCS.classic,
    displayLevel: 3001,
    clearedCount: 0,
    activeDiffLabel: '困难',
    variantTabs: [
      { id: 'classic', label: '经典数独' },
      { id: 'killer', label: '杀手数独' },
      { id: 'diagonal', label: '对角线数独' },
    ],
    variantLabel: '经典数独',
    statsView: { totalWins: 0, bestStreak: 0, zeroMistakeWins: 0, bestTimeText: '--:--' },
    todayKey: '',
    todayMonth: 1,
    todayDay: 1,
    todayDoneText: '',
    todayDone: false,
    resumeInfo: null,
    hasXiangqiSave: false,
    hasCampaignSave: false,
    showCalendar: false,
    calendarYear: 2026,
    calendarMonth: 12,
    calendarBlanks: [],
    calendarDays: [],
    showSettings: false,
    syncCode: '',
    showImportModal: false,
    importCode: '',
    importPin: '',
    importNeedPin: false,
    importError: '',
  },

  onLoad(options) {
    if (options && options.openCalendar === '1') {
      this._openCalendarOnShow = true;
    }
    this._refreshFromStore();
  },

  onShow() {
    this._refreshFromStore();
    if (this._openCalendarOnShow) {
      this._openCalendarOnShow = false;
      this.onOpenCalendar();
    }
  },

  _refreshFromStore() {
    const account = getActiveAccount();
    if (!account) {
      wx.redirectTo({ url: '/pages/login/login' });
      return;
    }
    applyNavTheme(account.theme);

    const v = this.data.selectedVariant;
    let d = this.data.selectedDifficulty;
    if (v !== 'classic' && d === 'master') d = 'expert';

    const availableDiffs = v === 'classic' ? DIFFICULTIES : DIFFICULTIES.filter((x) => x.id !== 'master');
    const activeDiffObj = availableDiffs.find((x) => x.id === d) || availableDiffs[1];
    const displayLevel = getDisplayLevel(account, v);
    const rawLevel = (account.levels && account.levels[v]) || 1;
    const clearedCount = Math.max(0, rawLevel - 1);

    const agg = getAggregatedStats(account);
    const now = new Date();
    const todayKey = todayDateKey(now);
    const done = account.dailyCompleted && account.dailyCompleted[todayKey];

    let resumeInfo = null;
    if (account.activeGame && Array.isArray(account.activeGame.board)) {
      const ag = account.activeGame;
      resumeInfo = {
        variantLabel: VARIANT_INFO[ag.variant]?.label || '经典数独',
        sub: ag.dailyDate
          ? `每日挑战 ${ag.dailyDate}`
          : `第 ${ag.displayLevel || ag.levelNum || 1} 关`,
        timeText: formatTime(ag.elapsedSec || 0),
      };
    }

    let hasXiangqiSave = false;
    let hasCampaignSave = false;
    if (typeof wx !== 'undefined' && typeof wx.getStorageSync === 'function') {
      try {
        hasXiangqiSave = Boolean(wx.getStorageSync('xiaoyu_xiangqi_save_v1'));
        hasCampaignSave = Boolean(wx.getStorageSync('xiaoyu_campaign_save_v1'));
      } catch (_) {}
    }

    this.setData({
      theme: account.theme,
      account,
      hasXiangqiSave,
      hasCampaignSave,
      selectedDifficulty: activeDiffObj.id,
      availableDiffs,
      variantDesc: VARIANT_DESCS[v],
      variantLabel: VARIANT_INFO[v]?.label || '经典数独',
      displayLevel,
      clearedCount,
      activeDiffLabel: activeDiffObj.label,
      statsView: {
        totalWins: agg.totalWins,
        bestStreak: agg.bestStreak,
        zeroMistakeWins: agg.zeroMistakeWins,
        bestTimeText: agg.bestTimeSec !== null ? formatTime(agg.bestTimeSec) : '--:--',
      },
      todayKey,
      todayMonth: now.getMonth() + 1,
      todayDay: now.getDate(),
      todayDone: Boolean(done),
      todayDoneText: done
        ? `最佳成绩 ${formatTime(done.timeSec)} · ${done.mistakes} 次失误`
        : '同一逻辑种子 · 每天一局保持手感',
      resumeInfo,
    });
  },

  onSelectTheme(e) {
    const theme = e.currentTarget.dataset.theme;
    const acc = this.data.account;
    if (!acc) return;
    applyNavTheme(theme);
    const next = updateAccount(acc.id, { theme });
    this.setData({
      theme,
      account: next,
      syncCode: this.data.showSettings ? exportAccountSyncCode(next) : this.data.syncCode,
    });
  },

  onSelectVariant(e) {
    const v = e.currentTarget.dataset.variant;
    let d = this.data.selectedDifficulty;
    if (v !== 'classic' && d === 'master') d = 'expert';
    this.setData({ selectedVariant: v, selectedDifficulty: d });
    this._refreshFromStore();
  },

  onSelectDiff(e) {
    const d = e.currentTarget.dataset.diff;
    this.setData({ selectedDifficulty: d });
    this._refreshFromStore();
  },

  onStartLevel() {
    const v = this.data.selectedVariant;
    const d = this.data.selectedDifficulty;
    wx.navigateTo({
      url: `/pages/game/game?mode=${v}&diff=${d}&progression=1`,
    });
  },

  onResumeGame() {
    wx.navigateTo({ url: '/pages/game/game?resume=1' });
  },

  onOpenXiangqi() {
    wx.navigateTo({ url: '/pages/xiangqi/xiangqi' });
  },

  onOpenCampaign() {
    wx.navigateTo({ url: '/pages/campaign/campaign' });
  },

  onStartDaily(e) {
    const dateKey = e.currentTarget.dataset.date || this.data.todayKey;
    this.setData({ showCalendar: false });
    wx.navigateTo({ url: `/pages/game/game?daily=${dateKey}` });
  },

  onOpenCalendar() {
    const acc = this.data.account;
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();
    const firstDow = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const todayDay = now.getDate();

    const calendarBlanks = Array.from({ length: firstDow }, (_, idx) => idx);
    const calendarDays = [];
    for (let d = 1; d <= daysInMonth; d++) {
      const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      calendarDays.push({
        day: d,
        key,
        done: Boolean(acc?.dailyCompleted && acc.dailyCompleted[key]),
        isToday: d === todayDay,
        isFuture: d > todayDay,
      });
    }
    this.setData({
      showCalendar: true,
      calendarYear: year,
      calendarMonth: month + 1,
      calendarBlanks,
      calendarDays,
    });
  },

  onCloseCalendar() {
    this.setData({ showCalendar: false });
  },

  onOpenSettings() {
    const acc = this.data.account;
    if (!acc) return;
    this.setData({
      showSettings: true,
      syncCode: exportAccountSyncCode(acc),
    });
  },

  onCloseSettings() {
    this.setData({ showSettings: false });
  },

  onToggleSetting(e) {
    const key = e.currentTarget.dataset.key;
    const val = Boolean(e.detail.value);
    const acc = this.data.account;
    if (!acc || !key) return;
    const next = updateAccount(acc.id, { [key]: val });
    this.setData({
      account: next,
      syncCode: exportAccountSyncCode(next),
    });
  },

  onCopySyncCode() {
    const code = this.data.syncCode;
    if (!code) return;
    wx.setClipboardData({
      data: code,
      success: () => wx.showToast({ title: '已复制同步码', icon: 'success' }),
    });
  },

  onOpenImport() {
    this.setData({
      showSettings: false,
      showImportModal: true,
      importCode: '',
      importPin: '',
      importNeedPin: false,
      importError: '',
    });
  },

  onCloseImport() {
    this.setData({ showImportModal: false });
  },

  onInputImportCode(e) {
    this.setData({ importCode: e.detail.value, importError: '' });
  },

  onInputImportPin(e) {
    this.setData({ importPin: e.detail.value, importError: '' });
  },

  onConfirmImport() {
    try {
      const acc = importAccountFromSyncCode(this.data.importCode, {
        verifyPin: this.data.importPin,
      });
      this.setData({ showImportModal: false });
      wx.showToast({ title: `已恢复「${acc.name}」`, icon: 'success' });
      this._refreshFromStore();
    } catch (err) {
      this.setData({
        importError: err.message || '同步码导入失败',
        importNeedPin: err.code === 'PIN_REQUIRED' || this.data.importNeedPin,
      });
    }
  },

  onSwitchAccount() {
    this.setData({ showSettings: false });
    logoutAccount();
    wx.redirectTo({ url: '/pages/login/login?switch=1' });
  },

  onNoop() {},
});
