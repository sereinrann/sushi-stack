/* =========================================================
 * 寿司郎消消乐 / Sushi Stack — 游戏主逻辑
 *
 * 目录
 *   1. 关卡配置(调难度改这里)
 *   2. 小工具:本地存储、多语言
 *   3. 菜品配置 + 图标(内联 SVG)
 *   4. 关卡生成(保证有解)
 *   5. 游戏状态
 *   6. 渲染:牌堆 / 下方格子 / 暂存区 / 道具栏
 *   7. 玩法:点牌、移入格子、消除、胜负
 *   8. 道具
 *   9. 弹窗:规则 / 暂停 / 结算
 *  10. 存档
 *  11. 音效(Web Audio)
 *  12. 初始化
 * ========================================================= */
(function () {
  'use strict';

  /* =========================================================
   * 1. 关卡配置 —— 调难度主要改这里
   * ---------------------------------------------------------
   * layers      : 层数(越多,被压住的牌越多)
   * tiles       : 目标张数(程序会自动修正成 3 的倍数,实际可能少几张)
   * foodTypes   : 使用几种食物图案(最多 14)
   * friendly    : 0~1,每组 3 张“同时露在外面”的概率(越高越简单;1 = 几乎一眼就能配齐)
   * friendlyEnd : (可选)拿到最后时的 friendly;比 friendly 小 = 越往后越难
   * mixGroups   : 生成时几组牌交错在一起(1 = 正常;2、3 = 明显更难)
   * area        : 牌堆铺开的范围,单位是“半张牌”。x 0~10 = 6 列,y 0~10 = 6 行
   * perGroup    : 每消除一组(3 张)得几分(第一关不计分)
   * clearBonus  : 全部清完再加几分
   * introKey    : 开局时顶部的提示语(文案在 i18n.js)
   * 关卡没有名字,界面上显示「第一关」「第二关」……
   * ========================================================= */
  const LEVELS = [
    {   // 第一关(第一次玩会有教程):只有两层,每组三张一开始就都露在外面
      introKey: 'tutorial',
      layers: 2, tiles: 30, foodTypes: 6, friendly: 1, mixGroups: 1,
      area: { minX: 0, maxX: 10, minY: 2, maxY: 8 }
    },
    {   // 第二关:特别难。8 层、210 张、14 种菜全上,三组牌交错;
        // 开头还算顺手(friendly 0.3),越往后越难(拿到最后降到 0)
      introKey: 'level2Intro',
      layers: 8, tiles: 210, foodTypes: 14, friendly: 0.3, friendlyEnd: 0, mixGroups: 3,
      area: { minX: 0, maxX: 10, minY: 0, maxY: 10 },
      // 积分:每消除一组 3 张得 1 分(一共 70 组),全部清完再加 30 分 → 清完正好 100 分 = 抽两次;
      // 满 50 分要消掉 50 组(七成多),越往后牌越难配
      perGroup: 1, clearBonus: 30
    }
  ];

  /* ---------------------------------------------------------
   * 五种盘子(只是外观,不影响消除:三张同款菜品就消除)
   * id / 中文名 / 英文名 / 颜色 color —— 先用占位值,之后按寿司郎真实盘色替换
   * --------------------------------------------------------- */
  const PLATES = [
    { id: 'plate1', zh: '红盘', en: 'Red plate',    color: '#E60012' },
    { id: 'plate2', zh: '银盘', en: 'Silver plate', color: '#C0C4C8' },
    { id: 'plate3', zh: '金盘', en: 'Gold plate',   color: '#E3B23C' },
    { id: 'plate4', zh: '黑盘', en: 'Black plate',  color: '#2B2B2B' },
    { id: 'plate5', zh: '蓝盘', en: 'Blue plate',   color: '#4A90D9' }   // 名字和颜色待定
  ];
  const PLATE_BY_ID = {};
  PLATES.forEach((p) => { PLATE_BY_ID[p.id] = p; });

  const BASE_CAPACITY = 7;           // 下方格子数(「加一个座位」后 +1)
  const TILE_W = 56, TILE_H = 64;    // 牌面尺寸(px)
  const HALF_W = TILE_W / 2, HALF_H = TILE_H / 2;
  const ANIM = { fly: 220, eat: 300, sweep: 600, flip: 300, wheel: 3200 };  // 动画时长(ms):移动、消除、芥末扫过、翻牌、转盘
  const TILE_SCALE = 0.85;           // 牌整体缩放(在“刚好放得下”的基础上再缩小 15%)

  // 每层牌的错位方式(单位:半张牌),让上下层交错露出一部分
  const LAYER_OFFSETS = [[0, 0], [1, 1], [1, 0], [0, 1]];

  /* =========================================================
   * 2. 小工具
   * ========================================================= */
  const $ = (sel) => document.querySelector(sel);

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
  const randPick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  // 本地存储:所有读写都包在 try/catch 里(隐私模式等情况下可能报错)
  const STORAGE_KEYS = {
    save: 'sushiStack.save.v1', lang: 'sushiStack.lang', mute: 'sushiStack.mute', best: 'sushiStack.best',
    points: 'sushiStack.points.v1', progress: 'sushiStack.progress.v1', prizes: 'sushiStack.prizes.v1'
  };
  // 演示模式(网址带 ?demo):自动从头玩一遍;数据只存在内存里,不动顾客手机上真正的积分和奖品
  const DEMO = /[?&]demo\b/.test(location.search);
  const memStore = new Map();
  const Store = DEMO ? {
    get(k) { return memStore.has(k) ? memStore.get(k) : null; },
    set(k, v) { memStore.set(k, String(v)); return true; },
    remove(k) { memStore.delete(k); }
  } : {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } },
    remove(k) { try { localStorage.removeItem(k); } catch (e) { /* 忽略 */ } }
  };

  // 积分 / 关卡进度:都存在本机,读写都经过上面的 Store(已经包了 try/catch)
  function readJSON(key) {
    try { const v = JSON.parse(Store.get(key)); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; }
  }
  function readList(key) {
    try { const v = JSON.parse(Store.get(key)); return Array.isArray(v) ? v.filter((x) => x && x.k) : []; } catch (e) { return []; }
  }
  const Profile = {
    points: Math.max(0, parseInt(Store.get(STORAGE_KEYS.points), 10) || 0),   // 现有积分
    progress: readJSON(STORAGE_KEYS.progress),        // { unlocked: 已解锁几关, cleared: [第几关通关过] }
    prizes: readList(STORAGE_KEYS.prizes),            // 抽到的奖品记录:[{ k: 'sushi' 或玩具 id, t: 时间戳, r: 是否已兑换 }]
    save() {
      Store.set(STORAGE_KEYS.points, String(this.points));
      Store.set(STORAGE_KEYS.progress, JSON.stringify(this.progress));
      Store.set(STORAGE_KEYS.prizes, JSON.stringify(this.prizes));
    }
  };
  // 读出来的数据不完整时补上默认值(第一次玩:只解锁第一关)
  Profile.progress.unlocked = Math.min(LEVELS.length, Math.max(1, parseInt(Profile.progress.unlocked, 10) || 1));
  if (!Array.isArray(Profile.progress.cleared)) Profile.progress.cleared = [];

  // 多语言:t('key', {n: 1}) 取当前语言文案
  let lang = Store.get(STORAGE_KEYS.lang) === 'en' ? 'en' : 'zh';
  function t(key, vars) {
    let s = window.I18N[lang][key];
    if (s == null) s = window.I18N.zh[key];
    if (s == null) return key;
    if (typeof s === 'string' && vars) {
      s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? vars[k] : m));
    }
    return s;
  }
  // 关卡标题:中文「第一关」,英文「Stage 1」
  const CN_NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
  const levelTitle = (i) => t('levelTitle', { n: lang === 'zh' ? CN_NUM[i] : i + 1 });
  const escapeHTML = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* =========================================================
   * 3. 菜品配置 + 图标(全部内联 SVG 原创绘制)
   * ---------------------------------------------------------
   * 统一规则(之后按寿司郎真实菜单替换时请沿用):
   *  · 画布 64×64,主体尽量占满约 52px 宽或高,放进盘子后占盘子直径 75%
   *  · 视角:寿司 = 斜 45° 侧前方(看得到料和米饭);碗、杯 = 正侧面;卷物 = 横截面
   *  · 描边统一 #5A3A2A(在牌上约 2px),不用纯黑
   *  · 每个图标都有同一套五官(face())和一个白色高光点(hl())
   *  · 米饭统一用 RICE(白色椭圆 + 浅灰描边),只在寿司类底部露出
   * FOODS 每项:id、中文名 zh、英文名 en、主色 color、牌面底色 bg(每道菜一种,方便区分)、图案 svg、盘子 plate
   * ========================================================= */
  const D = '#5A3A2A';                                   // 统一描边色
  const SW = 3.5;                                        // 统一描边粗细(画布单位,约 2px)
  const RICE = '<ellipse cx="32" cy="46" rx="24" ry="10.5" fill="#FFFFFF" stroke="#C8C8C8" stroke-width="3"/>';
  // 五官:两颗黑点眼 + 小弧线嘴 + 浅粉腮红;所有图标大小一致。
  // onDark = true 时(深色主体上)眼睛加白边、嘴改白色,保证看得见
  const face = (cx, cy, onDark) =>
    `<g stroke="none">` +
    `<ellipse cx="${cx - 10.5}" cy="${cy + 3.2}" rx="2.8" ry="1.7" fill="#FF9EB5"/>` +
    `<ellipse cx="${cx + 10.5}" cy="${cy + 3.2}" rx="2.8" ry="1.7" fill="#FF9EB5"/>` +
    `<circle cx="${cx - 6}" cy="${cy}" r="2.4" fill="#2A1A12"${onDark ? ' stroke="#fff" stroke-width="1.2"' : ''}/>` +
    `<circle cx="${cx + 6}" cy="${cy}" r="2.4" fill="#2A1A12"${onDark ? ' stroke="#fff" stroke-width="1.2"' : ''}/>` +
    `</g><path d="M${cx - 2.6} ${cy + 2.8} q2.6 2.6 5.2 0" fill="none" stroke="${onDark ? '#fff' : '#2A1A12'}" stroke-width="1.8"/>`;
  // 白色高光点
  const hl = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r || 2}" fill="#fff" stroke="none" opacity=".95"/>`;
  // 寿司的“料”:中间拱起、两端下垂盖住米饭,下沿内凹露出米饭
  const NETA = 'M5 44 C5 30 15 22 32 22 C49 22 59 30 59 44 C59 48.5 55 48.5 52.5 45.5 C46 40.5 18 40.5 11.5 45.5 C9 48.5 5 48.5 5 44Z';

  const FOODS = [
    { id: 'salmon', zh: '三文鱼', en: 'Salmon', color: '#FF8A4C', plate: 'plate3', bg: '#BFDCFA',
      svg: RICE + `<path d="${NETA}" fill="#FF8A4C"/>` +
        '<path d="M19 27 L15 41 M34 23.5 L30 40 M49 27 L45 41" stroke="#FFE3D3" stroke-width="3.2" fill="none"/>' +
        `<path d="${NETA}" fill="none"/>` + hl(13, 33) + face(32, 32) },

    { id: 'tuna', zh: '金枪鱼', en: 'Tuna', color: '#B3262E', plate: 'plate2', bg: '#B5EADA',
      svg: RICE + `<path d="${NETA}" fill="#B3262E"/>` +
        '<path d="M12 35 C15 29 21 26 28 25.5" stroke="#E0505A" stroke-width="3.2" fill="none"/>' +
        hl(45, 27) + face(32, 33, true) },

    { id: 'shrimp', zh: '甜虾', en: 'Sweet Shrimp', color: '#FF9EB5', plate: 'plate3', bg: '#DAF2A6',
      svg: RICE +
        '<path d="M44 38 L56 14 L55 27 L63 22 Z" fill="#E8505B"/>' +                       // 翘起的分叉尾巴
        '<path d="M4 44 C4 31 13 23 28 23 C41 23 50 29 51 40 C51 46 48 47.5 45.5 45 C39 40.5 17 40.5 10.5 45.5 C8 48.5 4 48.5 4 44Z" fill="#FF9EB5"/>' +
        '<path d="M15 28 C13 33 13 38 14 42 M41 27 C39 32 39 37 40 41" stroke="#fff" stroke-width="3.2" fill="none"/>' +
        hl(22, 27) + face(28, 33) },

    // 鳗鱼:和其他寿司同样的拱形料,照烧色 + 酱汁光泽 + 烤痕 + 白芝麻
    { id: 'eel', zh: '鳗鱼', en: 'Eel', color: '#A65F2E', plate: 'plate2', bg: '#B6E4F0',
      svg: RICE + `<path d="${NETA}" fill="#A65F2E"/>` +
        '<path d="M13 31 C19 26.5 27 25 35 25 C41 25 46 26 50 28" stroke="#D9894A" stroke-width="3" fill="none"/>' +   // 酱汁光泽
        '<path d="M10 40 l4 -5 M15 42 l3 -4 M46 37 l4 4.5 M50 34 l4 4.5" stroke="#6B3416" stroke-width="2.2" fill="none"/>' +  // 烤痕
        '<g fill="#FFF6E0" stroke="none"><ellipse cx="21" cy="27.5" rx="1.7" ry="1" transform="rotate(-20 21 27.5)"/>' +
        '<ellipse cx="43" cy="27" rx="1.7" ry="1" transform="rotate(15 43 27)"/><ellipse cx="31" cy="25.6" rx="1.7" ry="1"/>' +
        '<ellipse cx="13" cy="35" rx="1.7" ry="1" transform="rotate(-40 13 35)"/><ellipse cx="51.5" cy="31.5" rx="1.7" ry="1" transform="rotate(35 51.5 31.5)"/></g>' +  // 白芝麻
        hl(16, 30.5) + face(32, 34) },

    { id: 'tamago', zh: '玉子烧', en: 'Tamago', color: '#FFD23F', plate: 'plate1', bg: '#E2C8FA',
      svg: RICE +
        '<rect x="7" y="17" width="50" height="28" rx="6" fill="#FFD23F"/>' +
        '<path d="M8 23 H56" stroke="#F0B91E" stroke-width="2.5" fill="none"/>' +
        '<rect x="28" y="13" width="8" height="42" rx="1.5" fill="#1E1E1E"/>' +              // 海苔带
        hl(13, 28) + face(32, 32, true) },

    { id: 'ikura', zh: '三文鱼籽军舰', en: 'Ikura Gunkan', color: '#FF5A1F', plate: 'plate2', bg: '#F7F29A',
      svg: '<path d="M11 27 V49 C11 57.5 53 57.5 53 49 V27Z" fill="#2E3B2E"/>' +
        '<ellipse cx="32" cy="27" rx="21" ry="7" fill="#3E4E3E"/>' +
        [[19, 24], [27, 21], [37, 21], [45, 24], [23, 28.5], [32, 26.5], [41, 28.5]].map(([x, y]) =>
          `<circle cx="${x}" cy="${y}" r="4.6" fill="#FF5A1F" stroke-width="2"/>` + hl(x - 1.5, y - 1.5, 1.2)).join('') +
        hl(16, 38) + face(32, 42, true) },

    { id: 'avocado', zh: '牛油果卷', en: 'Avocado Roll', color: '#7CB342', plate: 'plate3', bg: '#E8E4DA',
      svg: '<circle cx="32" cy="33" r="25" fill="#1F2A1F"/>' +                            // 外圈海苔
        '<circle cx="32" cy="33" r="20" fill="#FFFFFF" stroke="#C8C8C8" stroke-width="2"/>' +  // 白米
        '<ellipse cx="32" cy="35" rx="13" ry="10" fill="#7CB342" stroke-width="2.5"/>' +     // 牛油果
        '<path d="M37 21 L46 24 L43 31 L35 28Z" fill="#FF8A4C" stroke-width="2.5"/>' +       // 一小块三文鱼
        hl(17, 21) + face(32, 35) },

    { id: 'inari', zh: '稻荷寿司', en: 'Inari', color: '#D9A35B', plate: 'plate1', bg: '#CDCBFA',
      svg: '<ellipse cx="32" cy="17" rx="16" ry="5.5" fill="#FFFFFF" stroke="#C8C8C8" stroke-width="2.5"/>' +  // 袋口露出的米饭
        '<path d="M16 17 C21 21.5 43 21.5 48 17 C54 25 59 37 58 47 C57 54 50 56 32 56 C14 56 7 54 6 47 C5 37 10 25 16 17Z" fill="#D9A35B"/>' +  // 圆鼓鼓的豆皮袋
        '<path d="M11 45 L16 39 M48 39 L53 45 M14 30 L18 26 M46 26 L50 30" stroke="#A8732F" stroke-width="2.2" fill="none"/>' +
        hl(22, 27) + face(32, 40) },

    { id: 'udon', zh: '乌冬面', en: 'Udon', color: '#3D6BB3', plate: 'plate1', bg: '#FFE6A8',
      svg: '<path d="M9 30 C11 19 53 19 55 30Z" fill="#FFFFFF"/>' +                           // 面
        '<path d="M15 28 C19 23 23 28 27 24 M30 27 C34 22 38 27 42 23" stroke="#C9B58A" stroke-width="1.8" fill="none"/>' +
        '<circle cx="20" cy="24" r="2.4" fill="#5BB84A" stroke-width="1.6"/><circle cx="33" cy="22" r="2.4" fill="#5BB84A" stroke-width="1.6"/>' +
        '<circle cx="45" cy="21" r="5" fill="#FFFFFF" stroke-width="2"/>' +                    // 鱼板
        '<path d="M45 21 m-1.8 0 a1.8 1.8 0 1 1 1.8 1.8 a3.3 3.3 0 1 1 -3.3 -3.3" stroke="#FF7FA0" stroke-width="1.6" fill="none"/>' +
        '<path d="M5 30 H59 C59 46 48 56 32 56 C16 56 5 46 5 30Z" fill="#F4F8FF"/>' +          // 瓷碗
        '<path d="M5.5 30 H58.5 C58.4 32.5 58 34.5 57.4 36.5 H6.6 C6 34.5 5.6 32.5 5.5 30Z" fill="#3D6BB3" stroke-width="2.5"/>' +
        '<g fill="#fff" stroke="none"><circle cx="13" cy="33.3" r="1.2"/><circle cx="22.5" cy="33.3" r="1.2"/><circle cx="32" cy="33.3" r="1.2"/><circle cx="41.5" cy="33.3" r="1.2"/><circle cx="51" cy="33.3" r="1.2"/></g>' +
        hl(12, 41) + face(32, 45) },

    { id: 'chawanmushi', zh: '茶碗蒸', en: 'Chawanmushi', color: '#B23A2B', plate: 'plate4', bg: '#B8E8B8',
      svg: '<path d="M13 36 H51 L48 51 C47.4 54.5 45 56 41.5 56 H22.5 C19 56 16.6 54.5 16 51Z" fill="#B23A2B"/>' +   // 朱红杯身
        '<path d="M9 34 C9 21 55 21 55 34Z" fill="#F3E2B8"/>' +                                 // 米黄杯盖
        '<rect x="7" y="32" width="50" height="5.5" rx="2.75" fill="#F3E2B8"/>' +
        '<circle cx="32" cy="18.5" r="4.5" fill="#F3E2B8"/>' +                                  // 小圆钮
        hl(19, 28) + face(32, 45, true) },

    { id: 'karaage', zh: '炸鸡块', en: 'Karaage', color: '#E8A33D', plate: 'plate4', bg: '#F4C6EE',
      svg: '<path d="M7 31 C4 23 11 16 18 19 C23 14 32 17 31 25 C34 31 27 37 20 35 C13 38 8 36 7 31Z" fill="#D98F2B"/>' +     // 后面两块
        '<path d="M32 24 C32 16 41 13 46 18 C53 17 57 25 53 31 C55 37 47 40 42 37 C35 39 31 33 32 24Z" fill="#D98F2B"/>' +
        '<path d="M12 45 C9 37 17 31 24 33 C30 28 41 29 43 35 C50 36 52 46 46 50 C44 56 33 57 28 54 C21 57 12 53 12 45Z" fill="#E8A33D"/>' +  // 前面一块
        '<path d="M14 24 l2 2 M45 22 l-2 2 M19 49 l2 -2" stroke="#A8641C" stroke-width="2" fill="none"/>' +
        '<path d="M45 57 L58 33 C65 40 65 51 57 56 C53 58.5 49 58.5 45 57Z" fill="#FFE45C"/>' +   // 旁边的柠檬角
        '<path d="M49 55 L57.5 39.5 M53 56 L59 44" stroke="#E0C23A" stroke-width="1.6" fill="none"/>' +
        hl(20, 37) + face(30, 43) },

    { id: 'pudding', zh: '布丁', en: 'Pudding', color: '#FFE08A', plate: 'plate4', bg: '#FFC4C4',
      svg: '<path d="M20 12 H44 C46 12 47 13 47.5 15 L54.5 50 C55 53 53.5 55 50.5 55 H13.5 C10.5 55 9 53 9.5 50 L16.5 15 C17 13 18 12 20 12Z" fill="#FFE08A"/>' +
        '<path d="M20 12 H44 C46 12 47 13 47.5 15 L49.2 23.5 C47.5 26 45.5 25 44.5 28 C43.5 34 39.5 34 39.5 28 C38 25 35 27 32 26 C29 25 27 28 26 31 C25 36 21 36 21.5 30 C21 26 17.5 27 15.3 24.5 L16.5 15 C17 13 18 12 20 12Z" fill="#7A3E12"/>' +
        hl(22, 18) + face(32, 41) },

    { id: 'matcha', zh: '抹茶冰淇淋', en: 'Matcha Ice Cream', color: '#8BC34A', plate: 'plate5', bg: '#FFD3E6',
      svg: '<path d="M19 33 H45 L33.2 60 C32.7 61.2 31.3 61.2 30.8 60Z" fill="#E2B270"/>' +
        '<path d="M24 36 L36 50 M31 35 L40 44 M40 36 L28 50 M33 35 L24 45" stroke="#B8864A" stroke-width="1.8" fill="none"/>' +
        '<path d="M15 27 C13 15 22 7 32 7 C42 7 51 15 49 27 C47 32 43 29 41 32 C38 35 35 31 32 34 C29 31 26 35 23 32 C21 29 17 32 15 27Z" fill="#8BC34A"/>' +
        hl(22, 13) + face(32, 20) },

    // 铜锣烧:稍微俯视的两片饼,中间露出一圈红豆馅;上面那片中间烤得深、边缘浅
    { id: 'dorayaki', zh: '铜锣烧', en: 'Dorayaki', color: '#A8602B', plate: 'plate5', bg: '#FFDCC2',
      svg: '<ellipse cx="32" cy="40" rx="26" ry="15" fill="#E2A55E"/>' +                         // 下面那片饼
        '<ellipse cx="32" cy="36.5" rx="25.5" ry="15" fill="#6B2A1E" stroke-width="2.5"/>' +      // 红豆馅
        '<ellipse cx="32" cy="32" rx="26" ry="16" fill="#EDB772"/>' +                           // 上面那片:浅色饼边
        '<ellipse cx="32" cy="31" rx="21.5" ry="12.5" fill="#C47E3E" stroke="none"/>' +
        '<ellipse cx="32" cy="30.5" rx="18" ry="10" fill="#A8602B" stroke="none"/>' +          // 烤得深的中间
        hl(19, 25) + face(32, 31) }
  ];
  const FOOD_BY_ID = {};
  FOODS.forEach((f) => { FOOD_BY_ID[f.id] = f; });
  const FOOD_IDS = FOODS.map((f) => f.id);

  // 食物图标(单独的 SVG,64×64 画布)
  const foodSVG = (type) =>
    `<svg viewBox="0 0 64 64" aria-hidden="true"><g stroke="${D}" stroke-width="${SW}" stroke-linejoin="round" stroke-linecap="round">${FOOD_BY_ID[type].svg}</g></svg>`;

  // 小号的牌(下方格子 / 暂存区 / 结算页图鉴):里面是一张原尺寸的牌,用 CSS 的 --s 等比例缩小,
  // 所以和牌堆里的样子完全一样
  const miniTileHTML = (type, cls, id) =>
    `<div class="mini ${cls}"${id != null ? ` data-id="${id}"` : ''}><div class="mini-in">${faceHTML(type)}</div></div>`;

  // 牌面 HTML:浅色牌身 + 食物图标(牌上不画盘子圈)
  // 牌面底色:每道菜各有一种浅色(FOODS 里的 bg),一眼就能分清
  const faceHTML = (type) =>
    `<div class="face" style="background:${FOOD_BY_ID[type].bg}">${foodSVG(type).replace('<svg ', '<svg class="food" ')}</div>`;

  const plateOf = (type) => PLATE_BY_ID[FOOD_BY_ID[type].plate];
  const plateName = (pl) => (lang === 'zh' ? pl.zh : pl.en);
  const foodName = (type) => (lang === 'zh' ? FOOD_BY_ID[type].zh : FOOD_BY_ID[type].en);
  const dotHTML = (pl) => `<i class="dot" style="background:${pl.color}"></i>`;

  // 道具图标:细线条风格(墨色 1.6px 线 + 一点朱红),筷子、茶杯、芥末小团、空盘子
  const PI = (inner) => `<svg viewBox="0 0 32 32" fill="none" stroke="#222222" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
  const PROP_ICONS = {
    chopsticks: PI('<path d="M7 27 L23 5"/><path d="M11.5 28 L27 8"/><path d="M20.5 8.5 L24 11" stroke="#B81D23"/>'),
    undo: PI('<path d="M7 13 H23 V19 C23 24 19.5 27 15 27 C10.5 27 7 24 7 19Z"/><path d="M23 15 C28 15 28 22 23 22"/><path d="M12.5 9 C12.5 7.5 14 7.2 14 5.5 M18 9 C18 7.5 19.5 7.2 19.5 5.5" stroke="#B81D23"/>'),
    shuffle: PI('<path d="M8 22 C5 17 9.5 11 14 12.5 C15 7 22.5 7 24 12.5 C28.5 13.5 28.5 21.5 23.5 23 C21 26.5 11.5 26.5 8 22Z"/><path d="M13 18 l1.5 1.5 M18.5 15.5 l1 2 M17 21 l1.8 .8" stroke="#B81D23"/>'),
    seat: PI('<ellipse cx="16" cy="17" rx="12" ry="7"/><ellipse cx="16" cy="16" rx="7.5" ry="3.8" stroke="#B81D23"/><path d="M16 5 V9 M14 7 H18"/>')
  };

  /* ---------------------------------------------------------
   * 积分转盘:每转一次花 50 积分,8 格概率相同。
   * 奖品是实物:转到以后把页面给店员看,找店员兑换:
   *   'sushi' = 随机寿司(不指定种类,店员给);其余是 4 种小玩具(都不画角色)
   * --------------------------------------------------------- */
  const WHEEL_COST = 50;
  const TOYS = [
    { id: 'capsule',     // 扭蛋小玩具:上半红色、下半透明,里面装着一个小东西
      svg: '<path d="M10 34 A22 22 0 0 0 54 34 Z" fill="#EAF3FA"/>' +
        '<ellipse cx="32" cy="43" rx="9" ry="5" fill="#FF9F7A" stroke-width="2.5"/>' +
        '<path d="M10 34 A22 22 0 0 1 54 34 Z" fill="#E8463C"/>' +
        '<path d="M8 34 H56"/>' +
        '<path d="M19 26 Q23 20 30 18.5" stroke="#FFFFFF" stroke-width="3"/>' },
    { id: 'keychain',    // 寿司钥匙扣:钥匙圈 + 小链子 + 三文鱼寿司挂件
      svg: '<circle cx="19" cy="15" r="8"/>' +
        '<path d="M25 21 L29 25"/>' +
        '<circle cx="31.5" cy="27.5" r="2.6" stroke-width="2.4"/>' +
        '<g transform="rotate(-18 40 45)">' +
        '<rect x="24" y="41" width="32" height="14" rx="7" fill="#FFFFFF"/>' +
        '<path d="M22 43 C26 33 50 32 58 40 C55 45 28 47 22 43 Z" fill="#FF9466"/>' +
        '<path d="M33 38 l3.5 6 M41 36.5 l3.5 6.5 M49 37 l3 6" stroke="#FFE3D3" stroke-width="2.2"/></g>' },
    { id: 'rest',        // 小鱼筷架:一条小鱼,上面横放一双筷子
      svg: '<path d="M10 45 C16 35 36 34 44 43 C36 52 16 53 10 45 Z" fill="#8FCFE6"/>' +
        '<path d="M43 43 L55 36 L55 51 Z" fill="#8FCFE6"/>' +
        '<circle cx="18" cy="43" r="2" fill="#5A3A2A" stroke="none"/>' +
        '<path d="M8 32 L58 23" stroke-width="7"/><path d="M8 32 L58 23" stroke="#D9A066" stroke-width="3"/>' +
        '<path d="M8 39 L58 30" stroke-width="7"/><path d="M8 39 L58 30" stroke="#D9A066" stroke-width="3"/>' },
    { id: 'eraser',      // 寿司橡皮擦:玉子寿司造型的小橡皮,旁边一支铅笔
      svg: '<path d="M12 54 L38 16" stroke-width="9"/><path d="M12 54 L38 16" stroke="#FFC94D" stroke-width="5"/>' +
        '<path d="M38 16 L43 9"/>' +
        '<rect x="26" y="36" width="30" height="18" rx="6" fill="#FFFFFF"/>' +
        '<rect x="24" y="30" width="34" height="10" rx="4" fill="#FFD84D"/>' +
        '<path d="M41 29 V41" stroke-width="5"/>' }
  ];
  const TOY_BY_ID = {};
  TOYS.forEach((ty) => { TOY_BY_ID[ty.id] = ty; });
  const WHEEL = ['sushi', 'capsule', 'sushi', 'keychain', 'sushi', 'rest', 'sushi', 'eraser'];   // 从正上方顺时针
  const toySVG = (id) =>
    `<svg viewBox="0 0 64 64" aria-hidden="true"><g stroke="${D}" stroke-width="${SW}" stroke-linejoin="round" stroke-linecap="round" fill="none">${TOY_BY_ID[id].svg}</g></svg>`;

  // 道具列表(顺序 = 道具栏从左到右)
  const PROPS = ['chopsticks', 'undo', 'shuffle', 'seat'];

  // 图片缺失时的替身图(目前没有:Logo 文件缺失时显示虚线占位框)
  const STAND_INS = {};

  /* =========================================================
   * 4. 关卡生成 —— 保证有解
   * ---------------------------------------------------------
   * 思路:
   *  ① 先摆好所有牌的位置(只有位置,没有图案)
   *  ② 模拟“从上往下拿牌”:每次随机拿一张当前没被压住的牌,得到一个可行的拿取顺序
   *  ③ 按这个拿取顺序,每 3 张分成一组、组内同图案(mixGroups>1 时几组在小范围内交错)
   *  这样只要按②的顺序拿,下方格子里最多同时有几张牌,一定能全部消除。
   * ========================================================= */

  // 牌 a 是否压住牌 b(a 在上层,且两张牌有重叠)
  function covers(a, b) {
    return a.layer > b.layer && Math.abs(a.x - b.x) < 2 && Math.abs(a.y - b.y) < 2;
  }

  // ① 摆位置:每层按错位网格取候选点,左右对称地随机挑选
  function buildSlots(cfg) {
    const { minX, maxX, minY, maxY } = cfg.area;
    const mirror = minX + maxX;
    const layerCands = [];
    for (let L = 0; L < cfg.layers; L++) {
      const [ox, oy] = LAYER_OFFSETS[L % LAYER_OFFSETS.length];
      const cands = [];
      for (let y = minY; y <= maxY; y++) {
        if ((y - minY) % 2 !== oy) continue;
        for (let x = minX; x <= maxX; x++) {
          if ((x - minX) % 2 !== ox) continue;
          cands.push({ x, y, layer: L });
        }
      }
      layerCands.push(cands);
    }
    const capTotal = layerCands.reduce((s, c) => s + c.length, 0);
    const ratio = Math.min(1, cfg.tiles / capTotal);

    const slots = [];
    layerCands.forEach((cands) => {
      const quota = Math.round(cands.length * ratio);
      // 按左右镜像分组,保证图形对称好看
      const groups = new Map();
      cands.forEach((p) => {
        const key = Math.min(p.x, mirror - p.x) + ',' + p.y;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(p);
      });
      let count = 0;
      const leftovers = [];
      shuffle([...groups.values()]).forEach((g) => {
        if (count + g.length <= quota) { slots.push(...g); count += g.length; }
        else leftovers.push(...g);
      });
      // 对称凑不满时,用单张补齐
      shuffle(leftovers).forEach((p) => { if (count < quota) { slots.push(p); count++; } });
    });

    // 总数修正为 3 的倍数:从最底层随机去掉几张(去掉底层牌不影响别的牌)
    while (slots.length % 3 !== 0 || slots.length > cfg.tiles) {
      const minLayer = Math.min(...slots.map((s) => s.layer));
      const bottom = slots.map((s, i) => (s.layer === minLayer ? i : -1)).filter((i) => i >= 0);
      slots.splice(randPick(bottom), 1);
    }
    return slots;
  }

  // ② 模拟拿牌,得到一个可行的拿取顺序(slot 下标数组)
  //    friendly:每组 3 张“同时露在外面”的概率。
  //    同时露出 = 玩家一眼就能看到完整的三张,越高越简单。
  function findRemovalOrder(slots, friendly) {
    const alive = slots.map(() => true);
    const order = [];
    const freeList = () => {
      const free = [];
      for (let i = 0; i < slots.length; i++) {
        if (!alive[i]) continue;
        let blocked = false;
        for (let j = 0; j < slots.length; j++) {
          if (alive[j] && covers(slots[j], slots[i])) { blocked = true; break; }
        }
        if (!blocked) free.push(i);
      }
      return free;
    };
    while (order.length < slots.length) {
      const free = freeList();
      // friendly 可以是 [开头, 结尾]:按拿到第几张在两者之间渐变
      const f = Array.isArray(friendly) ? friendly[0] + (friendly[1] - friendly[0]) * order.length / slots.length : friendly;
      if (free.length >= 3 && Math.random() < f) {
        // 一次从当前露出的牌里挑 3 张作为一组
        shuffle(free).slice(0, 3).forEach((i) => { alive[i] = false; order.push(i); });
      } else {
        // 一张一张随机拿(这一组的牌可能要拿走上层后才露出来)
        for (let k = 0; k < 3; k++) {
          const f = k === 0 ? free : freeList();
          const pick = randPick(f);
          alive[pick] = false;
          order.push(pick);
        }
      }
    }
    return order;
  }

  // ③ 按拿取顺序分配图案
  function generateLevel(cfg) {
    const slots = buildSlots(cfg);
    const order = findRemovalOrder(slots, cfg.friendlyEnd != null ? [cfg.friendly, cfg.friendlyEnd] : cfg.friendly);

    // 本关使用的图案
    const pool = shuffle(FOOD_IDS.slice()).slice(0, Math.min(cfg.foodTypes, FOOD_IDS.length));

    // 每组(3 张)的图案:轮流使用,保证每种图案都会出现,再打乱组的先后
    const groupCount = slots.length / 3;
    const groupTypes = [];
    for (let g = 0; g < groupCount; g++) groupTypes.push(pool[g % pool.length]);
    shuffle(groupTypes);

    // 把每组 3 张展开成序列;mixGroups 组为一段,在段内打乱,增加一点难度
    const seq = [];
    for (let g = 0; g < groupCount; g += cfg.mixGroups) {
      const chunk = [];
      for (let k = 0; k < cfg.mixGroups && g + k < groupCount; k++) {
        const ty = groupTypes[g + k];
        chunk.push(ty, ty, ty);
      }
      seq.push(...shuffle(chunk));
    }
    order.forEach((slotIdx, k) => { slots[slotIdx].type = seq[k]; });

    const tiles = slots.map((s, i) => ({ id: i, type: s.type, x: s.x, y: s.y, layer: s.layer, status: 'board' }));
    return { tiles, solution: order };   // solution:一个保证能通关的拿牌顺序(方便调试)
  }

  /* =========================================================
   * 5. 游戏状态
   * tile.status:'board' 在牌堆 / 'slot' 在下方格子 / 'temp' 在暂存区 / 'gone' 已吃掉
   * ========================================================= */
  const S = {
    levelIndex: 0,
    tiles: [],
    solution: [],
    conveyor: [],        // 下方格子里的牌 id(按显示顺序;名字沿用最早的“传送带”,改名会让旧存档读不出来)
    temp: [],            // 暂存区的牌 id
    capacity: BASE_CAPACITY,
    used: {},            // 本关道具是否已用
    eaten: {},           // 本关每种图案吃掉的张数
    history: [],         // 撤回用的快照
    busy: false,         // 动画进行中,暂时不接受点击
    stuck: false,        // 下方格子已满
    inGame: false,
    bounds: null,
    modal: null          // 当前弹窗的构建函数(切换语言时重新渲染)
  };

  /* =========================================================
   * 6. 渲染
   * ========================================================= */
  const el = {};
  const tileEls = new Map();    // 牌堆里每张牌的 DOM

  function showScreen(name) {
    el.screenStart.classList.toggle('is-active', name === 'start');
    el.screenGame.classList.toggle('is-active', name === 'game');
    el.app.classList.toggle('in-game', name === 'game');   // 游戏页:右上角按钮变深色
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', name === 'game' ? '#FFFFFF' : '#B81D23');
  }

  function computeBounds() {
    const xs = S.tiles.map((tl) => tl.x), ys = S.tiles.map((tl) => tl.y);
    const b = { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
    b.w = (b.maxX - b.minX + 2) * HALF_W;
    b.h = (b.maxY - b.minY + 2) * HALF_H + 4;
    S.bounds = b;
    el.board.style.width = b.w + 'px';
    el.board.style.height = b.h + 'px';
  }

  // 让牌堆按比例缩放,刚好放进可用区域
  function fitBoard() {
    if (!S.bounds) return;
    const w = el.boardWrap.clientWidth, h = el.boardWrap.clientHeight - 6;
    if (w <= 0 || h <= 0) return;
    // TILE_SCALE:牌整体缩小约 15%,牌堆不显得挤
    const scale = Math.min(w / S.bounds.w, h / S.bounds.h, 1.3) * TILE_SCALE;
    el.board.style.transform = `translate(-50%, -50%) scale(${scale})`;
  }

  // 牌是否可点(没有被任何还在牌堆里的上层牌压住)
  function isFree(tile) {
    if (tile.status !== 'board') return false;
    for (const o of S.tiles) {
      if (o.status === 'board' && covers(o, tile)) return false;
    }
    return true;
  }

  function makeTileEl(tile) {
    const d = document.createElement('div');
    d.className = 'tile';
    d.dataset.id = tile.id;
    d.style.left = (tile.x - S.bounds.minX) * HALF_W + 'px';
    d.style.top = (tile.y - S.bounds.minY) * HALF_H + 'px';
    d.style.zIndex = tile.layer * 10 + 1;
    d.innerHTML = faceHTML(tile.type);
    return d;
  }

  // 整个牌堆重建(开局 / 打乱 / 撤回 / 切换语言时)
  function buildBoard() {
    el.board.innerHTML = '';
    tileEls.clear();
    updateBoard();
  }

  // 增量更新:移除已拿走的牌,刷新“被压住”的状态
  function updateBoard() {
    for (const tile of S.tiles) {
      let d = tileEls.get(tile.id);
      if (tile.status !== 'board') {
        if (d) { d.remove(); tileEls.delete(tile.id); }
        continue;
      }
      if (!d) { d = makeTileEl(tile); tileEls.set(tile.id, d); el.board.appendChild(d); }
      d.classList.toggle('blocked', !isFree(tile));
    }
  }

  // 下方格子:点到的牌原样放进来;空格子显示虚线牌位和序号
  function renderConveyor(hiddenId) {
    el.slots.style.setProperty('--cap', S.capacity);
    let html = '';
    for (let i = 0; i < S.capacity; i++) {
      const id = S.conveyor[i];
      html += `<div class="slot" data-n="${i + 1}">`;
      if (id != null) html += miniTileHTML(S.tiles[id].type, 'slot-tile' + (id === hiddenId ? ' is-hidden' : ''), id);
      html += '</div>';
    }
    el.slots.innerHTML = html;
    fitSlots();
    // 上方的「已放 / 总格数」,只剩 1 格时数字变红
    const used = S.conveyor.length;
    el.beltCount.innerHTML = t('beltCount', { n: `<b>${used}</b>`, cap: S.capacity });
    el.beltCount.classList.toggle('is-warn', used >= S.capacity - 1);
  }
  // 按格子的实际宽度算出牌的缩放比例 --s(屏幕大小变了、格子数变了都要重算)
  function fitSlots() {
    const first = el.slots.firstElementChild;
    const w = first ? first.getBoundingClientRect().width : 0;
    if (w > 0) el.slots.style.setProperty('--s', (w / TILE_W).toFixed(4));
  }

  // 暂存区:有牌才出现,牌全部拿回后隐藏(出现/隐藏时重新计算牌堆大小)
  function renderTemp() {
    el.temp.innerHTML = S.temp.map((id) =>
      miniTileHTML(S.tiles[id].type, 'temp-tile', id)).join('');
    const hide = S.temp.length === 0;
    if (el.tempArea.hidden !== hide) { el.tempArea.hidden = hide; fitBoard(); }
  }

  // 顶栏:关卡名 + 消除进度条
  function renderHeader() {
    const cfg = LEVELS[S.levelIndex];
    el.levelName.textContent = levelTitle(S.levelIndex);
    const gone = goneCount();
    el.progressFill.style.width = (S.tiles.length ? (gone / S.tiles.length) * 100 : 0) + '%';
    // 进度条下面(第二关):还差几分可以抽奖
    // 第二关:还差几分可以抽奖。快清完时,剩下的牌不够凑分、但加上清完奖励就够了 → 改说「清完这关就能抽奖」;
    // 全部清完以后不再显示(结算弹窗里会写)
    let hint = '';
    if (cfg.perGroup && gone < S.tiles.length) {
      const total = Profile.points + S.awarded;                  // 已有积分 + 本轮攒的(过关才计入)
      const short = spinGoal(total) - total;
      const left = (S.tiles.length - gone) / 3 * cfg.perGroup;   // 剩下的牌还能拿几分
      // 已经攒够过一次抽奖 → 说「再获得一次」
      hint = left < short && left + cfg.clearBonus >= short
        ? t(total >= WHEEL_COST ? 'scoreHintClearMore' : 'scoreHintClear')
        : t('scoreHint', { n: short });
    }
    el.scoreHint.textContent = hint;
  }
  // 下一次抽奖需要的总积分(50、100、150……)
  const spinGoal = (pts) => (Math.floor(pts / WHEEL_COST) + 1) * WHEEL_COST;
  const goneCount = () => S.tiles.filter((tl) => tl.status === 'gone').length;
  // 加积分(S.awarded = 本轮一共得了几分);刚好凑满一次抽奖时提示一下
  // 本轮攒分:先记在 S.awarded,过关时(onWin)才真正加进积分;没过关这一轮的分不计入
  function addPoints(n) {
    if (!n) return;
    const before = Math.floor((Profile.points + S.awarded) / WHEEL_COST);
    S.awarded += n;
    if (Math.floor((Profile.points + S.awarded) / WHEEL_COST) > before && S.inGame) toast(t('spinReady'));
  }

  function buildProps() {
    el.props.innerHTML = PROPS.map((id) =>
      `<div class="prop" data-prop="${id}">
         <button class="prop-btn" type="button" data-prop="${id}">
           <span class="prop-badge"></span>
           <span class="prop-icon">${PROP_ICONS[id]}</span>
           <span class="prop-name"></span>
           <span class="prop-desc"></span>
         </button>
       </div>`).join('');
  }

  // 剩余次数用图标右上角的红色小圆点数字表示;用完后整体变灰
  function updateProps() {
    el.props.querySelectorAll('.prop').forEach((div) => {
      const id = div.dataset.prop;
      div.classList.toggle('is-used', !!S.used[id]);
      div.querySelector('.prop-name').textContent = t('prop_' + id);
      div.querySelector('.prop-desc').textContent = t('propDesc_' + id);   // 一句话使用说明
      div.querySelector('.prop-badge').textContent = S.used[id] ? '' : '×1';
      div.querySelector('.prop-btn').setAttribute('aria-label', t('prop_' + id) + ' · ' + t('propDesc_' + id));
    });
  }

  function renderAll() {
    updateBoard();
    renderConveyor();
    renderTemp();
    renderHeader();
    updateProps();
  }

  // 素材图片不存在时:有原创替身图就用替身图,否则换成虚线占位框(文字随语言切换)
  function swapToPlaceholder(img) {
    const key = img.dataset.ph;
    const ph = document.createElement('div');
    if (STAND_INS[key]) {
      ph.className = (img.className ? img.className + ' ' : '') + 'standin';
      ph.innerHTML = STAND_INS[key];
    } else {
      ph.className = (img.className ? img.className + ' ' : '') + 'ph';
      ph.dataset.i18n = key;
      ph.textContent = t(key);
    }
    img.replaceWith(ph);
  }
  function checkBrokenImages(root) {
    (root || document).querySelectorAll('img[data-ph]').forEach((img) => {
      if (img.complete && img.naturalWidth === 0) swapToPlaceholder(img);
    });
  }

  // 鼠标移到牌上时,在牌上方显示食物名和盘子,比如「三文鱼 · 金盘」;移开就消失
  // 菜名:显示在牌堆正下方固定的一行里,不会挡住任何牌;
  // 平时这一行是淡淡的提示,电脑上鼠标停在牌上、手机上长按牌时,在同一位置换成「菜名 · 盘子」
  let nameTimer = 0;
  function showTileName(type, blocked) {
    clearTimeout(nameTimer);
    const pl = plateOf(type);
    el.tileNameText.innerHTML = `<b>${escapeHTML(foodName(type))}</b>·${dotHTML(pl)}${escapeHTML(plateName(pl))}` +
      (blocked ? `<em>${escapeHTML(t('tipBlocked'))}</em>` : '');
    el.tileName.classList.add('is-on');
  }
  function hideTileName() { clearTimeout(nameTimer); el.tileName.classList.remove('is-on'); }
  // 过一会儿再换回提示(手机上长按松手后,让菜名多停留一下,方便看清)
  function hideTileNameLater(ms) { clearTimeout(nameTimer); nameTimer = setTimeout(hideTileName, ms); }

  // 提示气泡
  let factTimer = 0, toastTimer = 0;
  function showGuide(text) {
    clearTimeout(factTimer);
    el.fact.innerHTML = `<b>${escapeHTML(t('tutorTag'))}</b>${escapeHTML(text)}`;
    el.fact.classList.add('show');
  }
  function showFact(text, ms) {
    el.fact.innerHTML = escapeHTML(text);
    el.fact.classList.add('show');
    clearTimeout(factTimer);
    factTimer = setTimeout(() => el.fact.classList.remove('show'), ms || 2000);
  }
  // 小提示条:放在下方面板(暂存区 / 已选的牌)的正上方,不会挡住格子里的牌
  function toast(text) {
    el.toast.textContent = text;
    // 游戏中:浮在下方格子上面;首页(格子看不见)时用默认位置
    const r = el.slotsPanel.getBoundingClientRect();
    const gap = el.app.getBoundingClientRect().bottom - r.top;
    el.toast.style.bottom = r.height && gap > 0 ? (gap + 8) + 'px' : '';
    el.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.remove('show'), 1600);
  }

  /* =========================================================
   * 7. 玩法
   * ========================================================= */
  function startLevel(idx) {
    Store.remove(STORAGE_KEYS.save);       // 开新局就清掉旧存档
    const cfg = LEVELS[idx];
    const { tiles, solution } = generateLevel(cfg);
    Object.assign(S, {
      levelIndex: idx, tiles, solution,
      conveyor: [], temp: [], capacity: BASE_CAPACITY,
      used: { chopsticks: false, undo: false, shuffle: false, seat: false },
      eaten: {}, history: [], busy: false, stuck: false, tutor: null, awarded: 0, ruleShown: false
    });
    closeModal();
    hideTileName();
    enterGame();
    // 第一关还没通关过:跑一遍教程;否则显示这一关的开场提示
    const tutorial = idx === 0 && !Profile.progress.cleared[0] && startTutorial();
    if (!tutorial) showFact(t(cfg.introKey), 3000);
  }

  function enterGame() {
    S.inGame = true;
    showScreen('game');
    computeBounds();
    buildBoard();
    renderAll();
    requestAnimationFrame(fitBoard);
  }

  // 重置游戏:先弹窗确认;确认后清空积分、关卡进度、奖品记录和存档(语言、静音设置保留)
  function openResetConfirm() {
    openModal(() => ({
      title: t('resetTitle'),
      body: `<p>${escapeHTML(t('resetBody'))}</p>`,
      buttons: [
        { label: t('resetYes'), cls: 'btn-primary', onClick: resetAll },
        { label: t('resetNo'), onClick: closeModal }
      ]
    }));
  }
  function resetAll() {
    [STORAGE_KEYS.save, STORAGE_KEYS.points, STORAGE_KEYS.progress, STORAGE_KEYS.prizes, STORAGE_KEYS.best].forEach((k) => Store.remove(k));
    Profile.points = 0;
    Profile.progress = { unlocked: 1, cleared: [] };
    Profile.prizes = [];
    Profile.save();
    closeModal();
    el.btnContinue.hidden = true;
    renderStartInfo();
    toast(t('resetDone'));
  }

  function goHome() {
    closeModal();
    S.inGame = false;
    // 回到首页时收起游戏里的提示
    [el.fact, el.toast].forEach((n) => n.classList.remove('show'));
    hideTileName();
    S.tutor = null;
    showScreen('start');
    el.btnContinue.hidden = !Store.get(STORAGE_KEYS.save);
    renderStartInfo();
  }

  // 首页:「我的积分」这一行 + 转盘按钮上的可转次数
  function renderStartInfo() {
    if (!el.pointsLine) return;
    el.pointsLine.textContent = t('myPoints', { n: Profile.points, cost: WHEEL_COST });
    const spins = Math.floor(Profile.points / WHEEL_COST);
    el.wheelBadge.hidden = spins < 1;
    el.wheelBadge.textContent = spins;
    // 「我的奖品」:有奖品时才显示,写上还有几个没兑换
    const waiting = Profile.prizes.filter((p) => !p.r).length;
    el.btnPrizes.hidden = Profile.prizes.length === 0;
    el.btnPrizes.textContent = waiting ? t('myPrizesWaiting', { n: waiting }) : t('myPrizes');
  }

  /* 我的奖品:每次转盘抽到的奖都记在这里(最新的在最上面),给店员看后由店员点「确认兑换」 */
  const prizeName = (k) => (k === 'sushi' ? t('wheelSegSushi') : t('toy_' + k));
  const prizeIcon = (k) => (k === 'sushi'
    ? `<span class="prize-toy prize-sushi"><svg viewBox="0 0 64 64" aria-hidden="true"><g stroke="${D}" stroke-width="${SW}" stroke-linejoin="round" stroke-linecap="round">${FOOD_BY_ID.salmon.svg}</g></svg></span>`
    : `<span class="prize-toy">${toySVG(k)}</span>`);
  function fmtTime(ts) {
    const d = new Date(ts), p = (n) => String(n).padStart(2, '0');
    return `${d.getMonth() + 1}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }
  function openPrizes(onBack) {
    openModal(() => {
      const list = Profile.prizes.map((p, i) => ({ p, i })).reverse();
      const rows = list.map(({ p, i }) =>
        `<div class="prize-item${p.r ? ' is-done' : ''}">${prizeIcon(p.k)}` +
        `<div class="pi-text"><b>${escapeHTML(prizeName(p.k))}</b><span>${escapeHTML(fmtTime(p.t))}</span></div>` +
        (p.r ? `<span class="pi-done">${escapeHTML(t('prizeDone'))}</span>`
          : `<button class="pi-redeem" type="button" data-redeem="${i}">${escapeHTML(t('prizeRedeem'))}</button>`) +
        '</div>').join('');
      return {
        title: t('myPrizes'),
        body: list.length
          ? `<p class="wheel-note">${escapeHTML(t('prizesNote'))}</p><div class="prize-list">${rows}</div>`
          : `<p>${escapeHTML(t('prizesEmpty'))}</p>`,
        buttons: [{ label: t('back'), cls: 'btn-primary', onClick: onBack || (() => { closeModal(); renderStartInfo(); }) }]
      };
    });
  }

  /* 第一关教程(第一关还没通关过时出现):依次点亮同一种菜的 3 张牌,
     玩家跟着点完,就会看到「三张一样的会消除」。教程中只能点发光的牌,道具先不能用 */
  function startTutorial() {
    const ids = S.solution.slice(0, 3);   // 保证有解的拿牌顺序里,最前面 3 张一定同款、一开始就露在外面
    const ok = ids.length === 3 &&
      ids.every((id) => S.tiles[id] && isFree(S.tiles[id]) && S.tiles[id].type === S.tiles[ids[0]].type);
    if (!ok) return false;
    S.tutor = { ids, step: 0 };
    showTutorStep();
    return true;
  }
  function showTutorStep() {
    el.board.querySelectorAll('.tutor-target').forEach((d) => d.classList.remove('tutor-target'));
    if (!S.tutor || S.tutor.step > 2) return;
    const d = tileEls.get(S.tutor.ids[S.tutor.step]);
    if (d) d.classList.add('tutor-target');
    showGuide(t('tutor' + (S.tutor.step + 1)));
  }

  // 新牌放进下方格子:排到同类牌的后面,没有同类就放最后
  function insertToConveyor(id) {
    const type = S.tiles[id].type;
    let last = -1;
    S.conveyor.forEach((cid, i) => { if (S.tiles[cid].type === type) last = i; });
    if (last === -1) S.conveyor.push(id);
    else S.conveyor.splice(last + 1, 0, id);
  }

  function snapshot() {
    return {
      types: S.tiles.map((tl) => tl.type),
      status: S.tiles.map((tl) => tl.status),
      conveyor: S.conveyor.slice(),
      temp: S.temp.slice(),
      eaten: Object.assign({}, S.eaten)
    };
  }
  function restoreSnapshot(s) {
    S.tiles.forEach((tl, i) => { tl.type = s.types[i]; tl.status = s.status[i]; });
    S.conveyor = s.conveyor;
    S.temp = s.temp;
    S.eaten = s.eaten;
  }

  // 点牌(来自牌堆或暂存区)
  function pickTile(tile, fromEl) {
    if (S.busy || !S.inGame || S.modal) return;
    if (S.tutor && tile.id !== S.tutor.ids[S.tutor.step]) {   // 教程中:先点发光的那张
      fromEl.classList.remove('nudge'); void fromEl.offsetWidth; fromEl.classList.add('nudge');
      return;
    }
    if (S.conveyor.length >= S.capacity) { toast(t('toastFull')); Sound.soft(); flashProps(); return; }

    S.history.push(snapshot());
    if (S.history.length > 30) S.history.shift();

    Sound.tap();
    const fromRect = fromEl.getBoundingClientRect();   // 牌现在的位置和大小(移动动画的起点)
    hideTileName();    // 点下去牌就移走了,菜名那一行换回提示
    if (tile.status === 'temp') S.temp.splice(S.temp.indexOf(tile.id), 1);
    tile.status = 'slot';
    insertToConveyor(tile.id);
    if (S.tutor) { S.tutor.step++; showTutorStep(); }   // 教程:点亮下一张

    S.busy = true;
    updateBoard();
    renderTemp();
    renderConveyor(tile.id);
    renderHeader();

    const target = el.slots.querySelector(`.slot-tile[data-id="${tile.id}"]`);
    flyTile(fromRect, target, tile.type, () => {
      if (target) target.classList.remove('is-hidden');
      afterLanding(tile.type);
    });
  }

  // 芥末冲一下的动画:一道淡淡的芥末绿从左往右扫过牌堆,牌跟着依次翻面,
  // 翻到侧面(看不见)的那一刻换成新的菜。tiles 里的 type 已经是打乱后的新图案
  function playWasabi(tiles, done) {
    const sweep = document.createElement('div');
    sweep.className = 'wasabi-sweep';
    el.board.appendChild(sweep);
    sweep.animate([{ backgroundPosition: '-100% 0' }, { backgroundPosition: '200% 0' }],
      { duration: ANIM.sweep, easing: 'linear' });
    // 绿光中心扫到横向位置 u(0~1)的时间 = sweep × (2u/3 + 1/6);让牌正好在这一刻翻到侧面
    let total = ANIM.sweep;
    tiles.forEach((tile) => {
      const d = tileEls.get(tile.id);
      if (!d) return;
      const u = (parseFloat(d.style.left) + TILE_W / 2) / S.bounds.w;
      const delay = Math.max(0, Math.round(ANIM.sweep * (2 * u / 3 + 1 / 6) - ANIM.flip / 2));
      d.animate([
        { transform: 'perspective(320px) rotateY(0deg)' },
        { transform: 'perspective(320px) rotateY(90deg)', offset: 0.5 },
        { transform: 'perspective(320px) rotateY(0deg)' }
      ], { duration: ANIM.flip, delay, easing: 'ease-in-out' });
      setTimeout(() => { d.innerHTML = faceHTML(tile.type); }, delay + ANIM.flip / 2);
      total = Math.max(total, delay + ANIM.flip);
    });
    setTimeout(() => { sweep.remove(); done(); }, total + 20);
  }

  // 移动动画:复制一张一模一样的牌,从原来的位置移到下方格子里(只变位置和大小,样子不变)
  function flyTile(fromRect, targetEl, type, done) {
    if (!targetEl) { done(); return; }
    const to = targetEl.getBoundingClientRect();
    const fly = document.createElement('div');
    fly.className = 'fly-tile';
    fly.innerHTML = faceHTML(type);
    fly.style.transform = `translate(${fromRect.left}px, ${fromRect.top}px) scale(${fromRect.width / TILE_W})`;
    document.body.appendChild(fly);
    void fly.offsetWidth; // 强制浏览器先画出起点,动画才会生效
    fly.style.transitionDuration = ANIM.fly + 'ms';
    fly.style.transform = `translate(${to.left}px, ${to.top}px) scale(${to.width / TILE_W})`;
    setTimeout(() => { fly.remove(); done(); }, ANIM.fly + 10);
  }

  function afterLanding(type) {
    const same = S.conveyor.filter((id) => S.tiles[id].type === type);
    if (same.length >= 3) {
      eatGroup(same.slice(0, 3), type);
    } else {
      S.busy = false;
      autoSave();
      checkStuck();
    }
  }

  // 消除:三张牌向中间那张靠拢、缩小并淡出
  function eatGroup(ids, type) {
    Sound.ding();
    const tilesEl = ids.map((id) => el.slots.querySelector(`.slot-tile[data-id="${id}"]`)).filter(Boolean);
    const mid = tilesEl[Math.floor(tilesEl.length / 2)];
    const mr = mid ? mid.getBoundingClientRect() : null;
    tilesEl.forEach((d) => {
      const r = d.getBoundingClientRect();
      d.style.transition = `transform ${ANIM.eat - 60}ms ease-in, opacity ${ANIM.eat - 60}ms ease-in`;
      d.style.transform = `translate(${mr.left - r.left}px, ${mr.top - r.top}px) scale(.6)`;
      d.style.opacity = '0';
    });

    setTimeout(() => {
      S.conveyor = S.conveyor.filter((id) => ids.indexOf(id) === -1);
      ids.forEach((id) => { S.tiles[id].status = 'gone'; });
      S.eaten[type] = (S.eaten[type] || 0) + 3;
      renderConveyor();
      renderHeader();
      S.busy = false;
      autoSave();          // 先存档;如果这一下过关了,onWin 会再把存档清掉
      onMatched(type);
    }, ANIM.eat + 20);
  }

  function onMatched(type) {
    const cfg = LEVELS[S.levelIndex];
    addPoints(cfg.perGroup || 0);
    renderHeader();
    if (S.tutor) {
      // 教程的三张消除了:教程结束
      S.tutor = null;
      showFact(t('tutorDone'), 2600);
    }
    // 第一关消掉第一组后:弹出积分规则(每局一次)
    if (S.levelIndex === 0 && !S.ruleShown && goneCount() < S.tiles.length) {
      S.ruleShown = true;
      setTimeout(() => { if (S.inGame && !S.modal) openScoreRule(); }, 500);
    }
    // 全部吃完 → 过关
    if (S.tiles.every((tl) => tl.status === 'gone')) onWin();
  }

  function checkStuck() {
    if (S.conveyor.length >= S.capacity) {
      S.stuck = true;
      Sound.soft();
      setTimeout(openFailModal, 300);
    }
  }

  function onWin() {
    S.busy = true;
    S.inGame = false;
    Store.remove(STORAGE_KEYS.save);
    // 通关:加积分、记下这一关通关过、解锁下一关
    const cfg = LEVELS[S.levelIndex];
    // 第二关:本轮攒的分 + 清完奖励,这时才一起加进积分
    S.awarded += cfg.clearBonus || 0;
    Profile.points += S.awarded;
    renderHeader();
    const earned = S.awarded;
    Profile.progress.cleared[S.levelIndex] = true;
    Profile.progress.unlocked = Math.max(Profile.progress.unlocked, Math.min(LEVELS.length, S.levelIndex + 2));
    Profile.save();
    // 结算内容先算好:从转盘返回时再打开结算弹窗,内容不变
    // 今日配餐图鉴 = 本局吃掉的菜品;「入座后试试」推荐吃得最多的一道(并列时随机)
    const foods = FOOD_IDS.filter((id) => S.eaten[id]);
    const most = Math.max(...foods.map((id) => S.eaten[id]));
    S.winData = { foods, pick: randPick(foods.filter((id) => S.eaten[id] === most)), earned };
    setTimeout(() => { Sound.win(); openWinModal(); }, 350);
  }

  // 提示可用道具:给还能用的道具加一圈红色描边 1.5 秒(静态,不做动画)
  let glowTimer = 0;
  function flashProps() {
    el.props.classList.add('glow');
    clearTimeout(glowTimer);
    glowTimer = setTimeout(() => el.props.classList.remove('glow'), 1500);
  }

  /* =========================================================
   * 8. 道具(每关每种限用 1 次)
   * ========================================================= */
  function useProp(id) {
    if (S.busy || !S.inGame || S.modal) return;
    if (S.tutor) { toast(t('tutorFirst')); return; }
    if (S.used[id]) { toast(t('toastPropUsed')); return; }
    const ok = PROP_ACTIONS[id]();
    if (ok) {
      S.used[id] = true;
      S.stuck = S.conveyor.length >= S.capacity;
      updateProps();
      autoSave();
      Sound.pop();
    }
  }

  const PROP_ACTIONS = {
    // 加双筷子:下方格子最左边 3 张 → 暂存区
    chopsticks() {
      if (!S.conveyor.length) { toast(t('toastNoChop')); return false; }
      const moved = S.conveyor.splice(0, 3);
      moved.forEach((id) => { S.tiles[id].status = 'temp'; S.temp.push(id); });
      S.history = [];           // 用过道具后不再撤回更早的步骤
      renderConveyor();
      renderTemp();
      toast(t('toastChop'));
      return true;
    },
    // 喝口茶:撤回上一步
    undo() {
      if (!S.history.length) { toast(t('toastNoUndo')); return false; }
      restoreSnapshot(S.history.pop());
      buildBoard();
      renderAll();
      toast(t('toastUndo'));
      return true;
    },
    // 芥末冲一下:打乱牌堆里剩余牌的位置(位置不变、图案互换,效果相同),并播放芥末动画
    shuffle() {
      const onBoard = S.tiles.filter((tl) => tl.status === 'board');
      if (onBoard.length < 2) { toast(t('toastNoShuffle')); return false; }
      const types = shuffle(onBoard.map((tl) => tl.type));
      onBoard.forEach((tl, i) => { tl.type = types[i]; });
      S.history = [];
      hideTileName();
      S.busy = true;                 // 动画播放时先不能点牌
      const level = S.tiles;
      playWasabi(onBoard, () => {
        if (S.tiles !== level) return;   // 动画中途离开了这一关
        updateBoard();
        S.busy = false;
      });
      toast(t('toastShuffle'));
      return true;
    },
    // 加一个座位:下方格子变 8 格
    seat() {
      S.capacity = BASE_CAPACITY + 1;
      renderConveyor();
      toast(t('toastSeat'));
      return true;
    }
  };

  /* =========================================================
   * 9. 弹窗
   * openModal(builder):builder 返回 { title, body, buttons }
   * 保存 builder 是为了切换语言时能用新语言重新画一遍
   * ========================================================= */
  function openModal(builder) {
    S.modal = builder;
    renderModal();
    el.modal.hidden = false;
  }
  function closeModal() {
    S.modal = null;
    el.modal.hidden = true;
  }
  function renderModal() {
    if (!S.modal) return;
    const m = S.modal();
    el.modalCard.innerHTML =
      `<h2 class="modal-title">${escapeHTML(m.title)}</h2>` +
      `<div class="modal-body">${m.body || ''}</div>` +
      `<div class="modal-actions">${m.buttons.map((b, i) =>
        `<button class="btn ${b.cls || 'btn-secondary'}" type="button" data-i="${i}"${b.disabled ? ' disabled' : ''}>${escapeHTML(b.label)}</button>`).join('')}</div>`;
    el.modalCard.querySelectorAll('[data-i]').forEach((btn) => {
      btn.addEventListener('click', () => { Sound.tap(); m.buttons[Number(btn.dataset.i)].onClick(); });
    });
    checkBrokenImages(el.modalCard);
  }

  // 盘子图例(规则弹窗用):颜色小圆点 + 盘子名
  function plateLegendHTML() {
    return `<div class="plate-legend">${PLATES.map((p) => `<span>${dotHTML(p)}${escapeHTML(plateName(p))}</span>`).join('')}</div>`;
  }

  function openRules() {
    openModal(() => ({
      title: t('rulesTitle'),
      body: `<ul class="rules-list">${t('rulesList').map((li) => `<li>${escapeHTML(li)}</li>`).join('')}</ul>` + plateLegendHTML(),
      buttons: [{ label: t('gotIt'), cls: 'btn-primary', onClick: closeModal }]
    }));
  }

  function openPause() {
    openModal(() => ({
      title: t('pauseTitle'),
      buttons: [
        { label: t('resume'), cls: 'btn-primary', onClick: closeModal },
        { label: t('restart'), cls: 'btn-secondary', onClick: () => startLevel(S.levelIndex) },
        { label: t('home'), onClick: goHome }
      ]
    }));
  }

  function openFailModal() {
    // 还有能腾出位置的道具时,提供“用道具帮一把”
    const canRescue = !S.used.chopsticks || !S.used.seat || (!S.used.undo && S.history.length > 0);
    const hasTiers = !!LEVELS[S.levelIndex].perGroup;
    const pct = Math.floor(goneCount() * 100 / S.tiles.length);
    openModal(() => {
      const buttons = [];
      buttons.push({ label: t('retry'), cls: 'btn-primary', onClick: () => startLevel(S.levelIndex) });
      if (canRescue) buttons.push({ label: t('rescue'), onClick: () => { closeModal(); flashProps(); } });
      buttons.push({ label: t('home'), onClick: goHome });
      return {
        title: t('failTitle'),
        body: hasTiers
          ? `<div class="win-points"><span class="pts-badge">${escapeHTML(t('failPct', { n: pct }))}</span>` +
            `<span>${escapeHTML(t('failPts', { n: S.awarded }))}</span></div>` +
            `<p>${escapeHTML(t('failNote'))}</p>`
          : `<p>${escapeHTML(t('failBody'))}</p>`,
        buttons
      };
    });
  }

  function openWinModal() {
    const { foods, pick, earned } = S.winData;
    const isLast = S.levelIndex >= LEVELS.length - 1;
    openModal(() => {
      const dex = foods.map((id) => {
        const pl = plateOf(id);
        return `<div class="dex-item">${miniTileHTML(id, 'dex-tile')}<div style="min-width:0">` +
          `<div class="dex-name">${escapeHTML(foodName(id))}</div>` +
          `<div class="dex-plate">${dotHTML(pl)}${escapeHTML(plateName(pl))}</div></div></div>`;
      }).join('');
      const buttons = [isLast
        ? { label: t('playAgain'), cls: 'btn-primary', onClick: () => startLevel(S.levelIndex) }
        : { label: t('nextLevel'), cls: 'btn-primary', onClick: () => startLevel(S.levelIndex + 1) }];
      const spins = Math.floor(Profile.points / WHEEL_COST);
      if (spins > 0) buttons.push({ label: t('wheelGo', { n: spins }), onClick: () => openWheel(openWinModal) });
      buttons.push({ label: t('home'), onClick: goHome });
      return {
        title: t('winTitle'),
        body: (S.levelIndex === 0 ? `<div class="win-points"><span class="pts-badge">${escapeHTML(t('winNextScore'))}</span></div>` : '') +
          (earned ? `<div class="win-points"><span class="pts-badge">${escapeHTML(t('winPoints', { n: earned }))}</span>` +
          `<span>${escapeHTML(t('winTotal', { n: Profile.points }))}</span></div>` : '') +
          `<img class="modal-logo" src="assets/logo.svg" data-ph="phLogo" alt="logo">` +
          `<div class="dex-title">${escapeHTML(t('dexTitle'))}</div><div class="dex">${dex}</div>` +
          `<div class="try-line"><span class="today-tag">${escapeHTML(t('todayPick'))}</span>` +
          `<span>${escapeHTML(t('tryThis')).replace('{name}', `<b>${escapeHTML(foodName(pick))}</b>`)}</span></div>`,
        buttons
      };
    });
  }

  // 积分规则(第一关消掉第一组后弹出)
  function openScoreRule() {
    openModal(() => ({
      title: t('ruleTitle'),
      body: `<ul class="score-rule">${t('ruleList').map((s) => `<li>${escapeHTML(s)}</li>`).join('')}</ul>`,
      buttons: [{ label: t('gotIt'), cls: 'btn-primary', onClick: closeModal }]
    }));
  }


  /* ---------- 积分转盘 ----------
   * 先抽好奖、扣积分,再让转盘转到那一格。
   * 指针在正上方;第 k 格的中心角是 k×45°,转盘顺时针转到 (360 − k×45)° 时它正好停在指针下。
   * onBack:点「返回」时回到哪里(首页 / 过关弹窗) */
  // won:这次打开转盘以来中的所有奖(转好几次时都列出来,方便给店员看)
  const wheelState = { shown: 0, spinning: false, last: null, won: [], onBack: null };
  function openWheel(onBack) {
    wheelState.onBack = onBack || null;
    wheelState.last = null;
    wheelState.won = [];
    openModal(wheelModal);
  }
  function wheelModal() {
    const canSpin = Profile.points >= WHEEL_COST && !wheelState.spinning;
    let spinLabel = t('wheelSpin', { n: WHEEL_COST });
    if (wheelState.spinning) spinLabel = t('wheelSpinning');
    else if (!canSpin) spinLabel = t('wheelNeed', { n: WHEEL_COST - Profile.points });
    return {
      title: t('wheel'),
      body: `<div class="wheel-points">${escapeHTML(t('wheelPoints', { n: Profile.points }))}</div>` +
        `<div class="wheel-wrap">${wheelSVG()}</div>` +
        `<div class="wheel-result">${wheelResultHTML()}</div>` +
        (wheelState.last ? '' : `<p class="wheel-note">${escapeHTML(t('wheelNote'))}</p>`),
      buttons: [
        { label: spinLabel, cls: 'btn-primary', disabled: !canSpin, onClick: spinWheel },
        { label: t('myPrizes'), disabled: wheelState.spinning || !Profile.prizes.length, onClick: () => openPrizes(() => openModal(wheelModal)) },
        { label: t('back'), disabled: wheelState.spinning, onClick: wheelBack }
      ]
    };
  }
  function wheelBack() {
    if (wheelState.onBack) wheelState.onBack();
    else { closeModal(); renderStartInfo(); }
  }
  function spinWheel() {
    if (wheelState.spinning || Profile.points < WHEEL_COST) return;
    const k = Math.floor(Math.random() * WHEEL.length);          // 每格概率相同
    const prize = WHEEL[k] === 'sushi' ? { kind: 'sushi' } : { kind: 'toy', id: WHEEL[k] };
    Profile.points -= WHEEL_COST;
    Profile.save();
    const seg = 360 / WHEEL.length;
    const target = (360 - k * seg + (Math.random() - 0.5) * seg * 0.6 + 360) % 360;   // 停在格子中间附近
    const to = Math.ceil(wheelState.shown / 360) * 360 + 360 * 5 + target;            // 先转 5 圈
    wheelState.spinning = true;
    wheelState.last = null;
    renderModal();                         // 按钮变成「转呀转~」,先不能点
    const disc = el.modalCard.querySelector('.wheel-disc');
    if (disc) {
      void disc.getBoundingClientRect();   // 先画出起点,动画才会生效
      disc.style.transition = `transform ${ANIM.wheel}ms cubic-bezier(.15, .85, .25, 1)`;
      disc.style.transform = `rotate(${to}deg)`;
    }
    wheelState.shown = to;
    Sound.pop();
    setTimeout(() => {
      wheelState.spinning = false;
      wheelState.last = prize;
      wheelState.won.push(prize);
      Profile.prizes.push({ k: prize.kind === 'sushi' ? 'sushi' : prize.id, t: Date.now(), r: false });
      Profile.save();
      wheelState.shown = to % 360;
      Sound.ding();
      if (S.modal === wheelModal) renderModal();
    }, ANIM.wheel + 100);
  }
  // 转盘:红格 = 随机寿司(白色小盘子上放一个寿司),白格 = 小玩具
  function wheelSVG() {
    const C = 120, R = 110, seg = 360 / WHEEL.length;
    const pt = (deg, r) => {
      const a = deg * Math.PI / 180;
      return [(C + r * Math.sin(a)).toFixed(2), (C - r * Math.cos(a)).toFixed(2)];
    };
    const parts = WHEEL.map((kind, i) => {
      const red = kind === 'sushi';
      const [x0, y0] = pt(i * seg - seg / 2, R), [x1, y1] = pt(i * seg + seg / 2, R);
      const label = red ? t('wheelSegSushi') : t('toySeg_' + kind);
      const icon = red ? FOOD_BY_ID.salmon.svg : TOY_BY_ID[kind].svg;
      return `<path d="M${C} ${C} L${x0} ${y0} A${R} ${R} 0 0 1 ${x1} ${y1} Z" fill="${red ? '#B81D23' : '#FFFFFF'}"/>` +
        `<g transform="rotate(${i * seg} ${C} ${C})">` +
        `<text x="${C}" y="38" text-anchor="middle" font-size="10" font-weight="800" fill="${red ? '#FFFFFF' : '#2A2320'}">${escapeHTML(label)}</text>` +
        `<circle cx="${C}" cy="62" r="17" fill="${red ? '#FFFFFF' : '#F4F1ED'}"/>` +
        `<g transform="translate(${C - 14} 48) scale(.4375)" stroke="${D}" stroke-width="${SW}" stroke-linejoin="round" stroke-linecap="round"${red ? '' : ' fill="none"'}>${icon}</g>` +
        '</g>';
    }).join('');
    const bulbs = WHEEL.map((_, i) => {
      const [x, y] = pt(i * seg + seg / 2, R);
      return `<circle cx="${x}" cy="${y}" r="3" fill="#FFF4D6"/>`;
    }).join('');
    return '<svg class="wheel" viewBox="0 0 240 240" aria-hidden="true">' +
      `<g class="wheel-disc" style="transform: rotate(${wheelState.shown}deg)">${parts}</g>` +
      `<circle cx="${C}" cy="${C}" r="${R}" fill="none" stroke="#8F1419" stroke-width="6"/>${bulbs}` +
      `<circle cx="${C}" cy="${C}" r="16" fill="#FFFFFF" stroke="#8F1419" stroke-width="4"/><circle cx="${C}" cy="${C}" r="5" fill="#B81D23"/>` +
      `<path d="M${C - 10} 2 H${C + 10} L${C} 22 Z" fill="#B81D23" stroke="#FFFFFF" stroke-width="3" stroke-linejoin="round"/>` +
      '</svg>';
  }
  function wheelResultHTML() {
    const p = wheelState.last;
    if (!p) return '';
    // 随机寿司:不显示具体是哪一种,图标用转盘红格上的那个
    const icon = p.kind === 'sushi'
      ? `<span class="prize-toy prize-sushi"><svg viewBox="0 0 64 64" aria-hidden="true"><g stroke="${D}" stroke-width="${SW}" stroke-linejoin="round" stroke-linecap="round">${FOOD_BY_ID.salmon.svg}</g></svg></span>`
      : `<span class="prize-toy">${toySVG(p.id)}</span>`;
    const nameOf = (q) => (q.kind === 'sushi' ? t('wheelSegSushi') : t('toy_' + q.id));
    // 中过不止一个奖:下面一行列出这次一共中了什么,比如「本次共获得:随机寿司 ×2、扭蛋小玩具 ×1」
    let all = '';
    if (wheelState.won.length > 1) {
      const count = {};
      wheelState.won.forEach((q) => { const n = nameOf(q); count[n] = (count[n] || 0) + 1; });
      all = `<div class="prize-all">${escapeHTML(t('wheelAll', { list: Object.keys(count).map((n) => `${n} ×${count[n]}`).join(t('listSep')) }))}</div>`;
    }
    return `<div class="prize-row">${icon}<div class="prize-text"><b>${escapeHTML(t('wheelGot', { name: nameOf(p) }))}</b>` +
      `<span>${escapeHTML(t('wheelSaved'))}</span></div></div>${all}`;
  }


  /* =========================================================
   * 10. 存档(localStorage,读写都有 try/catch)
   * ========================================================= */
  function saveGame() {
    if (!S.tiles.length) return false;
    const data = {
      v: 1,
      levelIndex: S.levelIndex,
      tiles: S.tiles.map((tl) => [tl.type, tl.x, tl.y, tl.layer, tl.status]),
      conveyor: S.conveyor, temp: S.temp, capacity: S.capacity,
      used: S.used, eaten: S.eaten, solution: S.solution, awarded: S.awarded
    };
    try {
      return Store.set(STORAGE_KEYS.save, JSON.stringify(data));
    } catch (e) {
      return false;
    }
  }

  // 每走一步自动存档:玩到一半被叫去入座、锁屏或关掉页面,回来都能接着玩
  function autoSave() {
    if (S.inGame) saveGame();
  }

  function loadGame() {
    try {
      const data = JSON.parse(Store.get(STORAGE_KEYS.save));
      if (!data || data.v !== 1 || !LEVELS[data.levelIndex] || !Array.isArray(data.tiles)) throw new Error('bad save');
      const tiles = data.tiles.map((a, i) => ({ id: i, type: a[0], x: a[1], y: a[2], layer: a[3], status: a[4] }));
      if (tiles.some((tl) => !FOOD_BY_ID[tl.type])) throw new Error('bad tile');
      Object.assign(S, {
        levelIndex: data.levelIndex, tiles, solution: data.solution || [],
        conveyor: data.conveyor || [], temp: data.temp || [],
        capacity: data.capacity || BASE_CAPACITY,
        used: data.used || {}, eaten: data.eaten || {},
        history: [], busy: false, stuck: false, tutor: null, awarded: data.awarded || 0, ruleShown: true
      });
      return true;
    } catch (e) {
      Store.remove(STORAGE_KEYS.save);
      return false;
    }
  }

  function continueGame() {
    if (!loadGame()) { toast(t('toastLoadFail')); el.btnContinue.hidden = true; return; }
    closeModal();
    enterGame();
    if (S.conveyor.length >= S.capacity) checkStuck();
  }

  /* =========================================================
   * 11. 音效:Web Audio API 现场合成,不需要音频文件
   * 浏览器规定首次交互后才能出声,所以在第一次点击时才创建 AudioContext
   * ========================================================= */
  const Sound = {
    ctx: null,
    muted: Store.get(STORAGE_KEYS.mute) === '1',
    unlock() {
      try {
        if (!this.ctx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (AC) this.ctx = new AC();
        }
        if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
      } catch (e) { /* 不支持音频就静默 */ }
    },
    // 播放一个音:频率、开始时间(秒,相对现在)、时长、参数
    note(freq, start, dur, opt) {
      const o = opt || {};
      const ctx = this.ctx;
      const t0 = ctx.currentTime + start;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      if (o.slide) osc.frequency.exponentialRampToValueAtTime(o.slide, t0 + dur);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(o.vol || 0.15, t0 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.03);
    },
    play(fn) {
      if (this.muted || !this.ctx) return;
      try { fn(); } catch (e) { /* 忽略 */ }
    },
    tap()   { this.play(() => this.note(950, 0, 0.05, { type: 'triangle', vol: 0.22, slide: 480 })); },          // 嗒
    ding()  { this.play(() => { this.note(1318.5, 0, 0.28, { vol: 0.18 }); this.note(1975.5, 0.06, 0.32, { vol: 0.12 }); }); }, // 叮
    pop()   { this.play(() => this.note(500, 0, 0.14, { type: 'square', vol: 0.06, slide: 1100 })); },
    soft()  { this.play(() => this.note(440, 0, 0.18, { vol: 0.12, slide: 330 })); },
    win()   { // 过关小旋律
      this.play(() => {
        const notes = [[523, 0], [659, 0.12], [784, 0.24], [1047, 0.36], [784, 0.52], [1047, 0.64]];
        notes.forEach(([f, s], i) => this.note(f, s, i === notes.length - 1 ? 0.5 : 0.16, { type: 'triangle', vol: 0.16 }));
      });
    }
  };

  // 静音按钮:线条喇叭图标(颜色跟随文字色)
  function updateMuteBtn() {
    el.btnMute.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M4 9.5 H7.5 L12 5.5 V18.5 L7.5 14.5 H4Z"/>' +
      (Sound.muted ? '<path d="M16 9.5 L21 14.5 M21 9.5 L16 14.5"/>' : '<path d="M15.5 9 C17 10.5 17 13.5 15.5 15 M18 6.5 C21 9.5 21 14.5 18 17.5"/>') +
      '</svg>';
  }

  /* =========================================================
   * 12. 语言切换 & 初始化
   * ========================================================= */
  function applyLang() {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
    document.title = lang === 'zh' ? '寿司郎消消乐 / Sushi Stack' : 'Sushi Stack / 寿司郎消消乐';
    document.querySelectorAll('[data-i18n]').forEach((node) => { node.textContent = t(node.dataset.i18n); });
    el.btnLang.querySelectorAll('[data-lang]').forEach((s) => s.classList.toggle('on', s.dataset.lang === lang));
    if (S.tiles.length) {
      renderHeader();
      renderConveyor();
      updateProps();
    }
    renderStartInfo();
    renderModal();
  }

  function init() {
    ['app', 'tileName', 'tileNameText', 'screenStart', 'screenGame', 'board', 'boardWrap', 'slots', 'slotsPanel', 'temp', 'tempArea', 'props', 'levelName',
      'progressFill', 'scoreHint', 'beltCount', 'btnWheel', 'wheelBadge', 'pointsLine', 'btnPrizes', 'btnReset', 'fact', 'toast', 'modal', 'modalCard', 'btnLang', 'btnMute', 'btnStart', 'btnContinue',
      'btnRules', 'btnPause'].forEach((id) => { el[id] = document.getElementById(id); });

    // 图片加载失败 → 占位框(error 事件不冒泡,所以用捕获阶段监听)
    document.addEventListener('error', (e) => {
      const img = e.target;
      if (img && img.tagName === 'IMG' && img.dataset && img.dataset.ph) swapToPlaceholder(img);
    }, true);

    buildProps();
    checkBrokenImages();
    applyLang();
    updateMuteBtn();
    el.btnContinue.hidden = !Store.get(STORAGE_KEYS.save);

    // 首次交互时解锁音频
    document.addEventListener('pointerdown', () => Sound.unlock());

    // 按钮
    // 开始:第一关(练习)还没通关过就从第一关开始,通关过就直接进第二关
    el.btnStart.addEventListener('click', () => {
      Sound.tap();
      startLevel(Profile.progress.cleared[0] ? 1 : 0);
    });
    el.btnWheel.addEventListener('click', () => { Sound.tap(); openWheel(); });
    el.btnPrizes.addEventListener('click', () => { Sound.tap(); openPrizes(); });
    el.btnReset.addEventListener('click', () => { Sound.tap(); openResetConfirm(); });
    // 我的奖品里的「确认兑换」(给店员点)
    el.modalCard.addEventListener('click', (e) => {
      const b = e.target.closest('[data-redeem]');
      if (!b) return;
      const p = Profile.prizes[Number(b.dataset.redeem)];
      if (p && !p.r) { p.r = true; Profile.save(); Sound.ding(); renderModal(); }
    });
    el.btnContinue.addEventListener('click', () => { Sound.tap(); continueGame(); });
    el.btnRules.addEventListener('click', () => { Sound.tap(); openRules(); });
    el.btnPause.addEventListener('click', () => { Sound.tap(); if (S.inGame) openPause(); });
    el.btnLang.addEventListener('click', () => {
      lang = lang === 'zh' ? 'en' : 'zh';
      Store.set(STORAGE_KEYS.lang, lang);
      applyLang();
    });
    el.btnMute.addEventListener('click', () => {
      Sound.muted = !Sound.muted;
      Store.set(STORAGE_KEYS.mute, Sound.muted ? '1' : '0');
      updateMuteBtn();
      Sound.tap();
    });

    // 牌堆 / 暂存区 点击(事件委托)
    let suppressClickUntil = 0;   // 长按松手后的那一下点击要忽略(见下面的长按处理)
    el.board.addEventListener('click', (e) => {
      if (Date.now() < suppressClickUntil) return;   // 刚长按看完菜名,这次松手不算点牌
      const d = e.target.closest('.tile');
      if (!d) return;
      const tile = S.tiles[Number(d.dataset.id)];
      if (!tile || tile.status !== 'board') return;
      if (!isFree(tile)) {   // 点到被压住的牌:轻轻晃一下,并告诉玩家这是什么
        d.classList.remove('nudge'); void d.offsetWidth; d.classList.add('nudge');
        return;
      }
      pickTile(tile, d);
    });
    el.temp.addEventListener('click', (e) => {
      if (Date.now() < suppressClickUntil) return;
      const d = e.target.closest('.temp-tile');
      if (!d) return;
      const tile = S.tiles[Number(d.dataset.id)];
      if (tile && tile.status === 'temp') pickTile(tile, d);
    });
    // 鼠标悬停显示菜名(牌堆和暂存区);被压住的牌也能看,会标注「被压住啦」
    const hoverTip = (e) => {
      if (e.pointerType && e.pointerType !== 'mouse') return;   // 只对鼠标生效
      const d = e.target.closest('.tile, .temp-tile');
      if (!d) return;
      const tile = S.tiles[Number(d.dataset.id)];
      if (!tile || (tile.status !== 'board' && tile.status !== 'temp')) return;
      showTileName(tile.type, tile.status === 'board' && !isFree(tile));
    };
    const leaveTip = (e) => {
      const d = e.target.closest('.tile, .temp-tile');
      if (d && !d.contains(e.relatedTarget)) hideTileName();
    };
    [el.board, el.temp].forEach((root) => {
      root.addEventListener('pointerover', hoverTip);
      root.addEventListener('pointerout', leaveTip);
    });

    // 手机(触屏)上没有悬停,改成长按:按住一张牌约 0.45 秒显示菜名,松手不会把牌拿走;
    // 手指滑开就取消;松手后菜名再停留 1.5 秒
    const LONG_PRESS_MS = 450;
    let press = null;   // 正在按住的牌:{ timer, x, y, fired }
    const startPress = (e) => {
      if (e.pointerType === 'mouse') return;      // 鼠标用上面的悬停
      suppressClickUntil = 0;
      if (press) clearTimeout(press.timer);
      press = null;
      const d = e.target.closest('.tile, .temp-tile');
      if (!d) return;
      const tile = S.tiles[Number(d.dataset.id)];
      if (!tile || (tile.status !== 'board' && tile.status !== 'temp')) return;
      const p = { x: e.clientX, y: e.clientY, fired: false };
      p.timer = setTimeout(() => {
        p.fired = true;
        showTileName(tile.type, tile.status === 'board' && !isFree(tile));
      }, LONG_PRESS_MS);
      press = p;
    };
    const movePress = (e) => {
      if (press && !press.fired && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) {
        clearTimeout(press.timer);
        press = null;
      }
    };
    const endPress = () => {
      if (!press) return;
      clearTimeout(press.timer);
      if (press.fired) {
        suppressClickUntil = Date.now() + 500;   // 紧跟着的那次“点击”不拿牌
        hideTileNameLater(1500);
      }
      press = null;
    };
    [el.board, el.temp].forEach((root) => {
      root.addEventListener('pointerdown', startPress);
      root.addEventListener('contextmenu', (e) => e.preventDefault());   // 长按时不弹出系统菜单
    });
    window.addEventListener('pointermove', movePress);
    window.addEventListener('pointerup', endPress);
    window.addEventListener('pointercancel', endPress);

    el.props.addEventListener('click', (e) => {
      const b = e.target.closest('.prop-btn');
      if (b) useProp(b.dataset.prop);
    });

    window.addEventListener('resize', fitBoard);
    // 下方格子的宽度一变(换屏幕尺寸、从开始页进入游戏),就重算牌的缩放比例
    if (window.ResizeObserver) new ResizeObserver(fitSlots).observe(el.slots);

    // 切到后台时也再存一次(保险)
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && S.inGame && !S.busy) saveGame();
    });
  }

  init();

  // 调试入口(组员可在浏览器控制台使用,例如 SushiStack.startLevel(1) 直接跳第二关)
  // iconSheet(true):把 14 个图标缩到 40px 并排、转黑白,用来检验能否一眼区分
  function iconSheet(bw) {
    document.querySelectorAll('.icon-sheet').forEach((n) => n.remove());
    const d = document.createElement('div');
    d.className = 'icon-sheet' + (bw ? ' bw' : '');
    d.innerHTML = FOOD_IDS.map(foodSVG).join('');
    document.body.appendChild(d);
    return d;
  }
  window.SushiStack = {
    state: S, LEVELS, ANIM, PLATES, FOODS, TOYS, Profile, startLevel, isFree, generateLevel, covers, faceHTML, FOOD_IDS, iconSheet,
    openWheel,
    // 演示用:在浏览器控制台输入 SushiStack.unlockAll() 解锁全部关卡,SushiStack.addPoints(100) 加积分
    unlockAll() { Profile.progress.unlocked = LEVELS.length; Profile.save(); },
    addPoints(n) { Profile.points += n; Profile.save(); renderStartInfo(); },
    // 演示版用:积分变了以后刷新首页、顶部和弹窗;弹出小提示
    refresh() { renderStartInfo(); if (S.inGame) renderHeader(); if (S.modal) renderModal(); },
    toast
  };
  // 演示模式:加载自动游玩脚本
  if (DEMO) {
    const sc = document.createElement('script');
    sc.src = 'demo.js?v=' + (document.querySelector('script[src*="game.js"]').src.split('v=')[1] || '');
    document.body.appendChild(sc);
  }
})();
