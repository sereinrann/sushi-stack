/* =========================================================
 * 寿司郎消消乐 / Sushi Stack — 中英文文案
 * 所有界面文字、小知识、结算文案都在这里改。
 * {n}、{name} 这类花括号是占位符,会被程序替换成数字或名字,请保留。
 * 注意:文案里不要出现“排队”“过号”“等太久”等让人焦虑的说法。
 * ========================================================= */
window.I18N = {
  zh: {
    title: '寿司郎消消乐',
    titleSub: 'Sushi Stack',
    subtitle: '入座前,先玩一把吧~',
    welcome: '欢迎光临',
    start: '开始玩一把',
    continue: '继续上次的进度',
    rules: '玩法说明',

    rulesTitle: '怎么玩?',
    rulesList: [
      '亮着的牌可以点;灰灰的牌被压住了,要先拿走上面的。',
      '点到的牌会移到下方的格子里,一样的会自动排在一起。',
      '凑齐 3 张一样的,就会被「啊呜」一口吃掉。',
      '三张同款菜品就能消除;每道菜都对应寿司郎的一种盘子,颜色见下方图例。',
      '下方 7 格都放满就要再来一轮,慢慢挑不着急~',
      '道具每关各能用 1 次:加双筷子(夹 3 张到暂存区)、喝口茶(撤回一步)、芥末冲一下(打乱牌堆)、加一个座位(下方多 1 格)。',
      '中途离开也没关系,进度会自动存好,回来点「继续上次的进度」就行。'
    ],
    gotIt: '知道啦',

    level1Name: '开胃小菜',
    level2Name: '豪华拼盘',
    levelLabel: '第 {n} 关 · {name}',
    levelNo: '第 {n} 关',
    beltLabel: '已选的牌',
    beltCount: '已放 {n} / {cap} 格',
    tempLabel: '暂存区',

    prop_chopsticks: '加双筷子',
    prop_undo: '喝口茶',
    prop_shuffle: '芥末冲一下',
    prop_seat: '加一个座位',
    propsTitle: '道具',
    propsHint: '每关各能用 1 次',
    propDesc_chopsticks: '夹走 3 张牌',
    propDesc_undo: '撤回上一步',
    propDesc_shuffle: '打乱牌堆',
    propDesc_seat: '下方多 1 格',

    toastFull: '格子放满啦,用个道具帮帮忙吧~',
    toastPropUsed: '这个道具本关已经用过啦',
    toastNoUndo: '现在没有可以撤回的步骤~',
    toastNoChop: '下方格子里还没有牌哦',
    toastNoShuffle: '场上的牌太少,不用打乱啦',
    toastChop: '夹走 3 张,放到暂存区啦',
    toastUndo: '喝口茶,撤回一步~',
    toastShuffle: '芥末一冲,全场换位!',
    toastSeat: '多了一个座位!',
    toastLoadFail: '上次的进度读不出来,我们重新开始吧~',
    tutorial: '点亮着的寿司,凑齐 3 张一样的就会被吃掉哦~',
    level2Intro: '豪华拼盘开始啦!留意被压住的牌~',

    combo: 'COMBO! 再来一盘!',
    factPrefix: '小知识',

    winTitle: '完美配餐！待会儿入座就点这几盘吧～',
    tryThis: '入座后试试：{name}',
    todayPick: '本日推荐',
    dexTitle: '今日配餐图鉴',
    nextLevel: '下一关',
    playAgain: '再玩一次',
    home: '回到首页',

    failTitle: '格子放满啦～歇口茶，再来一轮？',
    failBody: '刚才那盘配得很不错,换个顺序试试看~',
    retry: '再来一轮',
    rescue: '用道具帮一把',

    pauseTitle: '休息一下~',
    resume: '继续',
    restart: '这一关重新开始',


    phLogo: '寿司郎 Logo 放这里\nassets/logo.svg',
    tipBlocked: '(被压住啦)',
    tileNameHint: '鼠标停在牌上,这里会显示菜名',
    tileNameHintTouch: '长按牌,这里会显示菜名',

    /* 14 种食物的小知识(菜名在 game.js 的 FOODS 配置里) */
    foods: {
      salmon:      { facts: ['三文鱼的橙色来自它吃下的小虾等甲壳类。', '炙烤三文鱼的油脂一化开,香气会加倍。'] },
      tuna:        { facts: ['金枪鱼肚子上的「大腹」油脂最丰富。', '「赤身」是金枪鱼的红肉部分,口感清爽。'] },
      shrimp:      { facts: ['甜虾要趁冰凉吃最甜。', '生甜虾吃起来软糯黏口,越嚼越甜。'] },
      eel:         { facts: ['鳗鱼的酱汁是用酱油和味醂慢慢熬出来的。', '日本有在盛夏「土用丑日」吃鳗鱼的习俗。'] },
      tamago:      { facts: ['玉子烧是把薄薄的蛋液一层层卷起来做成的。', '玉子烧中间那条黑色带子是海苔。'] },
      ikura:       { facts: ['「军舰」这个名字,是因为海苔围起来像一艘小船。', '鲑鱼籽会在嘴里一颗颗爆开。'] },
      avocado:     { facts: ['牛油果口感绵密,有「森林黄油」的外号。', '牛油果卷先在海外流行,后来才常见于日本寿司店。'] },
      inari:       { facts: ['稻荷寿司用甜咸口的油豆腐皮包着醋饭。', '名字来自稻荷神社,传说狐狸最爱吃油豆腐。'] },
      udon:        { facts: ['乌冬面又粗又弹,越嚼越有劲。', '日本香川县被叫作「乌冬县」。'] },
      chawanmushi: { facts: ['茶碗蒸是日式蒸蛋,要用小勺子舀着吃。', '茶碗蒸里常藏着虾仁、银杏这些小惊喜。'] },
      karaage:     { facts: ['炸鸡块挤一点柠檬汁会更清爽。', '日式炸鸡块通常会先用酱油和姜腌一下。'] },
      pudding:     { facts: ['布丁顶上的焦糖,其实就是把糖慢慢加热变成的。', '冰过的布丁口感更滑嫩。'] },
      matcha:      { facts: ['抹茶是把整片茶叶磨成的细粉。', '抹茶微微的苦,和甜甜的冰淇淋是绝配。'] },
      dorayaki:    { facts: ['铜锣烧因为长得像一面铜锣而得名。', '铜锣烧中间夹的是甜甜的红豆馅。'] }
    }
  },

  en: {
    title: 'Sushi Stack',
    titleSub: '寿司郎消消乐',
    subtitle: "One quick round before you're seated~",
    welcome: 'WELCOME',
    start: "Let's Play",
    continue: 'Continue Last Game',
    rules: 'How to Play',

    rulesTitle: 'How to play',
    rulesList: [
      'Tap the bright tiles. Grey tiles are covered — clear the ones on top first.',
      'Tapped tiles move into the slots below, and matching tiles line up together.',
      'Line up 3 of a kind and they get gobbled up!',
      'Any 3 of the same dish clear. Each dish belongs to a Sushiro plate color (see the legend below).',
      'If all 7 slots fill up, you start a fresh round — take your time~',
      'Each item works once per stage: Chopsticks (move 3 tiles to the holding area), Sip of Tea (undo), Wasabi Kick (shuffle), Extra Seat (+1 slot).',
      "Need to step away? Progress saves automatically — tap \"Continue Last Game\" when you're back."
    ],
    gotIt: 'Got it',

    level1Name: 'Appetizer',
    level2Name: "Deluxe Platter",
    levelLabel: 'Stage {n} · {name}',
    levelNo: 'STAGE {n}',
    beltLabel: 'PICKED',
    beltCount: '{n} / {cap} slots',
    tempLabel: 'Holding',

    prop_chopsticks: 'Chopsticks',
    prop_undo: 'Sip of Tea',
    prop_shuffle: 'Wasabi Kick',
    prop_seat: 'Extra Seat',
    propsTitle: 'Items',
    propsHint: 'Once each per stage',
    propDesc_chopsticks: 'Hold 3 tiles',
    propDesc_undo: 'Undo a step',
    propDesc_shuffle: 'Shuffle tiles',
    propDesc_seat: '+1 slot',

    toastFull: 'All slots are full — try an item~',
    toastPropUsed: 'Already used this item in this stage',
    toastNoUndo: 'Nothing to undo right now~',
    toastNoChop: 'No tiles in the slots yet',
    toastNoShuffle: 'Too few tiles left to shuffle',
    toastChop: 'Moved 3 tiles to the holding area',
    toastUndo: 'A sip of tea — one step back~',
    toastShuffle: 'Wasabi kick! Everything swapped!',
    toastSeat: 'One more slot!',
    toastLoadFail: "Couldn't read the last save — let's start fresh~",
    tutorial: 'Tap the bright sushi — 3 of a kind get eaten!',
    level2Intro: "Deluxe Platter begins! Watch the covered tiles~",

    combo: 'COMBO! One more plate!',
    factPrefix: 'Fun fact',

    winTitle: "Perfect combo! Order these when you're seated~",
    tryThis: "Try this once you're seated: {name}",
    todayPick: "TODAY'S PICK",
    dexTitle: "Today's Plate Collection",
    nextLevel: 'Next Stage',
    playAgain: 'Play Again',
    home: 'Home',

    failTitle: 'All slots are full~ Sip some tea and go another round?',
    failBody: 'That was a lovely plate! Try a different order this time~',
    retry: 'One More Round',
    rescue: 'Use an item',

    pauseTitle: 'Taking a break~',
    resume: 'Resume',
    restart: 'Restart this stage',


    phLogo: 'Sushiro logo here\nassets/logo.svg',
    tipBlocked: ' (covered)',
    tileNameHint: 'Hover over a tile to see the dish',
    tileNameHintTouch: 'Press and hold a tile to see the dish',

    foods: {
      salmon:      { facts: ['Salmon gets its orange color from the tiny shrimp-like creatures it eats.', 'Searing salmon melts its fat and doubles the aroma.'] },
      tuna:        { facts: ['Otoro, the tuna belly, is the richest and fattiest cut.', 'Akami is lean red tuna with a clean, fresh taste.'] },
      shrimp:      { facts: ['Sweet shrimp tastes sweetest when nicely chilled.', 'Raw sweet shrimp is soft and gets sweeter as you chew.'] },
      eel:         { facts: ['Eel sauce is slowly simmered from soy sauce and mirin.', 'In Japan, people eat eel on a midsummer day called Doyo no Ushi no Hi.'] },
      tamago:      { facts: ['Tamagoyaki is rolled up layer by layer from thin sheets of egg.', 'The black band around tamago is a strip of nori.'] },
      ikura:       { facts: ['"Gunkan" means battleship — the nori wrap looks like a little boat.', 'Salmon roe pops in your mouth one pearl at a time.'] },
      avocado:     { facts: ['Avocado is so creamy it is nicknamed "butter of the forest".', 'Avocado rolls got popular overseas before showing up in Japan.'] },
      inari:       { facts: ['Inari wraps sushi rice in a sweet-savory fried tofu pouch.', 'It is named after Inari shrines — foxes are said to love fried tofu.'] },
      udon:        { facts: ['Udon noodles are thick and chewy.', 'Kagawa Prefecture is nicknamed "Udon Prefecture".'] },
      chawanmushi: { facts: ['Chawanmushi is a silky steamed egg custard eaten with a spoon.', 'Little surprises like shrimp or ginkgo nuts hide inside.'] },
      karaage:     { facts: ['A squeeze of lemon makes karaage taste brighter.', 'Karaage is usually marinated in soy sauce and ginger first.'] },
      pudding:     { facts: ['The caramel on top is just sugar heated until golden.', 'Chilled pudding is extra smooth.'] },
      matcha:      { facts: ['Matcha is made by grinding whole tea leaves into powder.', "Matcha's gentle bitterness pairs perfectly with sweet ice cream."] },
      dorayaki:    { facts: ['Dorayaki is named after its gong-like shape ("dora" means gong).', 'Dorayaki is filled with sweet red bean paste.'] }
    }
  }
};
