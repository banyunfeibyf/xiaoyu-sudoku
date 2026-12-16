const WarChess = require('../../engine/campaignEngine');
const { getActiveAccount } = require('../../utils/store');
const { applyNavTheme, getSavedTheme, haptic } = require('../../utils/themes');

const SAVE_KEY = 'xiaoyu_campaign_save_v1';

const SYMBOLS = { K: '将', A: '士', B: '象', R: '车', N: '马', C: '炮', P: '兵' };

const FORMATION_OPTIONS = [
  { id: 'default', name: '关卡原阵', hint: '按本关推荐初始配置出战' },
  ...WarChess.formations,
];

const ALLY_OPTIONS = [
  { id: 'guard', name: '炮阵协同' },
  { id: 'riders', name: '游骑侧应' },
  ...WarChess.formations.map((f) => ({ id: f.id, name: f.name })),
];

const DIFFICULTIES = [
  { id: 'easy', name: '入门', maxMs: 90 },
  { id: 'normal', name: '战术', maxMs: 220 },
  { id: 'hard', name: '疯狂', maxMs: 420 },
  { id: 'expert', name: '统帅', maxMs: 700 },
  { id: 'master', name: '传奇', maxMs: 950 },
];

const ROCK_GLYPHS = {
  mountain: '▲',
  river: '≈',
  forest: '♠',
};

function getStorage(key) {
  if (typeof wx !== 'undefined' && typeof wx.getStorageSync === 'function') {
    try {
      const raw = wx.getStorageSync(key);
      return raw || null;
    } catch (_) {
      return null;
    }
  }
  return null;
}

function setStorage(key, val) {
  if (typeof wx !== 'undefined' && typeof wx.setStorageSync === 'function') {
    try {
      wx.setStorageSync(key, val);
    } catch (_) {}
  }
}

Page({
  data: {
    theme: 'ivory',
    hapticEnabled: true,

    coreScenarios: WarChess.scenarios.filter((s) => !s.campaign),
    campaignScenarios: WarChess.scenarios.filter((s) => s.campaign),
    formations: FORMATION_OPTIONS,
    allyOptions: ALLY_OPTIONS,
    difficulties: DIFFICULTIES,

    scenarioId: 'pass',
    scenarioName: '双隘会师',
    scenarioSubtitle: '第一章 · 三车夺隘',
    scenarioStory: '',
    tacticalHint: '',

    turn: 0,
    ply: 0,
    paused: false,
    aiThinking: false,
    statusText: '轮到你指挥 · 远征铁卫',
    result: null,
    resultText: '',
    hintLine: '琥珀色为你的部队，绿色圆点为合法落点',

    cellRpx: 46,
    boardWidthRpx: 690,
    boardHeightRpx: 736,
    pieceRpx: 40,
    fontRpx: 23,
    cells: [],
    armiesView: [],
    logs: [],

    showSetup: false,
    draftScenario: 'pass',
    draftFormation: 'default',
    draftAlly: 'guard',
    draftDifficulty: 'normal',
    draftPreviewDesc: '',
  },

  onLoad() {
    this._gen = 0;
    this._timer = null;
    this._selected = null;
    this._choices = [];
    this._state = null;

    this._syncTheme();
    if (!this._restoreGame()) {
      this._startFresh('pass', 'default', 'guard', 'normal');
    } else {
      this._renderAll();
      this._scheduleNextTurn();
    }
  },

  onShow() {
    this._syncTheme();
  },

  onHide() {
    this._stopAI();
    this._saveGame();
  },

  onUnload() {
    this._stopAI();
    this._saveGame();
  },

  onShareAppMessage() {
    return {
      title: `孤山远征 · ${this.data.scenarioName}（${this.data.scenarioSubtitle}）`,
      path: '/pages/campaign/campaign',
    };
  },

  _syncTheme() {
    const acc = getActiveAccount();
    const theme = getSavedTheme(acc);
    const hapticEnabled = acc ? acc.hapticEnabled !== false : true;
    applyNavTheme(theme);
    this.setData({ theme, hapticEnabled });
  },

  _stopAI() {
    this._gen++;
    if (this._timer) {
      clearTimeout(this._timer);
      this._timer = null;
    }
    if (this.data.aiThinking) {
      this.setData({ aiThinking: false });
    }
  },

  _saveGame() {
    if (!this._state) return;
    try {
      setStorage(SAVE_KEY, JSON.stringify(this._state));
    } catch (_) {}
  },

  _restoreGame() {
    try {
      const raw = getStorage(SAVE_KEY);
      if (!raw) return false;
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (!WarChess.valid(parsed)) return false;
      this._state = parsed;
      this._selected = null;
      this._choices = [];
      return true;
    } catch (_) {
      return false;
    }
  },

  _buildCreateOptions(formation, ally, difficulty) {
    const lvl = DIFFICULTIES.some((d) => d.id === difficulty) ? difficulty : 'normal';
    return {
      formation: formation && formation !== 'default' ? formation : undefined,
      ally: ally || 'guard',
      levels: ['normal', lvl, lvl, lvl],
    };
  },

  _startFresh(scenarioId, formation, ally, difficulty) {
    this._stopAI();
    const opts = this._buildCreateOptions(formation, ally, difficulty);
    this._state = WarChess.create(scenarioId, opts);
    this._selected = null;
    this._choices = [];
    this.setData({ paused: false });
    this._saveGame();
    this._renderAll();
    this._scheduleNextTurn();
  },

  _scheduleNextTurn() {
    const s = this._state;
    if (!s || s.result || this.data.paused || s.turn === 0) return;

    const token = ++this._gen;
    this.setData({ aiThinking: true });
    this._timer = setTimeout(() => {
      this._timer = null;
      if (token !== this._gen || this.data.paused || !this._state || this._state.result) return;

      const cur = this._state;
      const armyObj = cur.armies[cur.turn] || {};
      const diffObj = DIFFICULTIES.find((d) => d.id === armyObj.level) || DIFFICULTIES[1];
      let chosen = null;

      try {
        const res = WarChess.chooseDetailed(cur, diffObj.id, { maxMs: diffObj.maxMs });
        chosen = res && res.move ? res.move : null;
      } catch (_) {
        chosen = null;
      }

      if (!chosen) {
        if (cur.turn === 4) {
          const nc = WarChess.neutralChoices(cur);
          chosen = nc.length ? nc[0] : { pass: true };
        } else {
          const all = WarChess.legal(cur);
          chosen = all.length ? all[0] : null;
        }
      }

      const nextState = chosen ? WarChess.move(cur, chosen) : null;
      if (!nextState) {
        this.setData({ paused: true, aiThinking: false });
        this._renderAll();
        return;
      }

      this._state = nextState;
      this.setData({ aiThinking: false });
      this._saveGame();
      this._renderAll();
      this._scheduleNextTurn();
    }, 180);
  },

  _composition(s, armyIdx) {
    return ['R', 'N', 'C', 'P']
      .map((t) => `${SYMBOLS[t]}${s.board.filter((p) => p.army === armyIdx && p.type === t).length}`)
      .join(' ');
  },

  _renderAll() {
    const s = this._state;
    if (!s) return;

    const meta = WarChess.scenarios.find((d) => d.id === s.scenario) || WarChess.scenarios[0];
    const legalSet = new Set(this._choices.map((m) => `${m.x},${m.y}`));
    const rockMap = new Map();
    for (const r of s.rocks) {
      rockMap.set(`${r.x},${r.y}`, r.kind);
    }

    const pieceMap = new Map();
    for (const p of s.board) {
      pieceMap.set(`${p.x},${p.y}`, p);
    }

    const checkFlags = s.armies.map((_, idx) => s.board.some((p) => p.army === idx) && WarChess.check(s, idx));
    const isNeutralMap = s.armies.length === 5;
    const cells = [];

    for (let y = 0; y < s.h; y++) {
      for (let x = 0; x < s.w; x++) {
        const key = `${x},${y}`;
        const p = pieceMap.get(key) || null;
        const rockKind = rockMap.get(key) || '';
        const isLegal = legalSet.has(key);
        const isCapture = isLegal && Boolean(p);
        const isLast = Boolean(
          s.last && ((s.last.to && s.last.to.x === x && s.last.to.y === y) || (s.last.from && s.last.from.x === x && s.last.from.y === y))
        );
        const isNeutralZone = isNeutralMap && x >= 5 && x <= 9 && y >= 6 && y <= 10;

        cells.push({
          key,
          x,
          y,
          rockKind,
          rockGlyph: rockKind ? (ROCK_GLYPHS[rockKind] || '▲') : '',
          army: p ? p.army : -1,
          pieceGlyph: p ? SYMBOLS[p.type] : '',
          isSelected: Boolean(p && p.id === this._selected),
          isLegal,
          isCapture,
          isLast,
          isKingCheck: Boolean(p && p.type === 'K' && checkFlags[p.army]),
          isRiverBand: y === s.h / 2 - 1,
          isNeutralZone,
        });
      }
    }

    const armiesView = s.armies.map((a, idx) => {
      const alive = s.board.filter((p) => p.army === idx).length;
      return {
        idx,
        name: idx === 0 ? '你 · 远征铁卫' : WarChess.names[idx],
        alive,
        comp: this._composition(s, idx),
        inCheck: checkFlags[idx] && alive > 0,
        active: s.turn === idx && !s.result,
      };
    });

    let statusText = '';
    let resultText = '';
    if (s.result) {
      resultText = s.result === 'victory'
        ? '战役大捷！敌方主将已被擒灭'
        : s.result === 'defeat'
          ? '协同失利 · 我方或盟军主将失守'
          : '战役和局（达到 300 手上限）';
      statusText = resultText;
    } else if (this.data.paused) {
      statusText = '已暂停推演 · 点击继续恢复电脑走子';
    } else if (s.turn === 0) {
      statusText = checkFlags[0] ? '警告：你的主将正在被将军！' : '轮到你指挥 · 请落子';
    } else if (s.turn === 4) {
      statusText = '遗迹守军行动中（警戒区）…';
    } else {
      statusText = `${WarChess.names[s.turn]} 推演中…`;
    }

    const logs = (s.log || []).slice(-6).reverse().map((line) =>
      line.replace(/ · ([KABRNCP]) /g, (_, ch) => ` · ${SYMBOLS[ch]} `)
    );

    const hintLine = this._selected
      ? `已选子 · 共 ${this._choices.length} 个合法战术位置`
      : s.armies.length === 5
        ? '中路虚线为中立守军警戒区，逼入敌军可借刀反击'
        : '琥珀色为你的部队 · 协同盟军夹击敌方主将';

    this.setData({
      scenarioId: s.scenario,
      scenarioName: meta.name,
      scenarioSubtitle: meta.subtitle,
      scenarioStory: meta.story,
      tacticalHint: meta.hint,
      turn: s.turn,
      ply: s.ply,
      statusText,
      result: s.result,
      resultText,
      hintLine,
      cells,
      armiesView,
      logs,
    });
  },

  onTapCell(e) {
    const s = this._state;
    if (!s || s.result || s.turn !== 0 || this.data.paused) return;

    const x = Number(e.currentTarget.dataset.x);
    const y = Number(e.currentTarget.dataset.y);

    const chosenMove = this._choices.find((m) => m.x === x && m.y === y);
    if (chosenMove) {
      const next = WarChess.move(s, chosenMove);
      if (next) {
        this._state = next;
        this._selected = null;
        this._choices = [];
        haptic('light', this.data.hapticEnabled);
        this._saveGame();
        this._renderAll();
        this._scheduleNextTurn();
      }
      return;
    }

    const piece = WarChess.at(s, x, y);
    if (piece && piece.army === 0) {
      if (this._selected === piece.id) {
        this._selected = null;
        this._choices = [];
      } else {
        this._selected = piece.id;
        this._choices = WarChess.legal(s).filter((m) => m.pieceId === piece.id);
        haptic('light', this.data.hapticEnabled);
      }
    } else {
      this._selected = null;
      this._choices = [];
    }
    this._renderAll();
  },

  onTogglePause() {
    if (!this._state || this._state.result) return;
    const nextPaused = !this.data.paused;
    this._stopAI();
    this.setData({ paused: nextPaused });
    this._renderAll();
    if (!nextPaused) {
      this._scheduleNextTurn();
    }
  },

  onRetry() {
    if (!this._state) return;
    const s = this._state;
    const lvl = (s.armies[1] && s.armies[1].level) || 'normal';
    this._startFresh(s.scenario, s.formation || 'default', s.ally || 'guard', lvl);
  },

  onGoXiangqi() {
    wx.navigateTo({ url: '/pages/xiangqi/xiangqi' });
  },

  onOpenSetup() {
    const s = this._state;
    const scId = (s && s.scenario) || 'pass';
    const meta = WarChess.scenarios.find((d) => d.id === scId) || WarChess.scenarios[0];
    const lvl = (s && s.armies[1] && s.armies[1].level) || 'normal';
    this.setData({
      showSetup: true,
      draftScenario: scId,
      draftFormation: (s && s.formation) || 'default',
      draftAlly: (s && s.ally) || 'guard',
      draftDifficulty: lvl,
      draftPreviewDesc: `${meta.subtitle}：${meta.story}`,
    });
  },

  onCloseSetup() {
    this.setData({ showSetup: false });
  },

  onDraftScenario(e) {
    const id = e.currentTarget.dataset.id;
    const meta = WarChess.scenarios.find((d) => d.id === id) || WarChess.scenarios[0];
    this.setData({
      draftScenario: id,
      draftPreviewDesc: `${meta.subtitle}：${meta.story}`,
    });
  },

  onDraftFormation(e) {
    this.setData({ draftFormation: e.currentTarget.dataset.id });
  },

  onDraftAlly(e) {
    this.setData({ draftAlly: e.currentTarget.dataset.id });
  },

  onDraftDifficulty(e) {
    this.setData({ draftDifficulty: e.currentTarget.dataset.id });
  },

  onStartCampaign() {
    const {
      draftScenario,
      draftFormation,
      draftAlly,
      draftDifficulty,
    } = this.data;
    this.setData({ showSetup: false });
    this._startFresh(draftScenario, draftFormation, draftAlly, draftDifficulty);
  },

  onNoop() {},
});
