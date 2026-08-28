// 引擎回归测试：验证核心规则
const XQ = require('./engine.js');
let pass = 0, fail = 0;

// 空棋盘 + 摆放：注意全部使用 (row, col) 即 b[r][c]
function empty() {
  return Array.from({ length: 10 }, () => Array(9).fill(null));
}
// 放置红帅(9,4)、黑将(0,3)，互不照面，避免干扰
function base() {
  const b = empty();
  b[9][4] = { side: 'r', type: 'k' };
  b[0][3] = { side: 'b', type: 'k' };
  return b;
}
function T(name, cond) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name); }
}

console.log('--- 基本 ---');
T('初始棋盘棋子数=32', XQ.newBoard().flat().filter(Boolean).length === 32);
T('初始红方走法=44', XQ.allLegalMoves(XQ.newBoard(), 'r').length === 44);
T('初始黑方走法=44', XQ.allLegalMoves(XQ.newBoard(), 'b').length === 44);

console.log('--- 将军判定 ---');
let b = base();
b[8][4] = { side: 'b', type: 'r' }; // 黑车正对红帅
T('黑车正对红帅→将军', XQ.isInCheck(b, 'r') === true);
T('黑方未被将军', XQ.isInCheck(b, 'b') === false);
b = base();
b[7][4] = { side: 'b', type: 'c' }; b[8][4] = { side: 'b', type: 'p' }; // 炮隔卒
T('黑炮隔卒打帅→将军', XQ.isInCheck(b, 'r') === true);

console.log('--- 马 ---');
b = base();
b[7][3] = { side: 'b', type: 'h' }; // 黑马可跳(8,5)将军红帅(9,4)
T('马(7,3)无蹩腿可将军', XQ.isInCheck(b, 'r') === true);
b[8][4] = { side: 'r', type: 'p' }; // (8,4)蹩马腿
T('蹩马腿→不将军', XQ.isInCheck(b, 'r') === false);

console.log('--- 象 ---');
b = base();
b[9][6] = { side: 'r', type: 'e' };
let ms = XQ.legalMoves(b, 6, 9); // (c=6,r=9)
T('红相(9,6)可走到(7,4)', ms.some(m => m[0] === 4 && m[1] === 7));
T('红相(9,6)不能过河', ms.some(m => m[1] < 5) === false);
b[8][5] = { side: 'r', type: 'p' }; // 塞象眼(8,5)
ms = XQ.legalMoves(b, 6, 9);
T('塞象眼→不能走(7,4)', ms.some(m => m[0] === 4 && m[1] === 7) === false);

console.log('--- 兵 ---');
b = base();
b[6][2] = { side: 'r', type: 'p' };
ms = XQ.legalMoves(b, 2, 6); // (c=2,r=6)
T('未过河兵只能前进', ms.length === 1 && ms[0][0] === 2 && ms[0][1] === 5);
b = base();
b[4][2] = { side: 'r', type: 'p' }; // 已过河
ms = XQ.legalMoves(b, 2, 4);
T('过河兵可前进+横走(3步)', ms.length === 3);
T('过河兵不能后退', ms.some(m => m[1] === 5) === false);

console.log('--- 将帅 ---');
b = base();
ms = XQ.legalMoves(b, 3, 0); // 黑将(0,3)
T('黑将不能出九宫', ms.every(m => m[0] >= 3 && m[0] <= 5 && m[1] <= 2));
b = empty();
b[1][4] = { side: 'r', type: 'k' }; b[0][4] = { side: 'b', type: 'k' };
T('将帅照面→黑将被将军', XQ.isInCheck(b, 'b') === true);
T('黑将可飞将吃红帅', XQ.legalMoves(b, 4, 0).some(m => m[0] === 4 && m[1] === 1));

console.log('--- 炮 ---');
b = base();
b[7][1] = { side: 'r', type: 'c' };
b[7][2] = { side: 'b', type: 'p' }; // 炮架
b[7][3] = { side: 'b', type: 'p' }; // 目标（紧贴炮架后方）
ms = XQ.legalMoves(b, 1, 7);
T('炮隔炮架可吃紧邻目标(3,7)', ms.some(m => m[0] === 3 && m[1] === 7));
T('炮不能跳过炮架吃更远子', ms.some(m => m[0] > 3 && m[1] === 7) === false);
T('炮可平移', ms.some(m => m[0] === 0 && m[1] === 7));

console.log('--- 送将过滤 ---');
b = base();
b[0][4] = { side: 'b', type: 'r' }; // 黑车在(0,4)，正对红帅列
b[5][4] = { side: 'r', type: 'p' }; // 红兵已过河，挡在车与帅之间
ms = XQ.legalMoves(b, 4, 5);
T('红兵横走离开挡线=送将，仅剩前进', ms.length === 1 && ms[0][0] === 4 && ms[0][1] === 4);

console.log('--- 将死（双车错） ---');
b = empty();
b[9][4] = { side: 'r', type: 'k' };
b[0][4] = { side: 'b', type: 'k' };
b[1][4] = { side: 'r', type: 'r' }; // 底线将军
b[0][0] = { side: 'r', type: 'r' };
b[0][8] = { side: 'r', type: 'r' };
const st1 = XQ.status(b, 'b');
T('将死：将军且无子可动', st1.inCheck && st1.legalCount === 0);

console.log('--- 困毙 ---');
b = empty();
b[9][4] = { side: 'r', type: 'k' };
b[0][4] = { side: 'b', type: 'k' };
b[1][4] = { side: 'r', type: 'r' };
b[1][3] = { side: 'r', type: 'p' }; b[1][5] = { side: 'r', type: 'p' };
b[0][0] = { side: 'r', type: 'r' };
b[0][8] = { side: 'r', type: 'r' };
const st2 = XQ.status(b, 'b');
T('困毙：将军且无子可动（同上构造）', st2.inCheck && st2.legalCount === 0);

console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
