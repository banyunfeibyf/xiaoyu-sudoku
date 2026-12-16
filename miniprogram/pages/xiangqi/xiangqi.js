const XQ = require('../../engine/xiangqiEngine');
const { getActiveAccount } = require('../../utils/store');
const { applyNavTheme, getSavedTheme, haptic } = require('../../utils/themes');

const SAVE_KEY = 'xiaoyu_xiangqi_save_v1';

const SYMBOLS = {
  red: { K: '帅', A: '仕', B: '相', N: '马', R: '车', C: '炮', P: '兵', H: '暗' },
  black: { K: '将', A: '士', B: '象', N: '马', R: '车', C: '砲', P: '卒', H: '暗' },
};

const PIECE_TYPES = ['K', 'A', 'B', 'N', 'R', 'C', 'P'];

const VARIANTS = [
  { id: 'barrage', name: '炮阵争锋', dim: '11×12', tag: '推荐', short: '两车六炮 · 争夺炮架' },
  { id: 'classic', name: '经典象棋', dim: '9×10', tag: '经典', short: '九路十行 · 传统对弈' },
  { id: 'balanced', name: '雷火演武', dim: '11×12', tag: '均衡', short: '三车四马四炮 · 稳中有攻' },
  { id: 'siege', name: '万炮攻城', dim: '13×14', tag: '重火', short: '四车八炮 · 连锁火网' },
  { id: 'cavalry', name: '游骑裂阵', dim: '13×14', tag: '机动', short: '三车八马 · 多路合围' },
];

const INTEL_OPTIONS = [
  { id: 'open', name: '明棋', short: '明棋对弈', note: '' },
  { id: 'disguise', name: '暗子', short: '暗子潜伏', note: '暗子潜伏：每方 6 子混洗伪装，吃子/非兵步/将军立即破隐现形' },
  { id: 'fog', name: '迷雾', short: '战争迷雾', note: '战争迷雾：马与过河兵看 5×5，车炮看至首个阻挡子；吃敌将即胜' },
  { id: 'both', name: '迷雾暗子', short: '迷雾暗子', note: '完整方案 C：战争迷雾 + 暗子潜伏 + 敌暗子残池推理' },
];

const MAP_OPTIONS = [
  { id: 'plain', name: '原版棋盘', desc: '无障碍' },
  { id: 'pillars', name: '双柱炮台', desc: '两石柱阻路兼充炮架' },
];

const FORMATION_OPTIONS = [
  { id: 'classic', name: '标准阵型' },
  { id: 'flanks', name: '两翼展开' },
  { id: 'random', name: '随机乱阵' },
];

const DIFFICULTIES = [
  { id: 'easy', name: '入门', timeMs: 140 },
  { id: 'normal', name: '标准', timeMs: 320 },
  { id: 'hard', name: '困难', timeMs: 650 },
];

const END_REASONS = {
  checkmate: '绝杀将死',
  stalemate: '无子可走（困毙）',
  'king-captured': '擒获敌帅',
  'invalid-position': '局面无效',
  resigned: '认输终局',
};

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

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

function setStorage(key, value) {
  if (typeof wx !== 'undefined' && typeof wx.setStorageSync === 'function') {
    try {
      wx.setStorageSync(key, value);
    } catch (_) {}
  }
}

function buildPalette(side) {
  return [
    ...PIECE_TYPES.map((t) => ({ type: t, label: SYMBOLS[side][t] })),
    { type: 'remove', label: '移除' },
  ];
}

Page({
  data: {
    theme: 'ivory',
    hapticEnabled: true,
    variants: VARIANTS,
    intelOptions: INTEL_OPTIONS,
    mapOptions: MAP_OPTIONS,
    formationOptions: FORMATION_OPTIONS,
    difficulties: DIFFICULTIES,

    variantId: 'barrage',
    variantName: '炮阵争锋',
    variantDim: '11×12',
    intelMode: 'both',
    intelLabel: '迷雾暗子',
    intelNote: INTEL_OPTIONS[3].note,
    mapId: 'plain',
    formation: 'classic',
    mode: 'ai',
    difficulty: 'normal',
    flipped: false,

    turn: 'red',
    aiBusy: false,
    awaitingHandoff: false,
    handoffText: '',
    statusText: '红方先行',
    bannerText: '',
    isOver: false,
    winnerText: '',
    moveCount: 0,
    canUndo: false,
    hintLine: '点击红方棋子查看可走落点',

    boardWidthRpx: 693,
    boardHeightRpx: 756,
    cellRpx: 63,
    pieceRpx: 54,
    fontRpx: 30,
    riverTopRpx: 378,
    cells: [],

    armyStats: [],
    showIntelSummary: false,
    intelSummary: null,
    intelPoolChips: [],
    recentMoves: [],
    toastText: '',

    editing: false,
    paletteSide: 'red',
    paletteType: 'C',
    mirrorEdit: true,
    paletteItems: buildPalette('red'),
    setupErrors: [],

    showSetup: false,
    showRules: false,
    draftVariant: 'barrage',
    draftIntel: 'both',
    draftMap: 'plain',
    draftFormation: 'classic',
    draftMode: 'ai',
    draftDifficulty: 'normal',
  },

  onLoad(options = {}) {
    this._epoch = 0;
    this._editCounter = 0;
    this._aiTimer = null;
    this._toastTimer = null;
    this._selected = null;
    this._choices = [];
    this._snapshots = [];
    this._records = [];
    this._mode = 'ai';
    this._difficulty = 'normal';
    this._flipped = false;
    this._awaitingHandoff = false;
    this._editBackup = null;

    this._syncTheme();

    const hasLaunchIntent = Boolean(
      options.fresh === '1'
      || options.editor === '1'
      || options.intel
      || options.variant
      || options.map
      || options.mode
    );

    if (hasLaunchIntent && options.resume !== '1') {
      const v = VARIANTS.some((x) => x.id === options.variant) ? options.variant : 'barrage';
      const im = XQ.normalizeIntelMode(options.intel || 'open');
      const mapId = options.map === 'pillars' ? 'pillars' : 'plain';
      this._mode = options.mode === 'human' ? 'human' : 'ai';
      this._initNewGame(v, 'classic', mapId, im, options.editor !== '1');
      if (options.editor === '1') {
        this._enterEditor();
      }
      return;
    }

    if (!this._restoreGame()) {
      this._initNewGame('barrage', 'classic', 'plain', 'both', false);
    } else {
      this._renderAll();
      if (this._mode === 'ai' && this._state.turn === 'black' && !XQ.gameStatus(this._state).over) {
        this._queueAI();
      }
    }
  },

  onShow() {
    this._syncTheme();
  },

  onHide() {
    this._cancelAI();
    if (!this.data.editing) this._saveGame();
  },

  onUnload() {
    this._cancelAI();
    if (this._toastTimer) {
      clearTimeout(this._toastTimer);
      this._toastTimer = null;
    }
    if (!this.data.editing) this._saveGame();
  },

  onShareAppMessage() {
    return {
      title: `炮火象棋 · ${this.data.variantName}（${this.data.intelLabel}）`,
      path: `/pages/xiangqi/xiangqi?fresh=1&variant=${this.data.variantId}&intel=${this.data.intelMode}&map=${this.data.mapId}`,
    };
  },

  _syncTheme() {
    const acc = getActiveAccount();
    const theme = getSavedTheme(acc);
    const hapticEnabled = acc ? acc.hapticEnabled !== false : true;
    applyNavTheme(theme);
    this.setData({ theme, hapticEnabled });
  },

  _toast(msg) {
    if (this._toastTimer) {
      clearTimeout(this._toastTimer);
      this._toastTimer = null;
    }
    this.setData({ toastText: msg || '' });
    if (msg) {
      this._toastTimer = setTimeout(() => {
        this.setData({ toastText: '' });
      }, 3200);
    }
  },

  _saveGame() {
    if (!this._state || this.data.editing) return;
    try {
      setStorage(SAVE_KEY, JSON.stringify({
        state: this._state,
        startingPosition: this._startingPosition,
        mode: this._mode,
        difficulty: this._difficulty,
        flipped: this._flipped,
        records: this._records.slice(-80),
        snapshots: this._snapshots.slice(-40),
      }));
    } catch (_) {}
  },

  _restoreGame() {
    try {
      const raw = getStorage(SAVE_KEY);
      if (!raw) return false;
      const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (!data || !data.state || !Array.isArray(data.state.board)) return false;
      const okVariant = VARIANTS.some((v) => v.id === data.state.variantId);
      if (!okVariant || !['red', 'black'].includes(data.state.turn)) return false;

      this._state = data.state;
      this._startingPosition = data.startingPosition && Array.isArray(data.startingPosition.board)
        ? data.startingPosition
        : clone(XQ.createGame(data.state.variantId, data.state.formation, data.state.mapId, data.state.intelMode));
      this._mode = data.mode === 'human' ? 'human' : 'ai';
      this._difficulty = DIFFICULTIES.some((d) => d.id === data.difficulty) ? data.difficulty : 'normal';
      this._flipped = Boolean(data.flipped);
      this._records = Array.isArray(data.records) ? data.records : [];
      this._snapshots = Array.isArray(data.snapshots) ? data.snapshots.slice(-40) : [];
      this._selected = null;
      this._choices = [];
      this._awaitingHandoff = false;
      return true;
    } catch (_) {
      return false;
    }
  },

  _initNewGame(variantId, formation, mapId, intelMode, announce = true) {
    this._cancelAI();
    this.setData({ editing: false, setupErrors: [] });
    this._editBackup = null;
    this._state = XQ.createGame(variantId, formation, mapId, intelMode);
    this._startingPosition = clone(this._state);
    this._snapshots = [];
    this._records = [];
    this._selected = null;
    this._choices = [];
    this._awaitingHandoff = false;
    this._renderAll();
    this._saveGame();
    if (announce) {
      const vObj = VARIANTS.find((v) => v.id === this._state.variantId) || VARIANTS[0];
      const iObj = INTEL_OPTIONS.find((i) => i.id === XQ.normalizeIntelMode(this._state.intelMode)) || INTEL_OPTIONS[0];
      this._toast(`${vObj.name} · ${iObj.short} 已就绪`);
    }
  },

  _cancelAI() {
    this._epoch++;
    if (this._aiTimer) {
      clearTimeout(this._aiTimer);
      this._aiTimer = null;
    }
    if (this.data.aiBusy) {
      this.setData({ aiBusy: false });
    }
  },

  _viewerSide() {
    if (this._mode === 'human') return this._state.turn;
    return 'red';
  },

  _viewState() {
    if (this.data.editing) return this._state;
    const im = XQ.normalizeIntelMode(this._state.intelMode);
    if (im === 'open') return this._state;
    return XQ.projectState(this._state, this._viewerSide());
  },

  _applyMove(pieceId, x, y) {
    const piece = this._state.board.find((p) => p.id === pieceId);
    if (!piece) return false;
    const next = XQ.applyMove(this._state, pieceId, x, y);
    if (!next) {
      this._toast('该步不合法或会导致己方被将军');
      return false;
    }
    this._snapshots.push(clone(this._state));
    if (this._snapshots.length > 40) this._snapshots.shift();
    const rec = clone(next.lastMove);
    this._state = next;
    this._records.push(rec);
    this._selected = null;
    this._choices = [];

    const im = XQ.normalizeIntelMode(this._state.intelMode);
    const st = XQ.gameStatus(this._state);
    if (this._mode === 'human' && im !== 'open' && !st.over) {
      this._awaitingHandoff = true;
    }

    haptic(rec.captured ? 'medium' : 'light', this.data.hapticEnabled);
    this._announceIntelEvent(rec);
    this._renderAll();
    this._saveGame();
    return true;
  },

  _announceIntelEvent(rec) {
    if (!rec) return;
    if (rec.captured && rec.capturedWasDisguised) {
      this._toast(`识破暗子！吃掉对方 ${SYMBOLS[rec.captured.side][rec.captured.type]}`);
    } else if (rec.revealed) {
      this._toast(`破隐现形！暗子亮明：${SYMBOLS[rec.side][rec.type]}`);
    } else if (rec.discoveredReveals && rec.discoveredReveals.length) {
      this._toast('闪击将军！潜伏暗子现形');
    }
  },

  _queueAI() {
    if (this.data.editing || this._mode !== 'ai' || this._state.turn !== 'black') return;
    if (XQ.gameStatus(this._state).over || this.data.aiBusy) return;

    const token = ++this._epoch;
    this.setData({ aiBusy: true });
    this._renderStatusBarOnly();

    const diffObj = DIFFICULTIES.find((d) => d.id === this._difficulty) || DIFFICULTIES[1];
    this._aiTimer = setTimeout(() => {
      this._aiTimer = null;
      if (token !== this._epoch || this._mode !== 'ai' || this.data.editing) return;
      try {
        const choice = XQ.chooseAIMove(this._state, {
          level: diffObj.id,
          timeMs: diffObj.timeMs,
        });
        this.setData({ aiBusy: false });
        if (choice) {
          this._applyMove(choice.pieceId, choice.x, choice.y);
        } else {
          this._renderAll();
        }
      } catch (_) {
        this.setData({ aiBusy: false });
        this._renderAll();
        this._toast('电脑落子异常，可点击重开或切换双人');
      }
    }, 120);
  },

  _renderStatusBarOnly() {
    const st = XQ.gameStatus(this._state);
    let statusText = `${this._state.turn === 'red' ? '红' : '黑'}方行棋`;
    if (this.data.editing) statusText = '自由布阵中 · 点击交叉点增删';
    else if (st.over) statusText = '本局结束';
    else if (this.data.aiBusy) statusText = '电脑推演中…';
    else if (this._mode === 'ai') statusText = this._state.turn === 'red' ? '你的回合（红）' : '电脑回合（黑）';
    else statusText = `同屏双人 · ${this._state.turn === 'red' ? '红' : '黑'}方回合`;
    this.setData({ statusText });
  },

  _renderAll() {
    const view = this._viewState();
    const viewer = this._viewerSide();
    const editing = this.data.editing;
    const status = editing ? { over: false, inCheck: false } : XQ.gameStatus(this._state);
    const im = XQ.normalizeIntelMode(this._state.intelMode);
    const vis = !editing && Array.isArray(view.visible) ? new Set(view.visible) : null;
    const legalSet = new Set(this._choices.map((m) => `${m.x},${m.y}`));
    const last = view.lastMove;

    const cellRpx = Math.floor(702 / view.w);
    const boardWidthRpx = cellRpx * view.w;
    const boardHeightRpx = cellRpx * view.h;
    const pieceRpx = Math.max(36, Math.floor(cellRpx * 0.86));
    const fontRpx = Math.max(20, Math.floor(pieceRpx * 0.56));
    const riverTopRpx = cellRpx * (view.h / 2 - 0.5);

    const mid = Math.floor(view.w / 2);
    const cells = [];
    for (let dy = 0; dy < view.h; dy++) {
      for (let dx = 0; dx < view.w; dx++) {
        const x = this._flipped ? view.w - 1 - dx : dx;
        const y = this._flipped ? view.h - 1 - dy : dy;
        const isStone = XQ.blocked(view, x, y);
        const inFog = Boolean(vis && !vis.has(`${x},${y}`));
        const piece = inFog ? null : XQ.pieceAt(view, x, y);
        const isEnemyHidden = Boolean(piece && piece.type === 'H');
        const isOwnDisguised = Boolean(piece && piece.side === viewer && piece.disguised);
        const isLegal = legalSet.has(`${x},${y}`);
        const isCapture = isLegal && Boolean(piece);
        const isLastFrom = Boolean(last && !last.fogged && last.from && last.from.x === x && last.from.y === y);
        const isLastTo = Boolean(last && !last.fogged && last.to && last.to.x === x && last.to.y === y);
        const isKingCheck = Boolean(piece && piece.type === 'K' && status.inCheck && piece.side === this._state.turn);
        const isPalace = Math.abs(x - mid) <= 1 && (y <= 2 || y >= view.h - 3);

        cells.push({
          key: `${x}-${y}`,
          x,
          y,
          isStone,
          inFog,
          pieceSide: piece ? piece.side : '',
          pieceGlyph: piece ? (isEnemyHidden ? '暗' : SYMBOLS[piece.side][piece.type]) : '',
          isEnemyHidden,
          isOwnDisguised,
          isSelected: Boolean(piece && piece.id === this._selected),
          isLegal,
          isCapture,
          isLastFrom,
          isLastTo,
          isKingCheck,
          isPalace,
          isRiverTop: dy === view.h / 2 - 1,
          isRiverBottom: dy === view.h / 2,
          isTopEdge: dy === 0,
          isBottomEdge: dy === view.h - 1,
          isLeftEdge: dx === 0,
          isRightEdge: dx === view.w - 1,
        });
      }
    }

    const vObj = VARIANTS.find((v) => v.id === this._state.variantId) || VARIANTS[0];
    const iObj = INTEL_OPTIONS.find((i) => i.id === im) || INTEL_OPTIONS[0];

    let statusText = `${this._state.turn === 'red' ? '红' : '黑'}方行棋`;
    if (editing) statusText = '自由布阵中 · 点击交叉点落子';
    else if (status.over) statusText = '本局结束';
    else if (this.data.aiBusy) statusText = '电脑推演中…';
    else if (this._mode === 'ai') statusText = this._state.turn === 'red' ? '你的回合（红）' : '电脑回合（黑）';
    else statusText = `同屏双人 · ${this._state.turn === 'red' ? '红' : '黑'}方回合`;

    let bannerText = '';
    let winnerText = '';
    if (!editing && status.over) {
      const sideTxt = status.winner ? `${status.winner === 'red' ? '红' : '黑'}方胜` : '平局';
      winnerText = `${sideTxt} · ${END_REASONS[status.reason] || '终局'}`;
      bannerText = winnerText;
    } else if (!editing && status.inCheck) {
      bannerText = `将军！${this._state.turn === 'red' ? '红' : '黑'}方须立即解将`;
    }

    const countPiece = (side, type) => view.board.filter((p) => p.side === side && p.type === type).length;
    const armyStats = [
      { type: 'R', label: '车', red: countPiece('red', 'R'), black: countPiece('black', 'R') },
      { type: 'N', label: '马', red: countPiece('red', 'N'), black: countPiece('black', 'N') },
      { type: 'C', label: '炮', red: countPiece('red', 'C'), black: countPiece('black', 'C') },
      { type: 'P', label: '兵', red: countPiece('red', 'P'), black: countPiece('black', 'P') },
    ];

    const summary = !editing ? (view.intelSummary || null) : null;
    const intelPoolChips = [];
    if (summary && !summary.over && summary.enemyDisguisedPool) {
      const p = summary.enemyDisguisedPool;
      if (p.R) intelPoolChips.push(`车×${p.R}`);
      if (p.N) intelPoolChips.push(`马×${p.N}`);
      if (p.C) intelPoolChips.push(`炮×${p.C}`);
      if (p.P) intelPoolChips.push(`兵×${p.P}`);
    }

    const histList = view.history || this._records;
    const recentMoves = histList.slice(-6).reverse().map((r, idx) => {
      const num = histList.length - idx;
      if (r.fogged) return `${num}. ${r.side === 'red' ? '红' : '黑'}方 迷雾中调兵`;
      const glyph = SYMBOLS[r.side][r.type] || '暗';
      const from = r.from ? `${r.from.x + 1},${r.from.y + 1}` : '雾';
      const to = r.to ? `${r.to.x + 1},${r.to.y + 1}` : '雾';
      const tag = r.captured
        ? `吃${r.capturedWasDisguised ? '暗' : ''}${SYMBOLS[r.captured.side][r.captured.type]}`
        : r.revealed ? '破隐' : '';
      return `${num}. ${r.side === 'red' ? '红' : '黑'} ${glyph} (${from})→(${to}) ${tag}`.trim();
    });

    const handoffText = this._awaitingHandoff
      ? `请将手机交给「${this._state.turn === 'red' ? '红方' : '黑方'}」棋手，确认后展示己方视野与暗子`
      : '';

    const hintLine = editing
      ? '选择下方兵种后点击棋盘交叉点放置；支持红黑镜像'
      : this._selected
        ? `已选棋子 · 共 ${this._choices.length} 处合法落点`
        : im !== 'open'
          ? '蓝环为己方潜伏暗子；点击棋子查看真实走法'
          : '点击己方棋子，绿点标记合法落点';

    this.setData({
      variantId: this._state.variantId,
      variantName: vObj.name,
      variantDim: `${view.w}×${view.h}`,
      intelMode: im,
      intelLabel: iObj.short,
      intelNote: iObj.note,
      mapId: this._state.mapId || 'plain',
      formation: this._state.formation || 'classic',
      mode: this._mode,
      difficulty: this._difficulty,
      flipped: this._flipped,
      turn: this._state.turn,
      awaitingHandoff: !editing && this._awaitingHandoff,
      handoffText,
      statusText,
      bannerText,
      isOver: status.over,
      winnerText,
      moveCount: this._records.length,
      canUndo: !editing && this._snapshots.length > 0 && !this.data.aiBusy,
      hintLine,
      boardWidthRpx,
      boardHeightRpx,
      cellRpx,
      pieceRpx,
      fontRpx,
      riverTopRpx,
      cells,
      armyStats,
      showIntelSummary: Boolean(summary && !summary.over),
      intelSummary: summary,
      intelPoolChips,
      recentMoves,
    });
  },

  onQuickIntel(e) {
    if (this.data.editing) {
      this._toast('请先完成或取消自由布阵');
      return;
    }
    const nextIntel = e.currentTarget.dataset.id;
    if (!nextIntel) return;
    this._initNewGame(this.data.variantId, this.data.formation, this.data.mapId, nextIntel, true);
  },

  _editorPlace(x, y) {
    if (XQ.blocked(this._state, x, y)) {
      this._toast('石柱位置不能放置棋子');
      return;
    }
    const side = this.data.paletteSide;
    const type = this.data.paletteType;
    const mirror = this.data.mirrorEdit;
    const opposite = side === 'red' ? 'black' : 'red';

    const placeOne = (px, py, pSide, pType) => {
      this._state.board = this._state.board.filter(
        (p) => !(p.x === px && p.y === py) && !(pType === 'K' && p.type === 'K' && p.side === pSide)
      );
      if (pType !== 'remove') {
        this._state.board.push({
          id: `edit-${Date.now()}-${++this._editCounter}`,
          type: pType,
          side: pSide,
          x: px,
          y: py,
        });
      }
    };

    placeOne(x, y, side, type);
    if (mirror) {
      const mx = this._state.w - 1 - x;
      const my = this._state.h - 1 - y;
      if (!XQ.blocked(this._state, mx, my)) {
        placeOne(mx, my, opposite, type);
      }
    }
    this._state.lastMove = null;
    this.setData({ setupErrors: [] });
    haptic('light', this.data.hapticEnabled);
    this._renderAll();
  },

  _enterEditor() {
    this._cancelAI();
    this._editBackup = {
      state: clone(this._state),
      snapshots: clone(this._snapshots),
      records: clone(this._records),
    };
    this._state = clone(this._state);
    this._state.turn = 'red';
    this._state.lastMove = null;
    this._selected = null;
    this._choices = [];
    this._awaitingHandoff = false;
    this.setData({
      editing: true,
      setupErrors: [],
      paletteSide: 'red',
      paletteType: 'C',
      paletteItems: buildPalette('red'),
    });
    this._renderAll();
    this._toast('进入自由布阵 · 点棋盘增减棋子');
  },

  onToggleEditor() {
    if (this.data.editing) {
      this.onEditorCancel();
    } else {
      this._enterEditor();
    }
  },

  onEditorSide(e) {
    const side = e.currentTarget.dataset.side === 'black' ? 'black' : 'red';
    this.setData({
      paletteSide: side,
      paletteItems: buildPalette(side),
    });
  },

  onEditorPiece(e) {
    this.setData({ paletteType: e.currentTarget.dataset.type });
  },

  onToggleMirror(e) {
    this.setData({ mirrorEdit: Boolean(e.detail.value) });
  },

  onEditorCancel() {
    if (this._editBackup) {
      this._state = this._editBackup.state;
      this._snapshots = this._editBackup.snapshots;
      this._records = this._editBackup.records;
    }
    this._editBackup = null;
    this.setData({ editing: false, setupErrors: [] });
    this._renderAll();
    if (this._mode === 'ai' && this._state.turn === 'black' && !XQ.gameStatus(this._state).over) {
      this._queueAI();
    }
  },

  onEditorConfirm() {
    this._state.turn = 'red';
    const errors = XQ.validateSetup(this._state);
    if (errors.length) {
      this.setData({ setupErrors: errors });
      this._toast('布阵尚未通过校验，请查看下方提示');
      return;
    }
    this._editBackup = null;
    this._snapshots = [];
    this._records = [];
    this._state.history = [];
    this._state.lastMove = null;
    this._startingPosition = clone(this._state);
    this.setData({ editing: false, setupErrors: [] });
    this._renderAll();
    this._saveGame();
    this._toast('自定义阵型已就绪 · 红方先行');
  },

  onTapCell(e) {
    const x = Number(e.currentTarget.dataset.x);
    const y = Number(e.currentTarget.dataset.y);

    if (this.data.editing) {
      this._editorPlace(x, y);
      return;
    }

    if (this._awaitingHandoff || this.data.aiBusy) return;
    if (this._mode === 'ai' && this._state.turn === 'black') return;
    if (XQ.gameStatus(this._state).over) return;

    if (this._selected && this._choices.some((m) => m.x === x && m.y === y)) {
      if (this._applyMove(this._selected, x, y)) {
        this._queueAI();
      }
      return;
    }

    const view = this._viewState();
    const piece = XQ.pieceAt(view, x, y);
    if (piece && piece.side === view.turn) {
      if (this._selected === piece.id) {
        this._selected = null;
        this._choices = [];
      } else {
        this._selected = piece.id;
        this._choices = XQ.legalMoves(view, piece);
        if (!this._choices.length) {
          this._toast('该棋子当前无合法着法');
        }
        haptic('light', this.data.hapticEnabled);
      }
    } else {
      this._selected = null;
      this._choices = [];
    }
    this._renderAll();
  },

  onRevealHandoff() {
    this._awaitingHandoff = false;
    this._renderAll();
  },

  onUndo() {
    if (this.data.editing || !this._snapshots.length || this.data.aiBusy) return;
    this._cancelAI();
    let steps = this._mode === 'ai' && this._records.length && this._records[this._records.length - 1].side === 'black' ? 2 : 1;
    while (steps-- > 0 && this._snapshots.length) {
      this._state = this._snapshots.pop();
      this._records.pop();
    }
    this._selected = null;
    this._choices = [];
    this._awaitingHandoff = false;
    this._renderAll();
    this._saveGame();
    this._toast('已悔棋撤回上一步');
    if (this._mode === 'ai' && this._state.turn === 'black' && !XQ.gameStatus(this._state).over) {
      this._queueAI();
    }
  },

  onFlip() {
    this._flipped = !this._flipped;
    this._renderAll();
    if (!this.data.editing) this._saveGame();
  },

  onRestart() {
    this._cancelAI();
    this.setData({ editing: false, setupErrors: [] });
    this._editBackup = null;
    if (this._startingPosition && Array.isArray(this._startingPosition.board)) {
      this._state = clone(this._startingPosition);
      this._state.turn = 'red';
      this._state.history = [];
      this._state.lastMove = null;
    } else {
      this._state = XQ.createGame(this.data.variantId, this.data.formation, this.data.mapId, this.data.intelMode);
      this._startingPosition = clone(this._state);
    }
    this._snapshots = [];
    this._records = [];
    this._selected = null;
    this._choices = [];
    this._awaitingHandoff = false;
    this._renderAll();
    this._saveGame();
    this._toast('已重置开局 · 红方先行');
  },

  onOpenSetup() {
    this.setData({
      showSetup: true,
      draftVariant: this.data.variantId,
      draftIntel: this.data.intelMode,
      draftMap: this.data.mapId,
      draftFormation: this.data.formation,
      draftMode: this._mode,
      draftDifficulty: this._difficulty,
    });
  },

  onCloseSetup() {
    this.setData({ showSetup: false });
  },

  onOpenRules() {
    this.setData({ showRules: true });
  },

  onCloseRules() {
    this.setData({ showRules: false });
  },

  onDraftVariant(e) {
    this.setData({ draftVariant: e.currentTarget.dataset.id });
  },

  onDraftIntel(e) {
    this.setData({ draftIntel: e.currentTarget.dataset.id });
  },

  onDraftMap(e) {
    this.setData({ draftMap: e.currentTarget.dataset.id });
  },

  onDraftFormation(e) {
    this.setData({ draftFormation: e.currentTarget.dataset.id });
  },

  onDraftMode(e) {
    this.setData({ draftMode: e.currentTarget.dataset.id });
  },

  onDraftDifficulty(e) {
    this.setData({ draftDifficulty: e.currentTarget.dataset.id });
  },

  onApplySetup() {
    const {
      draftVariant,
      draftIntel,
      draftMap,
      draftFormation,
      draftMode,
      draftDifficulty,
    } = this.data;

    this._mode = draftMode === 'human' ? 'human' : 'ai';
    this._difficulty = DIFFICULTIES.some((d) => d.id === draftDifficulty) ? draftDifficulty : 'normal';
    this.setData({ showSetup: false });
    this._initNewGame(draftVariant, draftFormation, draftMap, draftIntel, true);
  },

  onGoCampaign() {
    wx.navigateTo({ url: '/pages/campaign/campaign' });
  },

  onNoop() {},
});
