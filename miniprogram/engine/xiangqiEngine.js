(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.XQ = api;
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const variants = [
    { id: 'classic', name: '经典象棋', w: 9, h: 10, counts: { K: 1, A: 2, B: 2, R: 2, N: 2, C: 2, P: 5 }, tag: '经典', desc: '标准九路十行、每方十六子。', tradeoff: '传统象棋规则。' },
    { id: 'balanced', name: '雷火演武', w: 11, h: 12, counts: { K: 1, A: 2, B: 2, R: 3, N: 4, C: 4, P: 7 }, tag: '均衡战场', desc: '车马炮协同，宽阔战场保留熟悉的攻防节奏。', tradeoff: '各兵种较均衡，仍需照顾较长的防线。' },
    { id: 'siege', name: '万炮攻城', w: 13, h: 14, counts: { K: 1, A: 2, B: 2, R: 4, N: 4, C: 8, P: 9 }, tag: '炮火密集', desc: '八炮列阵，以屏风和交叉火力争夺大棋盘。', tradeoff: '炮架机会多，走子前更需检查隔子攻击。' },
    { id: 'cavalry', name: '游骑裂阵', w: 13, h: 14, counts: { K: 1, A: 2, B: 2, R: 3, N: 8, C: 4, P: 9 }, tag: '八马奔袭', desc: '八匹战马穿插两翼，用连环跳跃撕开防线。', tradeoff: '机动路线丰富，拥挤阵形也更容易蹩马腿。' },
    { id: 'barrage', name: '炮阵争锋', w: 11, h: 12, counts: { K: 1, A: 2, B: 2, R: 2, N: 4, C: 6, P: 7 }, tag: '推荐', desc: '六炮、四马、七兵，适合体验扩展象棋的炮阵对抗。', tradeoff: '炮多车少，建立炮架比抢占直线更关键。' }
  ];
  const TYPES = ['K', 'A', 'B', 'R', 'N', 'C', 'P'];
  const INTEL_MODES = Object.freeze(['open', 'disguise', 'fog', 'both']);
  const normalizeIntelMode = mode => INTEL_MODES.includes(mode) ? mode : 'open';
  const VALUE = { K: 20000, A: 125, B: 125, R: 650, N: 340, C: 370, P: 95, H: 260 };
  const other = side => side === 'red' ? 'black' : 'red';
  const inside = (s, x, y) => Number.isInteger(x) && Number.isInteger(y) && x >= 0 && x < s.w && y >= 0 && y < s.h;
  const ownHalf = (s, side, y) => side === 'red' ? y >= s.h / 2 : y < s.h / 2;
  const forward = side => side === 'red' ? -1 : 1;
  const crossed = (s, p) => !ownHalf(s, p.side, p.y);
  const palace = (s, side, x, y) => Math.abs(x - Math.floor(s.w / 2)) <= 1 && (side === 'red' ? y >= s.h - 3 && y < s.h : y >= 0 && y < 3);

  function obstacles(state) {
    return state.mapId === 'pillars' ? [{x:Math.floor(state.w/2)-2,y:state.h/2-1},{x:Math.floor(state.w/2)+2,y:state.h/2}] : [];
  }
  function blocked(state,x,y) { return obstacles(state).some(p=>p.x===x&&p.y===y); }
  function occupiedAt(state,x,y) { return pieceAt(state,x,y) || (blocked(state,x,y) ? {type:'O',side:'neutral',x,y} : null); }
  function pieceAt(state, x, y) {
    return state.board.find(p => p.x === x && p.y === y) || null;
  }

  function copyMove(move) {
    return move ? { ...move, from: { ...move.from }, to: { ...move.to }, captured: move.captured ? { ...move.captured } : null } : null;
  }

  function cloneState(state) {
    return { ...state, board: state.board.map(p => ({ ...p })), history: (state.history || []).map(copyMove), lastMove: copyMove(state.lastMove) };
  }

  function intervening(state, ax, ay, bx, by) {
    if (ax !== bx && ay !== by) return -1;
    return [...state.board, ...obstacles(state)].reduce((n, p) => n + ((ax === bx && p.x === ax && p.y > Math.min(ay, by) && p.y < Math.max(ay, by)) || (ay === by && p.y === ay && p.x > Math.min(ax, bx) && p.x < Math.max(ax, bx)) ? 1 : 0), 0);
  }

  // Attack testing is independent of legalMoves, so king safety never recurses.
  function attacksSquare(state, p, x, y) {
    const dx = x - p.x, dy = y - p.y, ax = Math.abs(dx), ay = Math.abs(dy);
    if ((!dx && !dy) || blocked(state,x,y)) return false;
    switch (p.type) {
      case 'R': return (dx === 0 || dy === 0) && intervening(state, p.x, p.y, x, y) === 0;
      case 'C': return (dx === 0 || dy === 0) && intervening(state, p.x, p.y, x, y) === 1;
      case 'N':
        return (ax === 2 && ay === 1 && !occupiedAt(state, p.x + Math.sign(dx), p.y)) || (ax === 1 && ay === 2 && !occupiedAt(state, p.x, p.y + Math.sign(dy)));
      case 'B': return ax === 2 && ay === 2 && ownHalf(state, p.side, y) && !occupiedAt(state, p.x + dx / 2, p.y + dy / 2);
      case 'A': return ax === 1 && ay === 1 && palace(state, p.side, x, y);
      case 'K': {
        const target = pieceAt(state, x, y);
        return (ax + ay === 1 && palace(state, p.side, x, y)) || (dx === 0 && target && target.type === 'K' && target.side !== p.side && intervening(state, p.x, p.y, x, y) === 0);
      }
      case 'P': return (dx === 0 && dy === forward(p.side)) || (crossed(state, p) && ay === 0 && ax === 1);
      default: return false;
    }
  }

  function squareAttacked(state, x, y, bySide) {
    return state.board.some(p => p.side === bySide && attacksSquare(state, p, x, y));
  }

  function inCheck(state, side) {
    const king = state.board.find(p => p.side === side && p.type === 'K');
    return !king || squareAttacked(state, king.x, king.y, other(side));
  }

  function inKnownCheck(state, side) {
    const king = state.board.find(p => p.side === side && p.type === 'K');
    const enemy = other(side);
    return !king || state.board.some(p => p.side === enemy && !p.disguised && attacksSquare(state, p, king.x, king.y));
  }

  function isPawnLikeMove(state, piece, x, y) {
    const dx = x - piece.x, dy = y - piece.y;
    if (dx === 0 && dy === forward(piece.side)) return true;
    return crossed(state, piece) && dy === 0 && Math.abs(dx) === 1;
  }

  function visibleSquares(state, side) {
    const vis = new Set();
    const mark = (x, y) => { if (inside(state, x, y)) vis.add(`${x},${y}`); };
    const mid = Math.floor(state.w / 2);
    const yStart = side === 'red' ? state.h - 3 : 0;
    for (let y = yStart; y < yStart + 3; y++) {
      for (let x = mid - 1; x <= mid + 1; x++) mark(x, y);
    }
    for (const obs of obstacles(state)) mark(obs.x, obs.y);
    for (const p of state.board) {
      if (p.side !== side) continue;
      const radius = (p.type === 'N' || (p.type === 'P' && crossed(state, p))) ? 2 : 1;
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) mark(p.x + dx, p.y + dy);
      }
      for (const m of pseudoMoves(state, p)) mark(m.x, m.y);
      if (p.type === 'R' || p.type === 'C') {
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          for (let x = p.x + dx, y = p.y + dy; inside(state, x, y); x += dx, y += dy) {
            mark(x, y);
            if (occupiedAt(state, x, y)) break;
          }
        }
      }
    }
    return vis;
  }

  function visibleCheck(state, side) {
    const im = normalizeIntelMode(state.intelMode);
    if (im === 'open') return inCheck(state, side);
    const king = state.board.find(p => p.side === side && p.type === 'K');
    if (!king) return true;
    const enemy = other(side);
    const hasFog = im === 'fog' || im === 'both';
    const hasDisguise = im === 'disguise' || im === 'both';
    const vis = hasFog ? visibleSquares(state, side) : null;
    return state.board.some(p => {
      if (p.side !== enemy) return false;
      if (hasDisguise && p.disguised) return false;
      if (hasFog && !vis.has(`${p.x},${p.y}`)) return false;
      return attacksSquare(state, p, king.x, king.y);
    });
  }

  function pseudoMoves(state, piece, options) {
    if (!piece || !TYPES.includes(piece.type)) return [];
    const attacksOnly = !!(options && options.attacksOnly);
    const out = [];
    const add = (x, y) => {
      if (!inside(state, x, y) || blocked(state,x,y)) return;
      const occupant = occupiedAt(state, x, y);
      if ((!occupant || occupant.side !== piece.side) && (!attacksOnly || occupant)) out.push({ x, y });
    };
    if (piece.type === 'R' || piece.type === 'C') {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        let screened = false;
        for (let x = piece.x + dx, y = piece.y + dy; inside(state, x, y); x += dx, y += dy) {
          const occupant = occupiedAt(state, x, y);
          if (piece.type === 'R') {
            if (!occupant) { if (!attacksOnly) out.push({ x, y }); }
            else { if (occupant.type !== 'O' && occupant.side !== piece.side) out.push({ x, y }); break; }
          } else if (!screened) {
            if (occupant) screened = true;
            else if (!attacksOnly) out.push({ x, y });
          } else if (occupant) {
            if (occupant.type !== 'O' && occupant.side !== piece.side) out.push({ x, y });
            break;
          }
        }
      }
      return out;
    }
    if (piece.type === 'N') {
      for (const [dx, dy] of [[1, 2], [-1, 2], [1, -2], [-1, -2], [2, 1], [2, -1], [-2, 1], [-2, -1]]) {
        const lx = piece.x + (Math.abs(dx) === 2 ? Math.sign(dx) : 0);
        const ly = piece.y + (Math.abs(dy) === 2 ? Math.sign(dy) : 0);
        if (!occupiedAt(state, lx, ly)) add(piece.x + dx, piece.y + dy);
      }
    } else if (piece.type === 'B') {
      for (const dx of [-2, 2]) for (const dy of [-2, 2]) {
        if (ownHalf(state, piece.side, piece.y + dy) && !occupiedAt(state, piece.x + dx / 2, piece.y + dy / 2)) add(piece.x + dx, piece.y + dy);
      }
    } else if (piece.type === 'A') {
      for (const dx of [-1, 1]) for (const dy of [-1, 1]) if (palace(state, piece.side, piece.x + dx, piece.y + dy)) add(piece.x + dx, piece.y + dy);
    } else if (piece.type === 'K') {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (palace(state, piece.side, piece.x + dx, piece.y + dy)) add(piece.x + dx, piece.y + dy);
      const enemyKing = !state.kingFileBlocked && state.board.find(p => p.side !== piece.side && p.type === 'K');
      if (enemyKing && enemyKing.x === piece.x && intervening(state, piece.x, piece.y, enemyKing.x, enemyKing.y) === 0 && !out.some(m => m.x === enemyKing.x && m.y === enemyKing.y)) add(enemyKing.x, enemyKing.y);
    } else if (piece.type === 'P') {
      add(piece.x, piece.y + forward(piece.side));
      if (crossed(state, piece)) { add(piece.x - 1, piece.y); add(piece.x + 1, piece.y); }
    }
    return out;
  }

  function movedPosition(state, piece, x, y) {
    return { ...state, board: state.board.filter(p => p.id === piece.id || p.x !== x || p.y !== y).map(p => p.id === piece.id ? { ...p, x, y } : p), turn: other(piece.side) };
  }

  function legalMoves(state, piece) {
    const current = piece && state.board.find(p => p.id === piece.id);
    if (!current) return [];
    const im = normalizeIntelMode(state.intelMode);
    if (im === 'fog' || im === 'both') return pseudoMoves(state, current);
    if (im === 'disguise') return pseudoMoves(state, current).filter(m => !inKnownCheck(movedPosition(state, current, m.x, m.y), current.side));
    return pseudoMoves(state, current).filter(m => !inCheck(movedPosition(state, current, m.x, m.y), current.side));
  }

  function allLegalMoves(state, side) {
    const player = side || state.turn;
    return state.board.filter(p => p.side === player).flatMap(p => legalMoves(state, p).map(m => ({ pieceId: p.id, ...m })));
  }

  function applyMove(state, pieceId, x, y) {
    const piece = state.board.find(p => p.id === pieceId);
    if (!piece || piece.side !== state.turn || !legalMoves(state, piece).some(m => m.x === x && m.y === y)) return null;
    const captured = pieceAt(state, x, y);
    const next = cloneState(movedPosition(state, piece, x, y));
    const im = normalizeIntelMode(state.intelMode);
    const move = { pieceId, type: piece.type, side: piece.side, from: { x: piece.x, y: piece.y }, to: { x, y }, captured: captured ? { ...captured } : null };
    if (im !== 'open') {
      const movedPiece = next.board.find(p => p.id === pieceId);
      const enemyKing = next.board.find(p => p.side === other(piece.side) && p.type === 'K');
      const wasDisguised = Boolean(piece.disguised);
      const directCheck = Boolean(enemyKing && movedPiece && attacksSquare(next, movedPiece, enemyKing.x, enemyKing.y));
      const revealed = wasDisguised && (Boolean(captured) || !isPawnLikeMove(state, piece, x, y) || directCheck);
      if (revealed && movedPiece) delete movedPiece.disguised;
      const discoveredReveals = [];
      if (enemyKing) {
        for (const p of next.board) {
          if (p.side === piece.side && p.id !== pieceId && p.disguised && attacksSquare(next, p, enemyKing.x, enemyKing.y)) {
            delete p.disguised;
            discoveredReveals.push({ pieceId: p.id, type: p.type, x: p.x, y: p.y });
          }
        }
      }
      move.wasDisguised = wasDisguised;
      move.revealed = revealed;
      move.capturedWasDisguised = Boolean(captured && captured.disguised);
      if (discoveredReveals.length) move.discoveredReveals = discoveredReveals;
    }
    next.history.push(move);
    next.lastMove = copyMove(move);
    return next;
  }

  function gameStatus(state) {
    const redKing = state.board.some(p => p.type === 'K' && p.side === 'red');
    const blackKing = state.board.some(p => p.type === 'K' && p.side === 'black');
    if (!redKing || !blackKing) return { over: true, winner: redKing ? 'red' : blackKing ? 'black' : null, reason: redKing || blackKing ? 'king-captured' : 'invalid-position', inCheck: true };
    const im = normalizeIntelMode(state.intelMode);
    const check = im === 'open' ? inCheck(state, state.turn) : visibleCheck(state, state.turn);
    const canMove = state.board.some(p => p.side === state.turn && legalMoves(state, p).length > 0);
    return { over: !canMove, winner: canMove ? null : other(state.turn), reason: canMove ? null : check ? 'checkmate' : 'stalemate', inCheck: check };
  }

  function validateSetup(state) {
    const errors = [];
    if (!state || !Array.isArray(state.board) || !Number.isInteger(state.w) || !Number.isInteger(state.h) || state.w < 3 || state.h < 6 || state.w % 2 !== 1 || state.h % 2 !== 0) return ['棋盘应为奇数列、偶数行，且至少为3列6行。'];
    const occupied = new Set(), ids = new Set();
    for (const p of state.board) {
      if (!p || !TYPES.includes(p.type) || !['red', 'black'].includes(p.side)) { errors.push('存在未知棋子或阵营。'); continue; }
      if (!p.id || ids.has(p.id)) errors.push('棋子编号缺失或重复。');
      ids.add(p.id);
      if (blocked(state,p.x,p.y)) errors.push('石柱位置不能放置棋子。');
      if (!inside(state, p.x, p.y)) errors.push('棋子不能放在棋盘外。');
      const key = `${p.x},${p.y}`;
      if (occupied.has(key)) errors.push('同一位置不能重叠放置棋子。');
      occupied.add(key);
      if ((p.type === 'K' || p.type === 'A') && !palace(state, p.side, p.x, p.y)) errors.push('将帅和士必须位于己方九宫。');
      if (p.type === 'B' && !ownHalf(state, p.side, p.y)) errors.push('象不能放在对方半场。');
    }
    for (const side of ['red', 'black']) if (state.board.filter(p => p && p.side === side && p.type === 'K').length !== 1) errors.push(`${side === 'red' ? '红' : '黑'}方必须恰有一枚将帅。`);
    if (!errors.length) {
      const redCheck = inCheck(state, 'red'), blackCheck = inCheck(state, 'black');
      if (redCheck && blackCheck) errors.push('双方不能同时被将军；请检查将帅照面或相互攻击。');
      else if (blackCheck) errors.push('红方先行的初始布局中，黑方不能已被将军。');
      if (!state.board.some(p => p.side === 'red' && legalMoves(state, p).length)) errors.push('红方没有合法走法，请调整初始布局。');
    }
    return [...new Set(errors)];
  }

  const spread = (w, count) => Array.from({ length: count }, (_, i) => count === 1 ? Math.floor(w / 2) : Math.round(i * (w - 1) / (count - 1)));
  function shuffled(items) {
    const list = [...items];
    for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
    return list;
  }

  function formationPieces(variant, formation) {
    const w = variant.w, half = variant.h / 2, mid = Math.floor(w / 2), layout = [], used = new Set();
    const all = Array.from({ length: half }, (_, d) => Array.from({ length: w }, (_, x) => ({ x, d }))).flat();
    const put = (type, x, d) => {
      if (x < 0 || x >= w || d < 0 || d >= half || used.has(`${x},${d}`)) return false;
      used.add(`${x},${d}`); layout.push({ type, x, d }); return true;
    };
    put('K', mid, 0); put('A', mid - 1, 0); put('A', mid + 1, 0); put('B', mid - 2, 0); put('B', mid + 2, 0);
    if (formation === 'random') {
      // A central pawn screens the generals. Rooks/cannons stay off that file,
      // guaranteeing no initial long-range check while preserving random ranks.
      put('P', mid, half - 1);
      for (const type of ['P', 'R', 'N', 'C']) {
        let remaining = variant.counts[type] - (type === 'P' ? 1 : 0);
        for (const slot of shuffled(all.filter(s => !((type === 'R' || type === 'C') && s.x === mid)))) {
          if (!remaining) break;
          if (put(type, slot.x, slot.d)) remaining--;
        }
        if (remaining) throw new Error('棋盘空间不足。');
      }
    } else {
      for (const x of spread(w, variant.counts.P)) put('P', x, half - (formation === 'flanks' ? 1 : 2));
      const rookSlots = variant.counts.R % 2 ? [{ x: 0, d: 0 }, { x: w - 1, d: 0 }, { x: mid, d: 1 }] : [{ x: 0, d: 0 }, { x: w - 1, d: 0 }, { x: 0, d: 1 }, { x: w - 1, d: 1 }];
      const knightSlots = [{ x: 1, d: 0 }, { x: w - 2, d: 0 }, { x: 2, d: 1 }, { x: w - 3, d: 1 }, { x: 1, d: 1 }, { x: w - 2, d: 1 }, { x: 3, d: 1 }, { x: w - 4, d: 1 }];
      const flankSlots = all.filter(s => s.d < half - 1).sort((a, b) => Math.abs(b.x - mid) - Math.abs(a.x - mid) || a.d - b.d || a.x - b.x);
      for (const type of ['R', 'N', 'C']) {
        let remaining = variant.counts[type];
        let preferred = type === 'R' ? rookSlots : type === 'N' ? knightSlots : (variant.id === 'classic' ? [1, 7] : spread(w, remaining)).map(x => ({ x, d: 2 }));
        if (formation === 'flanks') preferred = type === 'C' ? spread(w, remaining).map(x => ({ x, d: 3 })) : flankSlots;
        for (const slot of [...preferred, ...all]) {
          if (!remaining) break;
          if (put(type, slot.x, slot.d)) remaining--;
        }
        if (remaining) throw new Error('棋盘空间不足。');
      }
    }
    return ['red', 'black'].flatMap(side => {
      const counters = {};
      return layout.map(p => ({ id: `${side}-${p.type}-${counters[p.type] = (counters[p.type] || 0) + 1}`, type: p.type, side, x: p.x, y: side === 'red' ? variant.h - 1 - p.d : p.d }));
    });
  }

  function pickDisguisePool(state, side) {
    const own = state.board.filter(p => p.side === side);
    const heavy = [];
    for (const type of ['R', 'N', 'C']) {
      const match = own.find(p => p.type === type && !heavy.includes(p));
      if (match) heavy.push(match);
    }
    for (const p of own) {
      if (heavy.length >= 3) break;
      if (['R', 'C', 'N'].includes(p.type) && !heavy.includes(p)) heavy.push(p);
    }
    const allPawns = own.filter(p => p.type === 'P').sort((a, b) => a.x - b.x || a.y - b.y);
    const pawns = [];
    if (allPawns.length <= 3) pawns.push(...allPawns);
    else {
      const indices = [0, Math.floor((allPawns.length - 1) / 2), allPawns.length - 1];
      for (const idx of indices) if (!pawns.includes(allPawns[idx])) pawns.push(allPawns[idx]);
      for (const p of allPawns) { if (pawns.length >= 3) break; if (!pawns.includes(p)) pawns.push(p); }
    }
    return [...heavy, ...pawns];
  }

  function applyDisguises(state, random = Math.random) {
    for (const p of state.board) delete p.disguised;
    const shuffleWith = items => {
      const list = [...items];
      for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [list[i], list[j]] = [list[j], list[i]];
      }
      return list;
    };
    for (const side of ['red', 'black']) {
      const pool = pickDisguisePool(state, side);
      if (!pool.length) continue;
      const original = pool.map(p => ({ x: p.x, y: p.y }));
      let placed = false;
      for (let attempt = 0; attempt < 16; attempt++) {
        const coords = shuffleWith(original);
        pool.forEach((p, idx) => { p.x = coords[idx].x; p.y = coords[idx].y; });
        if (!validateSetup(state).length && !inCheck(state, 'red') && !inCheck(state, 'black')) {
          placed = true;
          break;
        }
      }
      if (!placed) pool.forEach((p, idx) => { p.x = original[idx].x; p.y = original[idx].y; });
      for (const p of pool) p.disguised = true;
    }
  }

  function createGame(variantId, formation, mapId = 'plain', intelMode = 'open') {
    const variant = variants.find(v => v.id === variantId) || variants.find(v => v.id === 'barrage');
    const selected = variant.id === 'classic' ? 'classic' : ['classic', 'flanks', 'random'].includes(formation) ? formation : 'classic';
    const im = normalizeIntelMode(intelMode);
    const state = { mapId: mapId === 'pillars' ? 'pillars' : 'plain', w: variant.w, h: variant.h, board: formationPieces(variant, selected), turn: 'red', variantId: variant.id, formation: selected, history: [], lastMove: null };
    if (validateSetup(state).length || inCheck(state, 'red') || inCheck(state, 'black')) {
      state.board = formationPieces(variant, 'classic'); state.formation = 'classic';
    }
    if (im !== 'open') {
      state.intelMode = im;
      if (im === 'disguise' || im === 'both') applyDisguises(state);
    }
    return state;
  }

  function setFormation(state, formation) {
    return createGame(state.variantId, formation, state.mapId, state.intelMode);
  }

  function sanitizeMoveForViewer(move, viewerSide, hasFog, hasDisguise, vis) {
    if (!move) return null;
    if (move.side === viewerSide || move.captured) return copyMove(move);
    const fromVis = !hasFog || (move.from && vis.has(`${move.from.x},${move.from.y}`));
    const toVis = !hasFog || (move.to && vis.has(`${move.to.x},${move.to.y}`));
    if (hasFog && !fromVis && !toVis) return { side: move.side, fogged: true };
    const out = {
      pieceId: move.pieceId,
      type: hasDisguise && move.wasDisguised && !move.revealed ? 'H' : move.type,
      side: move.side,
      from: fromVis ? { ...move.from } : null,
      to: toVis ? { ...move.to } : null,
      captured: null
    };
    if (move.wasDisguised !== undefined) out.wasDisguised = move.wasDisguised;
    if (move.revealed !== undefined) out.revealed = move.revealed;
    if (move.capturedWasDisguised !== undefined) out.capturedWasDisguised = move.capturedWasDisguised;
    if (move.discoveredReveals) out.discoveredReveals = move.discoveredReveals.map(r => ({ ...r }));
    return out;
  }

  function projectState(state, viewerSide, options = {}) {
    const im = normalizeIntelMode(state.intelMode);
    if (im === 'open' || !['red', 'black'].includes(viewerSide)) return cloneState(state);
    const status = gameStatus(state);
    const isOver = Boolean(options && options.over) || status.over;
    const enemy = other(viewerSide);
    const hasFog = im === 'fog' || im === 'both';
    const hasDisguise = im === 'disguise' || im === 'both';
    const enemyPieces = state.board.filter(p => p.side === enemy);
    const emptyPool = { R: 0, N: 0, C: 0, P: 0 };
    if (isOver) {
      const revealed = cloneState(state);
      revealed.board = revealed.board.map(p => {
        const copy = { ...p };
        if (copy.disguised) { copy.wasDisguised = true; delete copy.disguised; }
        return copy;
      });
      revealed.visible = null;
      revealed.kingFileBlocked = false;
      revealed.intelSummary = {
        viewerSide,
        over: true,
        enemyAlive: enemyPieces.length,
        enemyVisible: enemyPieces.length,
        enemyInFog: 0,
        enemyDisguisedTotal: 0,
        enemyDisguisedPool: { ...emptyPool },
        ownDisguisedTotal: 0
      };
      return revealed;
    }
    const vis = hasFog ? visibleSquares(state, viewerSide) : null;
    const pool = { ...emptyPool };
    let enemyVisible = 0, enemyDisguisedTotal = 0, ownDisguisedTotal = 0;
    const board = [];
    for (const p of state.board) {
      if (p.side === viewerSide) {
        if (p.disguised) ownDisguisedTotal++;
        board.push({ ...p });
        continue;
      }
      if (hasDisguise && p.disguised) {
        enemyDisguisedTotal++;
        if (pool[p.type] !== undefined) pool[p.type]++;
      }
      if (hasFog && !vis.has(`${p.x},${p.y}`)) continue;
      enemyVisible++;
      if (hasDisguise && p.disguised) board.push({ id: p.id, type: 'H', side: p.side, x: p.x, y: p.y, disguised: true });
      else board.push({ ...p });
    }
    const ownKing = state.board.find(p => p.side === viewerSide && p.type === 'K');
    const enemyKing = state.board.find(p => p.side === enemy && p.type === 'K');
    const kingFileBlocked = Boolean(hasFog && ownKing && enemyKing && ownKing.x === enemyKing.x && vis.has(`${enemyKing.x},${enemyKing.y}`) && intervening(state, ownKing.x, ownKing.y, enemyKing.x, enemyKing.y) > 0);
    const out = {
      ...state,
      board,
      history: (state.history || []).map(m => sanitizeMoveForViewer(m, viewerSide, hasFog, hasDisguise, vis)),
      lastMove: sanitizeMoveForViewer(state.lastMove, viewerSide, hasFog, hasDisguise, vis),
      visible: hasFog ? [...vis] : null,
      kingFileBlocked,
      intelSummary: {
        viewerSide,
        over: false,
        enemyAlive: enemyPieces.length,
        enemyVisible,
        enemyInFog: enemyPieces.length - enemyVisible,
        enemyDisguisedTotal,
        enemyDisguisedPool: pool,
        ownDisguisedTotal
      }
    };
    return out;
  }

  function positional(state, p) {
    const progress = p.side === 'red' ? state.h - 1 - p.y : p.y;
    const central = Math.floor(state.w / 2) - Math.abs(p.x - Math.floor(state.w / 2));
    if (p.type === 'P') return progress * 6 + (crossed(state, p) ? 38 : 0) + central * 2;
    if (p.type === 'N') return central * 5 + Math.min(progress, state.h / 2) * 3;
    if (p.type === 'R' || p.type === 'C') return central * 2 + Math.min(progress, state.h / 2) * 2;
    return 0;
  }

  function evaluate(state, side) {
    return state.board.reduce((score, p) => score + (p.side === side ? 1 : -1) * (VALUE[p.type] + positional(state, p)), 0);
  }

  // Budgets are deliberately bounded for the expanded boards. Hard is a
  // deeper practice opponent, not a claim of tournament-level strength.
  const aiLevels = Object.freeze([
    Object.freeze({ id: 'easy', name: '入门', description: '单步判断，保留随机变化，适合熟悉走法。', timeMs: 35, maxDepth: 1 }),
    Object.freeze({ id: 'normal', name: '普通', description: '预看己方走子与对手回应，检查直接反击和吃子得失。', timeMs: 220, maxDepth: 2 }),
    Object.freeze({ id: 'hard', name: '困难', description: '限时迭代加深，并延伸搜索吃子交换；复杂局面深度会降低。', timeMs: 1200, maxDepth: 5 })
  ]);
  const MATE = 100000;
  const sameMove = (a, b) => !!a && !!b && a.pieceId === b.pieceId && a.x === b.x && a.y === b.y;

  function aiMoveOrder(state, moves, preferred) {
    return moves.map(move => {
      const p = state.board.find(piece => piece.id === move.pieceId);
      const target = pieceAt(state, move.x, move.y);
      const score = (sameMove(move, preferred) ? 10000000 : 0) +
        (target ? 10 * VALUE[target.type] - VALUE[p.type] : 0) +
        positional(state, { ...p, x: move.x, y: move.y }) - positional(state, p);
      return { move, score };
    }).sort((a, b) => b.score - a.score).map(item => item.move);
  }

  function aiPositionAfter(state, move) {
    return movedPosition(state, state.board.find(p => p.id === move.pieceId), move.x, move.y);
  }

  function chooseIntelAIMove(state, settings) {
    const level = aiLevels.find(item => item.id === settings.level) || aiLevels[1];
    const side = state.turn, enemy = other(side);
    const view = projectState(state, side);
    if (!view.board.some(p => p.side === side && p.type === 'K')) return null;
    const moves = allLegalMoves(view, side);
    if (!moves.length) return null;
    const baseVis = new Set(view.visible || []);
    const hasFog = view.intelMode === 'fog' || view.intelMode === 'both';
    const enemyKing = view.board.find(p => p.side === enemy && p.type === 'K');
    const targetX = enemyKing ? enemyKing.x : Math.floor(view.w / 2);
    const targetY = enemyKing ? enemyKing.y : (enemy === 'black' ? 1 : view.h - 2);

    const scoreViewMove = move => {
      const p = view.board.find(piece => piece.id === move.pieceId);
      const captured = pieceAt(view, move.x, move.y);
      if (captured && captured.type === 'K') return { move, score: MATE };
      const next = movedPosition(view, p, move.x, move.y);
      let s = 0;
      if (captured) s += (VALUE[captured.type] || 260) * 1.15 + (captured.disguised ? 45 : 0);
      if (visibleCheck(next, side)) s -= 5000;
      const distAfter = Math.abs(move.x - targetX) + Math.abs(move.y - targetY);
      const distBefore = Math.abs(p.x - targetX) + Math.abs(p.y - targetY);
      if (p.type !== 'K') s += (distBefore - distAfter) * 6;
      if (squareAttacked(next, move.x, move.y, enemy)) s -= (VALUE[p.type] || 200) * 0.45;
      if (enemyKing && enemyKing.type === 'K' && squareAttacked(next, enemyKing.x, enemyKing.y, side)) s += 35;
      if (hasFog) {
        const nextVis = visibleSquares(next, side);
        let gain = 0;
        for (const sq of nextVis) if (!baseVis.has(sq)) gain++;
        s += Math.min(8, gain) * 14;
      }
      if (p.disguised && !captured && isPawnLikeMove(view, p, move.x, move.y)) s += 18;
      return { move, score: s, next };
    };

    const scored = moves.map(scoreViewMove).sort((a, b) => b.score - a.score);
    if (level.id === 'easy') {
      const pool = scored.filter(item => item.score >= scored[0].score - 150).slice(0, 6);
      const random = typeof settings.random === 'function' ? settings.random : Math.random;
      const sample = Number(random());
      const index = Math.min(pool.length - 1, Math.floor(Math.max(0, Math.min(0.999999999, Number.isFinite(sample) ? sample : 0)) * pool.length));
      return { ...pool[index].move };
    }

    const now = typeof performance !== 'undefined' && typeof performance.now === 'function' ? () => performance.now() : () => Date.now();
    const budget = Number.isFinite(settings.timeMs) ? Math.max(1, Math.min(2500, settings.timeMs)) : level.timeMs;
    const deadline = now() + budget;
    const topN = scored.slice(0, level.id === 'hard' ? 14 : 10);
    let best = topN[0];
    let bestTotal = -Infinity;
    for (const item of topN) {
      if (item.score >= MATE - 100) return { ...item.move };
      let total = item.score;
      if (now() < deadline) {
        const replies = item.next.board.filter(ep => ep.side === enemy && ep.type !== 'H');
        let worstCounter = 0;
        for (const ep of replies) {
          for (const target of item.next.board) {
            if (target.side === side && attacksSquare(item.next, ep, target.x, target.y)) {
              const penalty = target.type === 'K' ? 4000 : (VALUE[target.type] || 200) * 0.55;
              if (penalty > worstCounter) worstCounter = penalty;
            }
          }
        }
        total -= worstCounter;
      }
      if (total > bestTotal) { bestTotal = total; best = item; }
    }
    return { ...best.move };
  }

  // Second argument accepts a level ID or { level, timeMs, random }. The
  // optional RNG is useful for reproducible practice/tests. Searches never
  // mutate state and return only the public { pieceId, x, y } move shape.
  function chooseAIMove(state, options) {
    const settings = typeof options === 'string' ? { level: options } : options || {};
    if (normalizeIntelMode(state.intelMode) !== 'open') return chooseIntelAIMove(state, settings);
    const level = aiLevels.find(item => item.id === settings.level) || aiLevels[1];
    if (!['red', 'black'].every(side => state.board.some(p => p.side === side && p.type === 'K'))) return null;
    const moves = allLegalMoves(state);
    if (!moves.length) return null;
    const side = state.turn, enemy = other(side);
    // A cheap legal fallback is available even when the time budget expires
    // before a full root iteration finishes.
    const candidates = moves.map(move => {
      const p = state.board.find(piece => piece.id === move.pieceId);
      const next = aiPositionAfter(state, move);
      const score = !next.board.some(piece => piece.side === enemy && piece.type === 'K') ? MATE :
        evaluate(next, side) - (squareAttacked(next, move.x, move.y, enemy) ? VALUE[p.type] * 0.28 : 0) + (inCheck(next, enemy) ? 12 : 0);
      return { move, score };
    }).sort((a, b) => b.score - a.score);
    if (level.id === 'easy') {
      // Choose among up to six plausible moves. Large material gains still
      // matter, while close decisions stay varied and forgiving.
      const pool = candidates.filter(item => item.score >= candidates[0].score - 150).slice(0, 6);
      const random = typeof settings.random === 'function' ? settings.random : Math.random;
      const sample = Number(random());
      const index = Math.min(pool.length - 1, Math.floor(Math.max(0, Math.min(0.999999999, Number.isFinite(sample) ? sample : 0)) * pool.length));
      return { ...pool[index].move };
    }

    const now = typeof performance !== 'undefined' && typeof performance.now === 'function' ? () => performance.now() : () => Date.now();
    const budget = Number.isFinite(settings.timeMs) ? Math.max(1, Math.min(2500, settings.timeMs)) : level.timeMs;
    const deadline = now() + budget, timeout = {};
    const table = new Map();
    const guard = () => { if (now() >= deadline) throw timeout; };
    const keyFor = position => position.turn + ':' + position.board.map(p => p.id + ',' + p.x + ',' + p.y).join(';');
    const terminal = (position, ply) => {
      if (!position.board.some(p => p.side === position.turn && p.type === 'K')) return -MATE + ply;
      if (!position.board.some(p => p.side !== position.turn && p.type === 'K')) return MATE - ply;
      return null;
    };

    function quiescence(position, alpha, beta, remaining, ply, available) {
      guard();
      const end = terminal(position, ply);
      if (end !== null) return end;
      const legal = available || allLegalMoves(position);
      if (!legal.length) return -MATE + ply; // Stalemate also loses in Xiangqi.
      const checked = inCheck(position, position.turn);
      const staticScore = evaluate(position, position.turn);
      if (!remaining) return staticScore;
      if (!checked) {
        if (staticScore >= beta) return staticScore;
        alpha = Math.max(alpha, staticScore);
      }
      const tactical = checked ? legal : legal.filter(move => pieceAt(position, move.x, move.y));
      let best = checked ? -Infinity : staticScore;
      for (const move of aiMoveOrder(position, tactical)) {
        const score = -quiescence(aiPositionAfter(position, move), -beta, -alpha, remaining - 1, ply + 1);
        best = Math.max(best, score);
        alpha = Math.max(alpha, score);
        if (alpha >= beta) break;
      }
      return best;
    }

    function search(position, depth, alpha, beta, ply) {
      guard();
      const end = terminal(position, ply);
      if (end !== null) return end;
      const originalAlpha = alpha, key = keyFor(position), cached = table.get(key);
      if (cached && cached.depth >= depth) {
        if (cached.flag === 'exact') return cached.score;
        if (cached.flag === 'lower') alpha = Math.max(alpha, cached.score);
        if (cached.flag === 'upper') beta = Math.min(beta, cached.score);
        if (alpha >= beta) return cached.score;
      }
      const legal = allLegalMoves(position);
      if (!legal.length) return -MATE + ply;
      if (!depth) return level.id === 'hard' ? quiescence(position, alpha, beta, 2, ply, legal) : evaluate(position, position.turn);
      let best = -Infinity, bestMove = null;
      for (const move of aiMoveOrder(position, legal, cached && cached.move)) {
        const score = -search(aiPositionAfter(position, move), depth - 1, -beta, -alpha, ply + 1);
        if (score > best) { best = score; bestMove = move; }
        alpha = Math.max(alpha, score);
        if (alpha >= beta) break;
      }
      // Mate scores contain ply distance; avoid reusing them at another ply.
      if (table.size < 8000 && Math.abs(best) < MATE - 1000) table.set(key, { depth, score: best, move: bestMove, flag: best <= originalAlpha ? 'upper' : best >= beta ? 'lower' : 'exact' });
      return best;
    }

    let bestMove = candidates[0].move;
    for (let depth = 1; depth <= level.maxDepth; depth++) {
      let iterationMove = bestMove, iterationScore = -Infinity;
      try {
        for (const move of aiMoveOrder(state, moves, bestMove)) {
          guard();
          const score = -search(aiPositionAfter(state, move), depth - 1, -Infinity, -iterationScore, 1);
          if (score > iterationScore) { iterationScore = score; iterationMove = move; }
        }
        // Only a fully searched iteration replaces the previous result; a
        // timeout never biases the choice toward a partially searched root.
        bestMove = iterationMove;
        if (iterationScore > MATE - 1000) break;
      } catch (error) {
        if (error !== timeout) throw error;
        break;
      }
    }
    return { ...bestMove };
  }

  return { obstacles, blocked, variants, aiLevels, INTEL_MODES, normalizeIntelMode, visibleSquares, visibleCheck, projectState, createGame, cloneState, pieceAt, pseudoMoves, legalMoves, allLegalMoves, inCheck, applyMove, gameStatus, validateSetup, chooseAIMove, setFormation };
});
