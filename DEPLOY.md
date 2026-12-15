# 问心阁 2.4.3 部署说明（Surge 命令行 → wenxinge.surge.sh）

**先看这五条，最容易出错的都在这里：**

1. **不用打包，不用运行 `npm install` 或 `node tools/build.mjs`。** `dist/app.js` 已经是打包好的 2.4.3，直接发布。
2. **发布的是“能直接看到 `index.html` 的那一层文件夹”**，不是它的上一层，也不是压缩包本身。
3. **用一个全新解压的文件夹发布**，不要把新文件复制进以前的旧文件夹里（旧文件夹里残留的旧文件会混进去）。
4. **命令里一定写上域名**：`surge . wenxinge.surge.sh`。只敲 `surge` 然后一路回车，会被发到一个随机域名上，线上那个地址根本没变。
5. **发完一定按第四节核对版本号**，看到 `2.4.3` 才算发成功。

> **关于账号**：Surge 的登录只在你自己的电脑上、由你本人完成。这个仓库里没有、也不应该有任何密码或令牌。接手的人（包括 Claude）不要索要、保存或替你输入 Surge 的密码。

---

## 一、第一次用要先装的东西（装过就跳到第二节）

需要 **Node.js**（自带 npm）和 **surge** 命令行。

### Windows

1. 打开 https://nodejs.org ，下载 **LTS** 版安装包，一路“下一步”装完。
2. 按 `Win + R`，输入 `cmd`，回车，打开“命令提示符”。建议用命令提示符，不用 PowerShell（原因见第五节）。
3. 检查是否装好，每行回车一次，能看到版本号就对了：
   ```
   node -v
   npm -v
   ```
4. 安装 surge：
   ```
   npm i -g surge
   ```
5. 装完**关掉这个窗口，重新开一个命令提示符**，运行 `surge --version`，能看到版本号就好了。

### Mac

1. 打开 https://nodejs.org ，下载 **LTS** 版的 .pkg 安装包，双击安装。
2. 打开“终端”（`Command + 空格` 搜“终端”）。
3. 检查：
   ```
   node -v
   npm -v
   ```
4. 安装 surge：
   ```
   npm i -g surge
   ```
   如果报 `EACCES` 权限错误，改用 `sudo npm i -g surge`，它会让你输入**这台 Mac 的开机密码**（输入时不显示字符，输完回车）。
5. 运行 `surge --version`，能看到版本号就好了。

---

## 二、拿到 2.4.3 的文件

1. 打开 2.4.3 所在的分支：
   https://github.com/635008780-coder/wenxinge/tree/claude/project-thread-19j4ps
2. 确认页面左上角的分支名是 `claude/project-thread-19j4ps`，**不是 `main`**（main 是旧版本）。
3. 点绿色的 **Code** 按钮 → **Download ZIP**。
4. **解压到一个新的空文件夹**。解压出来的文件夹名字大概是 `wenxinge-claude-project-thread-19j4ps`。
5. 打开它，确认**直接就能看到这些**：`index.html`、`dist`、`js`、`css`、`img`、`audio`、`voice`、`video`、`fonts`、`m`、`lib`、`tarot`。
   如果打开后只看到另一个同名文件夹，就再进一层，**以能直接看到 `index.html` 的那一层为准**。下面说的“网站文件夹”都指这一层。
6. 顺手核对一下拿到的是不是 2.4.3：用记事本打开 `index.html`，里面应该有好几处 `?v=2.4.3`。

也可以用 git：
```
git clone -b claude/project-thread-19j4ps https://github.com/635008780-coder/wenxinge.git wenxinge-2.4.3
```
`wenxinge-2.4.3` 这个文件夹本身就是网站文件夹。

---

## 三、发布

### Windows（命令提示符）

1. 进入网站文件夹。例如它在 D 盘“下载”里：
   ```
   cd /d D:\下载\wenxinge-claude-project-thread-19j4ps
   ```
   小技巧：在资源管理器里打开网站文件夹，在地址栏输入 `cmd` 回车，会直接在这里打开命令提示符。
2. 确认位置对：
   ```
   dir index.html
   ```
   能列出 `index.html` 就对了；显示“找不到文件”说明进错了文件夹，不要继续。
3. 发布（整行照抄，域名不能省）：
   ```
   surge . wenxinge.surge.sh
   ```

### Mac（终端）

1. 输入 `cd `（cd 后面有个空格），把网站文件夹**拖进终端窗口**，回车。
2. 确认位置对：
   ```
   ls index.html
   ```
3. 发布：
   ```
   surge . wenxinge.surge.sh
   ```

### 发布过程中会看到什么

- 没登录时会提示 `email:` 和 `password:`，输入**你自己那个发布过 wenxinge.surge.sh 的 Surge 账号**（密码不显示字符，输完回车）。
- 接着会显示 `project:`（应该是你的网站文件夹路径）和 `domain: wenxinge.surge.sh`。**这两行不对就按 `Ctrl + C` 停下**，回到第 1 步。
- 然后上传。大约 315 个文件、40 MB 左右，一般一两分钟。
  如果显示的文件数只有几个、或者几百 KB，说明发的不是网站文件夹，停下检查。
- 最后看到 **`Success! - Published to wenxinge.surge.sh`** 才算完成。这一步会**直接覆盖**线上的旧版本。

`glb/`、`dev/`、`tools/`、`docs/` 和这些说明文档不会被上传，`.surgeignore` 里已经写好。

---

## 四、发完怎么确认线上就是 2.4.3

**办法 1：看文件（最可靠，手机电脑都行）**

用浏览器打开：
https://wenxinge.surge.sh/dist/app.js?check=1

第一行应该是：
```
/* 问心阁 2.4.3 · 由 tools/build.mjs 从 js/ 打包，别直接改这个文件 */
```
看到 `2.4.0`、`2.2.0` 或别的号码，或者打不开，说明没发成功或发错了文件夹。（后面加 `?check=1` 是为了绕开浏览器缓存。）

**办法 2：命令行**

Windows：
```
curl -s https://wenxinge.surge.sh/ | findstr "v=2.4.3"
```
Mac：
```
curl -s https://wenxinge.surge.sh/ | grep "v=2.4.3"
```
能打印出几行带 `v=2.4.3` 的内容就对了；什么都不打印说明线上不是 2.4.3。

**办法 3：看内容**

- 相馆测字的命帖里，起运写成“出生后×年×个月起运，××××年×月交第一步大运”。
- 星殿解读纸最后不再有“星不说谎，只是说得慢”这类收尾句。

**手机兼容自检**：打开 https://wenxinge.surge.sh/?diag ，等两三秒会弹出自检面板（内核、WebGL2、字体、灵粒模式、出错记录），有问题截图给接手的人。这个面板不显示版本号，版本请用上面的办法 1。

---

## 五、手机上还是旧版？（缓存）

服务器上已经是 2.4.3，但手机显示旧的，通常是缓存。按顺序试：

1. 打开 https://wenxinge.surge.sh/?v=243 （地址后面加一个以前没用过的 `?v=` 数字）。
2. 微信里打开的：右上角 `…` → **刷新**；还不行就把链接复制到手机自带浏览器里打开。
3. 清浏览器缓存：
   - iPhone Safari：设置 → Safari → 清除历史记录与网站数据。
   - 安卓 / 华为浏览器：浏览器设置 → 隐私 → 清除浏览数据（勾选缓存）。
4. 关闭代理 / VPN 再试一次。

发布者自己先用办法 1 确认服务器上是 2.4.3，再去排查手机缓存，不然容易互相怪错。

---

## 六、最常见的部署错误和症状

| 症状 | 多半是什么原因 | 怎么办 |
|---|---|---|
| 打开 wenxinge.surge.sh 显示 404 / “project not found” | 发布的是上一层文件夹（网站在子文件夹里），根目录没有 `index.html` | 进到能直接看到 `index.html` 的那一层再发布 |
| 线上地址完全没变化，但命令行显示 Success | 发布时没写域名，被发到了随机域名（命令行里 `domain:` 那行不是 wenxinge.surge.sh） | 重新运行，命令必须是 `surge . wenxinge.surge.sh` |
| 加载页一直转圈 / 白屏 / 按钮不能点 | 文件不全（解压中断、只拷了一部分），或新旧文件混在一起 | 重新下载、解压到新的空文件夹再发布 |
| 版本号对，但画面、字体、声音异常 | 旧文件夹里残留的旧素材被一起发上去了 | 同上，用全新解压的文件夹 |
| 办法 1 显示的是旧版本号 | 下载成了 `main` 分支，或发布了旧的部署包 | 回到第二节，确认分支名 |
| 手机上是旧版，电脑上是新版 | 手机缓存 | 看第五节 |
| 陀螺仪 / 摇一摇没反应 | 用 `http://` 打开，或在别的网页里嵌套打开 | 一律用 `https://wenxinge.surge.sh` 直接打开；苹果手机第一次会弹授权，要点允许 |
| 有人运行了 `npm run build` 之后页面坏了 | 打包环境不对或 js 源码被改过 | 不需要打包。重新下载原文件发布 |
| `You do not have permission to publish to wenxinge.surge.sh` | 当前登录的不是拥有这个域名的 Surge 账号 | `surge whoami` 看是谁；不对就 `surge logout`，再发布并用正确账号登录 |
| `Invalid email or password` | 邮箱或密码输错 | 确认是当初发布 wenxinge.surge.sh 的那个邮箱，`surge login` 再试 |
| `'surge' 不是内部或外部命令` / `command not found: surge` | surge 没装上，或装完没重开窗口 | 重开命令行窗口；还不行再运行 `npm i -g surge` |
| PowerShell 提示 `无法加载文件 ...surge.ps1，因为在此系统上禁止运行脚本` | PowerShell 的限制 | 改用“命令提示符”（`Win + R` 输入 `cmd`），命令一样 |
| Mac 上 `EACCES: permission denied` | 全局安装需要权限 | `sudo npm i -g surge` |
| 上传到一半报 `ETIMEDOUT`、`ECONNRESET`、`socket hang up` | 网络断了或被代理影响 | 换个网络（比如手机热点），再运行同样的命令；重复发布没有坏处 |

---

## 七、退回原来的版本

原来的版本保留在仓库的 **`main` 分支**，这次更新没有动过它。

1. 打开 https://github.com/635008780-coder/wenxinge （默认显示的就是 `main`），点 **Code → Download ZIP**，解压到新的空文件夹。
2. 进到能直接看到 `index.html` 的那一层，照第三节运行 `surge . wenxinge.surge.sh`。
3. 看到 Success 就退回去了。想再换回 2.4.3，用 2.4.3 的网站文件夹再发布一次即可。

**注意**：`main` 是 12 月 14 日之前上传到仓库的版本。12 月 12 日线上那一版是在另一台电脑上改过后发布的，和 `main` 不一定完全一样。如果想保留“线上现在这一版”，请在发 2.4.3 之前先把那台电脑上的部署文件夹备份一份。

**可选：给原版本打个标签**（从我这边建不了，你在网页上点几下就行）：
仓库页面 → 右侧 **Releases** → **Create a new release** → “Choose a tag” 输入 `v1.0` → **Create new tag** → Target 选 `main` → 标题写“原版本” → **Publish release**。同样的方法可以给 2.4.3 打 `v2.4.3`（Target 选 `claude/project-thread-19j4ps`）。

---

## 八、给接手的人：只有改了代码才需要重新打包

只改素材，或只改 `content.js`、`qian.js` 等数据文件时，**不需要**打包。改了 `js/` 里的任何文件，才需要重新生成 `dist/app.js`：

```
npm i
npm run build
```

改了 CSS 后补兜底：`node tools/css-fallback.mjs css/main.css css/panels.css`

发新版前，把 `index.html` 里所有 `?v=2.4.3` 改成新版本号，`package.json` 的 version 和 `tools/build.mjs` 的 banner 也一起改，发完用第四节核对。
