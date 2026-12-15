# 问心阁 2.0 交接说明（给周三接手的 Claude Code）

基于 artifact「问心阁 · 完整版」1796983669-5986 改出 2.0，发布为同一个 artifact 的新版本（标签 2.0）。
没有动部署、托管、域名、推广；没有碰 GitHub 仓库 635008780-coder/wenxinge，也没有改 wenxinge.surge.sh。

## 一、根本原因（华为/安卓卡在初始页、字体丢失、粒子异常）

1. **新式 CSS 尺寸**：#stage 用 `dvh`，大量用 `cqw/cqh`、`inset`、`color-mix`、无前缀 `backdrop-filter`。
   Chromium 108 以下（华为浏览器、老 WebView）不认 dvh → 舞台宽高为 0 → 看起来卡在黑屏/初始页。
2. **ES 模块写法**：importmap（Chromium 89+）+ 顶层 await（89+/Safari 15）+ `?.`/`??`（80+）。老内核直接不执行主程序。
3. **渲染循环一出错就永久停**：frame() 抛异常后 requestAnimationFrame 不再排，所有过场等待都挂住。
4. **贴图失败没有回调**：TextureLoader 没 onError，某张图没载到就一直等。
5. **iOS 粒子闪烁**：苹果没有 OES_texture_float_linear，FloatType + LinearFilter 的拖尾纹理不完整。部分安卓 GPU 不能往 32 位浮点渲染目标画。
6. **测字缺字**：wenkai.woff2 只含页面用到的 2782 字，测字识别 3755 个常用字，1362 个字会掉成系统字体。
7. **缓存**：多个模块分别缓存，更新后容易新旧混用。

关于 surge：从这里取不到 wenxinge.surge.sh 的响应头（代理不放行），没能核实。按 surge 的默认行为（文件同源、HTML 会重新验证），它不是主因；上面 1、2 两条在任何托管上都会让老浏览器卡住。

## 二、改了什么

| 文件 | 改动 |
|---|---|
| index.html | 去掉 importmap；先载 `js/guard.js`，主程序改为普通脚本 `dist/app.js?v=2.0.0`；css 加 `?v=2.0.0` |
| js/guard.js（新） | ES5 写法。补 globalThis / Object.fromEntries / flat / flatMap / replaceAll / padStart；`?sim=` 测试开关；记录出错；致命错误或 20 秒没进去时在启动页给说明和"重新载入"；没有 WebGL2 直接说明；`?diag` 兼容自检面板 |
| dist/app.js（新，打包产物） | `node tools/build.mjs`，esbuild 打成 IIFE，目标 chrome64 / safari15（iOS 15+，WebGL2 本来就要 15+）。hz_data/hz_dec 仍单独按需加载 |
| tools/build.mjs、package.json（新） | 打包脚本；`npm i && npm run build` |
| tools/css-fallback.mjs（新） | 给 CSS 自动插兜底声明（标 `/*fb*/`）：dvh→vh，cqw/cqh→calc(N*min(1vw,.5625vh))，color-mix→第一个颜色，inset→四边，backdrop-filter 加 -webkit-。可重复运行 |
| css/main.css、css/panels.css | 跑过上面的脚本（main 117 条、panels 8 条兜底）；加扩展字体；加 .spiritFb / #bootErr / #diag 样式；`html.nofont` |
| fonts/wenkai_ext.woff2（新，404KB） | 从霞鹜文楷完整版切出测字/拆字/农历要用、但核心字体没有的 1621 字，按 unicode-range 只在需要时下载。㐆㢆㢟㣎㧜 5 字任何字体都没有 |
| js/engine.js | 能力检测 CAPS（window.__wxgCaps）；灵粒模拟：32 位浮点 → 16 位浮点 → 关掉 GPU 粒子改 DOM 柔光替身；苹果拖尾纹理改 16 位；贴图 onError + 15 秒超时；渲染循环 try/catch，连错 3 次自动降级；点按时同时请求方向和加速度授权 |
| js/app.js | 主流程包进 async 函数（不再顶层 await）；WebGL 创建失败走 __wxgFatal；启动时图片 12 秒、中堂 15 秒超时也会进；ⓘ 里加"兼容自检"按钮；锦囊内联 cqw 加兜底 |
| js/glb.js | 模型脚本 30 秒超时、失败可重试、加 ?v=2.0.0 |
| js/rites.js | 掷圣杯见下 |

## 三、掷圣杯

- 摇 2 下出现"抛 出"按钮，摇到第 3 下自动抛。
- 掌心颠动计数门槛 0.9→0.65，冷却 120ms→200ms（同一下不重复算）。
- 晃手机：按加速度峰值计数（>3.2 m/s²，250ms 冷却），摇够后猛甩（>16）直接抛。
- 往上一划：超过屏幕 16%、400ms 内即抛（原来 30%、220ms）。
- 苹果：进门第一次点按会请求方向+加速度授权；没授权上的，掷杯时显示"开启摇一摇"小按钮。
- 注意：在 claude.ai 的 artifact 预览框里，浏览器不给页面加速度数据，只能用拖动/点按/按钮；独立网页才能晃手机。

## 四、测试开关

- `?diag`：启动 2.5 秒后弹出兼容自检（浏览器内核、舞台尺寸、WebGL2、显卡、灵粒模式、字体、加速度授权、出错记录）。
- `?sim=nofloat` 不用 32 位浮点；`nofloat,nohalf` 关掉 GPU 粒子看替身；`nowebgl` 看无 WebGL 提示；`nofont` 不用网页字体。可以逗号组合。

## 五、做过的检查和没做的

做了：打包产物按 ES2018 语法解析通过；guard.js 按 ES5 解析通过；CSS 用 css-tree 解析 0 错误、规则数不变；字体覆盖重新统计；在桩环境里跑打包产物，所有模块顶层都能执行，WebGL 失败能正确走到提示。

没做：真实浏览器截图。这里的环境没有装浏览器，下载 Chromium 的请求被自动模式拦下了。需要真机确认：
1. 华为/鸿蒙浏览器、安卓微信内打开能进中堂（看 ?diag 舞台尺寸不是 0）。
2. 苹果和安卓上灵粒是否正常、不闪（?diag 看"灵粒模拟"是哪一档）。
3. 掷圣杯摇一摇手感（门槛 3.2 / 16 可能要按真机调）。
4. 测字写生僻一点的常用字，字形是否是文楷。

## 六、另一个 AI 的建议（先记下，没有做）

部署版改动：摇 2 下出按钮、第 3 下自动抛；门槛 0.9→0.65、冷却 90→200ms；强甩直接抛；上划 >16% / 400ms；字体全量子集本地化；iOS 粒子用 HalfFloat；?v=2 缓存标记（这些思路 2.0 都吸收了）。
推广想法：分享卡带二维码（放顶部）、每日/节日签、点灯墙（Supabase）、双人缘分签、小红书/抖音。部署：surge，afraid.org 短域名待定。

## 七、打包

```
npm i
npm run build   # 生成 dist/app.js；改了 js/ 里任何文件都要重跑
node tools/css-fallback.mjs css/main.css css/panels.css   # 改了 CSS 后补兜底
```
发版时把 index.html 里的 `?v=2.0.0` 一起改掉。

## 八、部署（用户自己用 Surge 命令行发布）

线上地址固定为 wenxinge.surge.sh。用户决定只用 Surge 官方命令行，不用 Netlify，也不用第三方 surge MCP（那个只能发到随机域名）。

1. 先按“七、打包”构建好，再把静态文件整理成一个文件夹。只放线上需要的文件：index.html、dist/、js/、css/、fonts/、img/、audio/、voice/、video/、tarot/、lib/、m/，根目录的 *.js 和许可文件。tools/、package.json、node_modules、本交接说明不要放进去。2.0 的成品包在项目文件夹的 问心阁-2.0-部署包/wenxinge-2.0.zip。
2. 装命令行（只需一次）：`npm i -g surge`
3. 在这个文件夹里运行：`surge . wenxinge.surge.sh`
4. 这一步会直接覆盖线上旧版。发版前把 index.html 里的 `?v=` 版本号改掉，免得手机读到旧缓存。
5. 上线后让用户用手机打开 https://wenxinge.surge.sh/?diag ，看自检面板。

账号：登录由用户本人在自己的电脑上完成（第一次运行 surge 时输入邮箱和密码）。Claude 不保存、不索要他的 Surge 密码或令牌，也不替他登录。Claude 能做的是准备好部署文件夹和命令，由用户来跑。
