# 问心阁 · 2.4.3

竖屏第一人称的国风问心网页：大殿求签、相馆八字与测字、妈祖庙掷圣杯、星殿星盘与塔罗。纯静态页面，不接 AI 模型，任何静态托管都能直接放。

线上地址：https://wenxinge.surge.sh （用 Surge 命令行发布，步骤见 [DEPLOY.md](DEPLOY.md)）

## 先看这三份

- [DEPLOY.md](DEPLOY.md)：怎么把这一版发到 wenxinge.surge.sh：发哪个文件夹、完整命令、发完怎么核对线上是 2.4.3、缓存、常见错误、怎么退回原版本。Windows 和 Mac 都有。
- [HANDOFF.md](HANDOFF.md)：交接说明。2.0 到 2.4.3 改了什么、代码怎么组织、还有哪些没做完。
- [docs/handoff/](docs/handoff/)：每一版各自的详细交接记录（2.0、2.1、2.2、2.3、2.4）。

## 版本

- 这个分支是 **2.4.3**（2026-12-15）。发布前不用打包，`dist/app.js` 已经是打包好的。
- 原来的版本保留在 `main` 分支，没有改动过，随时可以拿回来（见 DEPLOY.md 第五节）。

## 本地预览

任意静态服务器都行，在这个文件夹里运行：

```
npx serve .
```

然后用浏览器打开它给出的地址。陀螺仪景深和摇一摇需要 HTTPS，并且页面不能放在跨域 iframe 里。

## 目录

- `index.html`：入口
- `dist/app.js`：打包后的主程序（由 `js/` 打包生成，别直接改）
- `js/`：主程序源码；`js/guard.js` 是启动保护和 `?diag` 自检
- `css/`、`fonts/`、`img/`、`audio/`、`voice/`、`video/`、`tarot/`：样式和素材
- `m/`：3D 模型（base64 打包）；`lib/`：three.js、draco 解码器
- `content.js`、`qian.js`、`data.js`、`cezi.js`、`chart.js`、`cities.js`、`lunar.js`、`astronomy.js`：文案、签诗、排盘与天文数据
- `tools/`：打包脚本（`node tools/build.mjs`）和 CSS 兜底脚本
- `glb/`：原始 3D 模型；`dev/`：开发演示页。这两个不上线，`.surgeignore` 已排除

## 许可

测字笔画模板来自 Make Me a Hanzi（见 LICENSE-APL.txt、NOTICE-hanzi.txt），汉字数据见 LICENSE-Unihan.txt。
