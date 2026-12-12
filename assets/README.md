# 素材说明

游戏里所有食物图案都是代码里的内联 SVG,不需要图片,也没有使用任何角色形象。

| 文件名 | 来源 | 用途 |
|---|---|---|
| `logo.svg` | 寿司郎 Logo,来自维基共享资源 [File:Sushiro.svg](https://commons.wikimedia.org/wiki/File:Sushiro.svg) | 开始页顶部(260×96 显示)和过关页 |

- 想换成别的版本(比如带 “SUSHIRO” 字样的横版),用同名文件 `logo.svg` 覆盖即可;
  如果是 PNG,把 `index.html` 和 `game.js` 里的 `assets/logo.svg` 改成 `assets/logo.png`。
- Logo 是寿司郎的注册商标,只适合课程作业内部使用;公开发布前请先取得授权。

## 配色和盘子

- 品牌红 `--brand-red` = `#B81D23`,取自 Logo 本身的红色,Logo 和按钮是同一种红;在 `style.css` 顶部,改这一处全站生效。
- 开始页的 Logo 放在红色招牌区上,用 CSS 滤镜显示成白色(文件本身没改)。
- 五种盘子在 `game.js` 第 1 节的 `PLATES` 数组(id、中文名、英文名、颜色)。牌本身不画盘子,盘子只出现在菜名那一行和结算页的「● 金盘」文字里,不影响消除。
- 14 道菜品集中在 `game.js` 第 3 节的 `FOODS` 数组(id、中英文名、主色、SVG、盘子),按真实菜单替换时改这里。
- 浏览器控制台运行 `SushiStack.iconSheet(true)`,可把 14 个图标缩到 40px 并转黑白,检验能否一眼区分。
  默认参考台湾门店:奶茶盘 30、红盘 40、银盘 60、金盘 80、黑盘 100;请按你们门店的菜单修改。
