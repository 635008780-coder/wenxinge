# 问心阁 · 完整版

竖屏第一人称网页体验（大殿求签、相馆测字、妈祖庙掷圣杯、星殿星盘与塔罗）。纯静态页面，不接 AI 模型。

## 本地运行
任意静态服务器即可，例如：

```
npx serve .
```

然后用手机或浏览器打开首页。陀螺仪景深需要 HTTPS 且页面不在跨域 iframe 里（自己域名或 GitHub Pages 均可）。

## 目录
- `index.html`、`css/`、`js/`：页面与逻辑（js/app.js 流程，js/engine.js 深度浮雕与灵粒，js/rites.js 仪式动画，js/ui.js 对话与纸张）
- `img/`、`video/`、`audio/`、`voice/`、`tarot/`、`fonts/`：素材
- `m/`：3D 模型（base64 打包），`glb/` 为原始模型
- `dev/`：开发用演示页

## 许可
测字笔画模板来自 Make Me a Hanzi（见 LICENSE-APL.txt、NOTICE-hanzi.txt），汉字数据见 LICENSE-Unihan.txt。
