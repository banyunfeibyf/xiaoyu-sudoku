const {
  createOrLoginAccount,
  getActiveAccount,
  importAccountFromSyncCode,
  listAccounts,
  loginExistingById,
  updateAccount,
} = require('../../utils/store');
const { THEMES, applyNavTheme, getSavedTheme, saveUiTheme } = require('../../utils/themes');

Page({
  data: {
    theme: 'ivory',
    themes: THEMES,
    accounts: [],
    name: '小于',
    pin: '',
    honorStart3000: true,
    loginError: '',
    pendingChallenge: null,
    showImportModal: false,
    importCode: '',
    importPin: '',
    importNeedPin: false,
    importError: '',
  },

  onLoad(options) {
    const app = typeof getApp === 'function' ? getApp() : null;
    const pendingChallenge = app?.globalData?.pendingChallenge || null;
    const existingActive = getActiveAccount();

    if (existingActive && (!options || options.switch !== '1')) {
      applyNavTheme(existingActive.theme);
      wx.redirectTo({ url: '/pages/home/home' });
      return;
    }

    const accounts = listAccounts();
    const initialTheme = getSavedTheme(existingActive);
    applyNavTheme(initialTheme);
    this.setData({
      theme: initialTheme,
      accounts,
      name: accounts.length === 0 ? '小于' : '',
      pendingChallenge,
    });
  },

  onShow() {
    applyNavTheme(this.data.theme);
  },

  onSelectTheme(e) {
    const theme = e.currentTarget.dataset.theme;
    saveUiTheme(theme);
    applyNavTheme(theme);
    this.setData({ theme });
  },

  onInputName(e) {
    this.setData({ name: e.detail.value, loginError: '' });
  },

  onInputPin(e) {
    this.setData({ pin: e.detail.value, loginError: '' });
  },

  onToggleHonor(e) {
    this.setData({ honorStart3000: Boolean(e.detail.value) });
  },

  onQuickLogin(e) {
    const id = e.currentTarget.dataset.id;
    try {
      const acc = loginExistingById(id, this.data.pin);
      this._afterLogin(acc);
    } catch (err) {
      this.setData({ loginError: err.message || '登录失败' });
    }
  },

  onSubmitLogin() {
    try {
      let acc = createOrLoginAccount({
        name: this.data.name,
        pin: this.data.pin,
        honorStart3000: this.data.honorStart3000,
      });
      if (this.data.theme && acc.theme !== this.data.theme) {
        acc = updateAccount(acc.id, { theme: this.data.theme }) || acc;
      }
      this._afterLogin(acc);
    } catch (err) {
      this.setData({ loginError: err.message || '登录失败' });
    }
  },

  onOpenImport() {
    this.setData({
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

  onNoop() {},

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
      this._afterLogin(acc);
    } catch (err) {
      this.setData({
        importError: err.message || '同步码导入失败',
        importNeedPin: err.code === 'PIN_REQUIRED' || this.data.importNeedPin,
      });
    }
  },

  _afterLogin(acc) {
    applyNavTheme(acc.theme);
    const app = typeof getApp === 'function' ? getApp() : null;
    if (app?.globalData?.pendingChallenge) {
      wx.redirectTo({ url: '/pages/game/game?challenge=1' });
      return;
    }
    wx.redirectTo({ url: '/pages/home/home' });
  },
});
