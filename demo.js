/* 演示模式:网址带 ?demo 时由 game.js 加载。
 * 从首页开始自动玩:第一关(教程)→ 第二关(先算好一条能清完的顺序再一张张点)→ 结算 → 积分转盘转两次 → 我的奖品。
 * 数据只存在内存里(见 game.js 的 DEMO),不会改动真正的积分和奖品。 */
(function () {
  'use strict';
  const SS = window.SushiStack, S = SS.state;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const $ = (q) => document.querySelector(q);
  const modalOpen = () => !$('#modal').hidden;
  const modalBtn = (i) => document.querySelectorAll('#modal .modal-actions .btn')[i];
  const CLICK_GAP = 60;   // 两次点击之间的间隔(毫秒)

  // 顶部「自动演示中」小标签
  const tag = document.createElement('div');
  tag.textContent = '自动演示中';
  tag.style.cssText = 'position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:999;padding:3px 12px;border-radius:999px;' +
    'background:rgba(42,35,32,.75);color:#fff;font-size:12px;font-weight:700;pointer-events:none;';
  document.body.appendChild(tag);

  // 模拟点击一个按钮或一张牌
  function press(node) {
    if (!node) return;
    node.click();
  }
  async function waitReady() {
    for (let i = 0; i < 400 && S.busy; i++) await sleep(20);
  }
  // 中途弹出的说明窗(积分规则等):停一会儿让人看清,再点「知道了」
  async function handlePopup() {
    if (!modalOpen() || S.inGame === false) return false;
    await sleep(2200);
    press(modalBtn(0));
    await sleep(400);
    return true;
  }

  // 算出一条能把整关清完的点击顺序(深度优先 + 剪枝:槽位快满时不放新种类)
  function solve() {
    const T = S.tiles, N = T.length, CAP = S.capacity;
    const above = T.map(() => []), rem = T.map(() => 0);
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (i !== j && SS.covers(T[j], T[i])) { rem[i]++; above[j].push(i); }
    const removed = new Uint8Array(N), seen = new Set(), moves = [], slots = [];
    let nodes = 0;
    const key = () => { let s = ''; for (let i = 0; i < N; i += 6) { let v = 0; for (let k = 0; k < 6 && i + k < N; k++) v = v * 2 + removed[i + k]; s += String.fromCharCode(48 + v); } return s + '|' + slots.slice().sort().join(','); };
    function dfs(left) {
      if (left === 0) return true;
      if (++nodes > 400000) return false;
      const k = key(); if (seen.has(k)) return false; seen.add(k);
      const free = []; for (let i = 0; i < N; i++) if (!removed[i] && rem[i] === 0) free.push(i);
      const inSlot = {}; slots.forEach((t) => { inSlot[t] = (inSlot[t] || 0) + 1; });
      const avail = {}; free.forEach((i) => { avail[T[i].type] = (avail[T[i].type] || 0) + 1; });
      free.sort((a, b) => ((inSlot[T[b].type] || 0) * 100 + (avail[T[b].type] || 0) * 10 + above[b].length) -
        ((inSlot[T[a].type] || 0) * 100 + (avail[T[a].type] || 0) * 10 + above[a].length));
      for (const i of free) {
        const ty = T[i].type, s = inSlot[ty] || 0;
        if (s < 2 && slots.length + 1 >= CAP) continue;
        removed[i] = 1; above[i].forEach((j) => rem[j]--); moves.push(i);
        if (s === 2) { slots.splice(slots.indexOf(ty), 1); slots.splice(slots.indexOf(ty), 1); } else slots.push(ty);
        if (dfs(left - 1)) return true;
        if (s === 2) slots.push(ty, ty); else slots.splice(slots.lastIndexOf(ty), 1);
        removed[i] = 0; above[i].forEach((j) => rem[j]++); moves.pop();
      }
      return false;
    }
    return dfs(N) ? moves : null;
  }

  // 按顺序一张张点完
  async function playMoves(moves) {
    for (const id of moves) {
      await waitReady();
      while (modalOpen() && S.inGame) await handlePopup();
      if (!S.inGame) return;
      press(document.querySelector(`.tile[data-id="${id}"]`));
      await sleep(CLICK_GAP);
    }
  }

  async function playLevel(idx) {
    // 第二关如果一时算不出顺序,就换一副牌再算
    for (let tries = 0; tries < 5; tries++) {
      const moves = idx === 0 ? S.solution.slice() : solve();
      if (moves) { await playMoves(moves); return; }
      SS.startLevel(idx);
      await sleep(400);
    }
  }
  async function waitModal() {
    for (let i = 0; i < 300 && !modalOpen(); i++) await sleep(50);
    await sleep(300);
  }

  async function run() {
    await sleep(1800);                       // 先在首页停一下
    press($('#btnStart'));                   // 开始玩一把 → 第一关
    await sleep(1200);
    await playLevel(0);
    await waitModal(); await sleep(2500);    // 第一关结算
    press(modalBtn(0));                      // 下一关
    await sleep(1800);
    await playLevel(1);
    await waitModal(); await sleep(3000);    // 第二关结算(+100 积分)
    const wheelBtn = [...document.querySelectorAll('#modal .modal-actions .btn')].find((b) => b.textContent.includes('转盘'));
    if (!wheelBtn) return;
    press(wheelBtn);                         // 去积分转盘
    for (let k = 0; k < 2; k++) {
      await sleep(1500);
      press(modalBtn(0));                    // 转一次
      for (let i = 0; i < 200 && !document.querySelector('.wheel-result .prize-row'); i++) await sleep(50);
      await sleep(400);
    }
    await sleep(2500);
    press(modalBtn(1));                      // 我的奖品
    await sleep(500);
    tag.textContent = '演示结束 · 刷新可重新播放';
  }
  run();
})();
