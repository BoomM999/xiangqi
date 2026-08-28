/* ============================================================
 * 中国象棋规则引擎（纯逻辑，无 DOM 依赖）
 * 坐标约定：col 0..8（左→右），row 0..9（上→下）
 *   row 0 为黑方底线，row 9 为红方底线
 * 棋子对象：{ side: 'r'|'b', type: 'k'|'a'|'e'|'h'|'r'|'c'|'p' }
 *   帅/将 k, 仕/士 a, 相/象 e, 马 h, 车 r, 炮 c, 兵/卒 p
 * ============================================================ */
(function (global) {
  'use strict';

  var RED = 'r', BLACK = 'b';
  var COLS = 9, ROWS = 10;

  // 棋子文字（棋盘用）
  var CH = {
    r: { k: '帥', a: '仕', e: '相', h: '馬', r: '車', c: '炮', p: '兵' },
    b: { k: '將', a: '士', e: '象', h: '馬', r: '車', c: '炮', p: '卒' }
  };
  // 简体名（提示文字用）
  var NAME = {
    r: { k: '帅', a: '仕', e: '相', h: '马', r: '车', c: '炮', p: '兵' },
    b: { k: '将', a: '士', e: '象', h: '马', r: '车', c: '炮', p: '卒' }
  };

  function newBoard() {
    var b = [];
    for (var r = 0; r < ROWS; r++) b.push(new Array(COLS).fill(null));
    var back = ['r', 'h', 'e', 'a', 'k', 'a', 'e', 'h', 'r'];
    for (var c = 0; c < COLS; c++) {
      b[0][c] = { side: BLACK, type: back[c] };
      b[9][c] = { side: RED, type: back[c] };
      b[3][c] = (c % 2 === 0) ? { side: BLACK, type: 'p' } : null;
      b[6][c] = (c % 2 === 0) ? { side: RED, type: 'p' } : null;
    }
    b[2][1] = { side: BLACK, type: 'c' }; b[2][7] = { side: BLACK, type: 'c' };
    b[7][1] = { side: RED, type: 'c' }; b[7][7] = { side: RED, type: 'c' };
    return b;
  }

  function clone(b) {
    return b.map(function (row) {
      return row.map(function (p) { return p ? { side: p.side, type: p.type } : null; });
    });
  }

  function inBoard(c, r) { return c >= 0 && c < COLS && r >= 0 && r < ROWS; }

  function insidePalace(c, r, side) {
    return c >= 3 && c <= 5 && (side === RED ? (r >= 7 && r <= 9) : (r >= 0 && r <= 2));
  }

  function opp(side) { return side === RED ? BLACK : RED; }

  function findKing(b, side) {
    for (var r = 0; r < ROWS; r++)
      for (var c = 0; c < COLS; c++) {
        var p = b[r][c];
        if (p && p.side === side && p.type === 'k') return { c: c, r: r };
      }
    return null;
  }

  /* ---------- 攻击判定：side 方是否正被将军 ---------- */
  function isInCheck(b, side) {
    var k = findKing(b, side);
    if (!k) return false;
    var o = opp(side);
    var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    var i, c, r, p, cnt, dc, dr;

    // 车 / 炮 / 将帅照面：四条直线
    for (i = 0; i < 4; i++) {
      dc = dirs[i][0]; dr = dirs[i][1];
      c = k.c + dc; r = k.r + dr; cnt = 0;
      while (inBoard(c, r)) {
        p = b[r][c];
        if (p) {
          cnt++;
          if (cnt === 1) {
            if (p.side === o && (p.type === 'r' || p.type === 'k')) return true;
          } else if (cnt === 2) {
            if (p.side === o && p.type === 'c') return true;
          } else break;
        }
        c += dc; r += dr;
      }
    }

    // 马（蹩马腿检查）
    var horse = [[1, 2], [1, -2], [-1, 2], [-1, -2], [2, 1], [2, -1], [-2, 1], [-2, -1]];
    for (i = 0; i < 8; i++) {
      var hc = k.c + horse[i][0], hr = k.r + horse[i][1];
      if (!inBoard(hc, hr)) continue;
      p = b[hr][hc];
      if (p && p.side === o && p.type === 'h') {
        var lc, lr;
        if (Math.abs(horse[i][0]) === 2) { lc = k.c + horse[i][0] / 2; lr = k.r; }
        else { lc = k.c; lr = k.r + horse[i][1] / 2; }
        if (!b[lr][lc]) return true;
      }
    }

    // 兵 / 卒
    for (r = 0; r < ROWS; r++)
      for (c = 0; c < COLS; c++) {
        p = b[r][c];
        if (p && p.side === o && p.type === 'p') {
          var fwd = p.side === RED ? -1 : 1;
          var crossed = p.side === RED ? r <= 4 : r >= 5;
          if (c === k.c && r + fwd === k.r) return true;          // 正面一步
          if (crossed && ((c + 1 === k.c && r === k.r) || (c - 1 === k.c && r === k.r))) return true; // 过河横
        }
      }

    return false;
  }

  /* ---------- 候选走法（未过滤“送将”） ---------- */
  function genMoves(b, c, r) {
    var p = b[r][c];
    if (!p) return [];
    var res = [];
    var side = p.side;

    function add(nc, nr) {
      if (!inBoard(nc, nr)) return;
      var q = b[nr][nc];
      if (!q || q.side !== side) res.push([nc, nr]);
    }

    switch (p.type) {
      case 'k': // 将帅：九宫内一格 + 飞将（吃对面将）
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
          var nc = c + d[0], nr = r + d[1];
          if (insidePalace(nc, nr, side)) add(nc, nr);
        });
        for (var nr2 = r - 1; nr2 >= 0; nr2--) {
          var q = b[nr2][c];
          if (q) { if (q.type === 'k' && q.side !== side) add(c, nr2); break; }
        }
        for (var nr3 = r + 1; nr3 < ROWS; nr3++) {
          var q2 = b[nr3][c];
          if (q2) { if (q2.type === 'k' && q2.side !== side) add(c, nr3); break; }
        }
        break;

      case 'a': // 仕/士：九宫内斜一格
        [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(function (d) {
          var nc = c + d[0], nr = r + d[1];
          if (insidePalace(nc, nr, side)) add(nc, nr);
        });
        break;

      case 'e': // 相/象：田字，塞象眼，不过河
        [[2, 2], [2, -2], [-2, 2], [-2, -2]].forEach(function (d) {
          var nc = c + d[0], nr = r + d[1];
          if (!inBoard(nc, nr)) return;
          if (b[r + d[1] / 2][c + d[0] / 2]) return; // 塞象眼
          if (side === RED && nr < 5) return;
          if (side === BLACK && nr > 4) return;
          add(nc, nr);
        });
        break;

      case 'h': // 马：日字，蹩马腿
        [[1, 2], [1, -2], [-1, 2], [-1, -2], [2, 1], [2, -1], [-2, 1], [-2, -1]].forEach(function (d) {
          var nc = c + d[0], nr = r + d[1];
          if (!inBoard(nc, nr)) return;
          var lc = Math.abs(d[0]) === 2 ? c + d[0] / 2 : c;
          var lr = Math.abs(d[1]) === 2 ? r + d[1] / 2 : r;
          if (b[lr][lc]) return; // 蹩马腿
          add(nc, nr);
        });
        break;

      case 'r': // 车：直线任意，不可越子
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
          var nc = c + d[0], nr = r + d[1];
          while (inBoard(nc, nr)) {
            var q = b[nr][nc];
            if (q) { if (q.side !== side) add(nc, nr); break; }
            add(nc, nr);
            nc += d[0]; nr += d[1];
          }
        });
        break;

      case 'c': // 炮：直线走（不可越子）/ 隔一子吃
        // 正确规则：走子时不可越子（同车，但到第一个子为止）；
        // 吃子时，中间恰好隔一个子（炮架，己方或对方均可），炮架与目标之间可有任意空格
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
          var nc = c + d[0], nr = r + d[1], over = false;
          while (inBoard(nc, nr)) {
            var q = b[nr][nc];
            if (!over) {
              if (q) { over = true; } else { add(nc, nr); }
            } else {
              if (q) { if (q.side !== side) add(nc, nr); break; }
            }
            nc += d[0]; nr += d[1];
          }
        });
        break;

      case 'p': // 兵/卒：前进一格；过河后可横走；不能后退
        var fwd = side === RED ? -1 : 1;
        add(c, r + fwd);
        var crossed = side === RED ? r <= 4 : r >= 5;
        if (crossed) { add(c + 1, r); add(c - 1, r); }
        break;
    }
    return res;
  }

  /* ---------- 合法走法（过滤送将） ---------- */
  function legalMoves(b, c, r) {
    var p = b[r][c];
    if (!p) return [];
    var cands = genMoves(b, c, r);
    var res = [];
    for (var i = 0; i < cands.length; i++) {
      var nc = cands[i][0], nr = cands[i][1];
      var captured = b[nr][nc];
      b[nr][nc] = p; b[r][c] = null;
      if (!isInCheck(b, p.side)) res.push([nc, nr]);
      b[r][c] = p; b[nr][nc] = captured;
    }
    return res;
  }

  /* ---------- 某方全部合法走法 ---------- */
  function allLegalMoves(b, side) {
    var res = [];
    for (var r = 0; r < ROWS; r++)
      for (var c = 0; c < COLS; c++) {
        var p = b[r][c];
        if (p && p.side === side) {
          var ms = legalMoves(b, c, r);
          for (var i = 0; i < ms.length; i++)
            res.push({ from: { c: c, r: r }, to: { c: ms[i][0], r: ms[i][1] } });
        }
      }
    return res;
  }

  /* ---------- 执行走子（假定合法），返回被吃子 ---------- */
  function move(b, from, to) {
    var p = b[from.r][from.c];
    var captured = b[to.r][to.c];
    b[to.r][to.c] = p;
    b[from.r][from.c] = null;
    return captured;
  }

  /* ---------- 局面状态 ---------- */
  function status(b, side) {
    return { inCheck: isInCheck(b, side), legalCount: allLegalMoves(b, side).length };
  }

  var XQ = {
    RED: RED, BLACK: BLACK, COLS: COLS, ROWS: ROWS,
    CH: CH, NAME: NAME,
    newBoard: newBoard, clone: clone,
    inBoard: inBoard, insidePalace: insidePalace,
    findKing: findKing, opp: opp,
    isInCheck: isInCheck, genMoves: genMoves,
    legalMoves: legalMoves, allLegalMoves: allLegalMoves,
    move: move, status: status
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = XQ;
  else global.XQEngine = XQ;
})(typeof window !== 'undefined' ? window : globalThis);
