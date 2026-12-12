/* 演示模式:网址带 ?demo 时由 game.js 加载。
 * 从首页开始自动玩:第一关(教程)→ 第二关(先算好一条能清完的顺序再一张张点)→ 结算 → 积分转盘转两次 → 我的奖品。
 * 数据只存在内存里(见 game.js 的 DEMO),不会改动真正的积分和奖品。 */
(function () {
  'use strict';
  const SS = window.SushiStack, S = SS.state;
  // 暂停 / 接管:paused 时所有等待都停在原地;stopped(我来玩)后整个演示结束
  const STOP = new Error('demo stopped');
  let paused = false, stopped = false, resumed = false;
  const gamePaused = () => modalOpen() && S.inGame && !isRulePopup();   // 游戏自己的暂停菜单开着,也算暂停
  async function sleep(ms) {
    await new Promise((r) => setTimeout(r, ms));
    while (paused || gamePaused()) {
      if (stopped) throw STOP;
      await new Promise((r) => setTimeout(r, 100));
      resumed = true;
    }
    if (stopped) throw STOP;
  }
  const $ = (q) => document.querySelector(q);
  const modalOpen = () => !$('#modal').hidden;
  const modalBtn = (i) => document.querySelectorAll('#modal .modal-actions .btn')[i];
  const CLICK_GAP = 60;   // 两次点击之间的间隔(毫秒)

  const isRulePopup = () => { const h = document.querySelector('#modal .modal-title'); return !!h && h.textContent === '积分规则'; };

  // 底部演示控制条:暂停/继续、我来玩(接管)、送 100 分
  const bar = document.createElement('div');
  bar.style.cssText = 'position:fixed;left:50%;bottom:calc(10px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:999;' +
    'display:flex;align-items:center;gap:6px;padding:5px 6px 5px 12px;border-radius:999px;background:rgba(42,35,32,.85);' +
    'color:#fff;font-size:12px;font-weight:700;white-space:nowrap;box-shadow:0 4px 14px rgba(0,0,0,.2);';
  const btnCss = 'border:0;border-radius:999px;padding:5px 10px;font:inherit;font-weight:800;cursor:pointer;';
  bar.innerHTML = '<span data-k="tag">自动演示中</span>' +
    `<button data-k="pause" style="${btnCss}background:#fff;color:#2A2320;">暂停</button>` +
    `<button data-k="take" style="${btnCss}background:#B81D23;color:#fff;">我来玩</button>` +
    `<button data-k="gift" style="${btnCss}background:#F4C542;color:#2A2320;">+100 分</button>`;
  document.body.appendChild(bar);
  const part = (k) => bar.querySelector(`[data-k="${k}"]`);
  const tag = part('tag');
  part('pause').addEventListener('click', () => {
    paused = !paused;
    part('pause').textContent = paused ? '继续' : '暂停';
    tag.textContent = paused ? '已暂停' : '自动演示中';
  });
  part('take').addEventListener('click', () => {
    stopped = true; paused = false;
    part('pause').remove(); part('take').remove();
    tag.textContent = '换你来玩啦';
    SS.toast('换你来玩啦~');
  });
  part('gift').addEventListener('click', () => {
    SS.addPoints(100);
    SS.refresh();
    SS.toast('送你 100 分!');
  });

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
    if (!modalOpen() || S.inGame === false || !isRulePopup()) { await sleep(100); return false; }
    await sleep(2200);
    press(modalBtn(0));
    await sleep(400);
    return true;
  }

  // 从当前局面算出一条能清完的点击顺序(牌堆上的牌 + 暂存区的牌 + 下方格子里已有的牌)
  // 深度优先 + 剪枝:格子快满时不放新种类
  function solve() {
    const T = S.tiles, N = T.length, CAP = S.capacity;
    const live = new Uint8Array(N), above = T.map(() => []), rem = T.map(() => 0);
    T.forEach((t, i) => { if (t.status === 'board' || t.status === 'temp') live[i] = 1; });
    for (let i = 0; i < N; i++) if (T[i].status === 'board') for (let j = 0; j < N; j++) if (i !== j && T[j].status === 'board' && SS.covers(T[j], T[i])) { rem[i]++; above[j].push(i); }
    const removed = new Uint8Array(N), seen = new Set(), moves = [];
    const slots = S.conveyor.map((id) => T[id].type);
    let nodes = 0, left = 0;
    for (let i = 0; i < N; i++) if (live[i]) left++;
    const key = () => { let s = ''; for (let i = 0; i < N; i += 6) { let v = 0; for (let k = 0; k < 6 && i + k < N; k++) v = v * 2 + removed[i + k]; s += String.fromCharCode(48 + v); } return s + '|' + slots.slice().sort().join(','); };
    function dfs(left) {
      if (left === 0) return slots.length === 0;
      if (++nodes > 400000) return false;
      const k = key(); if (seen.has(k)) return false; seen.add(k);
      const free = []; for (let i = 0; i < N; i++) if (live[i] && !removed[i] && rem[i] === 0) free.push(i);
      const inSlot = {}; slots.forEach((t) => { inSlot[t] = (inSlot[t] || 0) + 1; });
      const avail = {}; free.forEach((i) => { avail[T[i].type] = (avail[T[i].type] || 0) + 1; });
      const score = (i) => (inSlot[T[i].type] || 0) * 100 + (avail[T[i].type] || 0) * 10 + above[i].length;
      free.sort((a, b) => score(b) - score(a));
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
    return dfs(left) ? moves : null;
  }

  // 用一个底部道具:停一下让人看清,再点
  async function useProp(id) {
    await waitReady();
    await sleep(700);
    press(document.querySelector(`.prop-btn[data-prop="${id}"]`));
    await sleep(900);
    await waitReady();              // 芥末动画播完
  }
  const boardTiles = () => S.tiles.filter((t) => t.status === 'board');
  // 找到要点的那张牌:暂存区里的牌和牌堆上的牌是不同的元素
  const tileNode = (id) => (S.tiles[id].status === 'temp'
    ? document.querySelector(`.temp-tile[data-id="${id}"]`)
    : document.querySelector(`.tile[data-id="${id}"]:not(.temp-tile)`));

  // 第二关:按算好的顺序点,中间把四个道具都用一遍;每用完一个,从新局面重新算顺序
  //  加座位:一开局就用  撤回:点完第一张后撤回  加筷子:格子里有 3 张时  芥末:剩下的牌都没被压住时(打乱后照样能清完)
  async function playLevel2() {
    const used = {};
    let clicks = 0;
    await useProp('seat'); used.seat = true;
    let fails = 0;
    while (S.inGame) {
      await waitReady();
      const moves = solve();
      if (!moves && ++fails < 3) {   // 先等一下再算(可能动画还没播完)
        (window.__demoFail = window.__demoFail || []).push({ busy: S.busy, conveyor: S.conveyor.map((id) => S.tiles[id].type), cap: S.capacity,
          board: boardTiles().length, temp: S.temp.length, allFree: boardTiles().every((t) => SS.isFree(t)) });
        await sleep(800);
        continue;
      }
      if (!moves) {                 // 极少数情况算不出来:换一副牌重来
        SS.startLevel(1); await sleep(600);
        await useProp('seat'); clicks = 0; fails = 0; Object.keys(used).forEach((k) => delete used[k]); used.seat = true;
        continue;
      }
      fails = 0;
      let replan = false;
      for (const id of moves) {
        await waitReady();
        while (modalOpen() && S.inGame) await handlePopup();
        if (!S.inGame) return;
        if (resumed) { resumed = false; replan = true; break; }   // 暂停时可能自己点过牌:从当前局面重新算
        if (!used.undo && clicks === 1) { await useProp('undo'); used.undo = true; replan = true; break; }
        if (!used.chopsticks && clicks >= 20 && S.conveyor.length >= 3) { await useProp('chopsticks'); used.chopsticks = true; replan = true; break; }
        const b = boardTiles();
        if (!used.shuffle && b.length >= 3 && b.length <= 15 && b.every((t) => SS.isFree(t))) { await useProp('shuffle'); used.shuffle = true; replan = true; break; }
        press(tileNode(id));
        clicks++;
        await sleep(CLICK_GAP);
      }
      if (!replan) await sleep(300);
    }
  }
  // 第一关:按生成时的顺序一张张点完(也就是教程发光的顺序)
  async function playLevel1() {
    for (const id of S.solution.slice()) {
      await waitReady();
      while (modalOpen() && S.inGame) await handlePopup();
      if (!S.inGame) return;
      if (S.tiles[id].status !== 'board') continue;   // 暂停时自己点掉了
      press(document.querySelector(`.tile[data-id="${id}"]`));
      await sleep(CLICK_GAP);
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
    await playLevel1();
    await waitModal(); await sleep(2500);    // 第一关结算
    press(modalBtn(0));                      // 下一关
    await sleep(1800);
    await playLevel2();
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
    tag.textContent = '演示结束 · 刷新可重播';
    part('pause').remove(); part('take').remove();
  }
  window.__demoSolve = solve;   // 调试用
  run().catch((e) => { if (e !== STOP) throw e; });
})();
