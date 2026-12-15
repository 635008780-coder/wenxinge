# 问心阁 2.4 部署说明（Surge 命令行 → wenxinge.surge.sh）

这一版是纯静态网页，不用编译，下载下来直接发布就行。整个过程大约 5 分钟。

> **关于账号**：Surge 的登录只在你自己的电脑上、由你本人完成。这个仓库里没有、也不应该有任何密码或令牌。接手的人（包括 Claude）不要索要、保存或替你输入 Surge 的密码。

---

## 一、第一次用要先装的东西（装过就跳到第二节）

需要 **Node.js**（自带 npm）和 **surge** 命令行。

### Windows

1. 打开 https://nodejs.org ，下载 **LTS** 版安装包，一路“下一步”装完。
2. 按 `Win + R`，输入 `cmd`，回车，打开“命令提示符”。（建议用命令提示符，不用 PowerShell，原因见第四节第 2 条。）
3. 检查是否装好，每行回车一次，能看到版本号就对了：
   ```
   node -v
   npm -v
   ```
4. 安装 surge：
   ```
   npm i -g surge
   ```
5. 装完**关掉这个窗口，重新开一个命令提示符**，再运行 `surge --version`，能看到版本号就好了。

### Mac

1. 打开 https://nodejs.org ，下载 **LTS** 版的 .pkg 安装包，双击安装。
2. 打开“终端”（启动台 → 其他 → 终端，或 `Command + 空格` 搜“终端”）。
3. 检查：
   ```
   node -v
   npm -v
   ```
4. 安装 surge：
   ```
   npm i -g surge
   ```
   如果报 `EACCES` 权限错误，改用：
   ```
   sudo npm i -g surge
   ```
   它会让你输入**这台 Mac 的开机密码**（输入时屏幕不显示字符，输完回车即可）。
5. 运行 `surge --version`，能看到版本号就好了。

---

## 二、拿到 2.4 的文件

二选一。

**办法 A：直接下载压缩包（最简单）**

1. 打开仓库页面，切换到 2.4 所在的分支：
   https://github.com/635008780-coder/wenxinge/tree/claude/project-thread-19j4ps
2. 点绿色的 **Code** 按钮 → **Download ZIP**。
3. 解压。解压出来的文件夹名字大概是 `wenxinge-claude-project-thread-19j4ps`。
4. 打开这个文件夹，确认**里面直接就能看到 `index.html`**。如果先看到的是另一层同名文件夹，就再进一层，以能看到 `index.html` 的那一层为准。

**办法 B：用 git（装了 git 的话）**

```
git clone -b claude/project-thread-19j4ps https://github.com/635008780-coder/wenxinge.git wenxinge-2.4
```

---

## 三、发布

### Windows（命令提示符）

1. 进入第二节那个能看到 `index.html` 的文件夹。例如文件夹在 D 盘“下载”里：
   ```
   cd /d D:\下载\wenxinge-claude-project-thread-19j4ps
   ```
   小技巧：在资源管理器里打开这个文件夹，在地址栏里输入 `cmd` 回车，会直接在这里打开命令提示符。
2. 确认位置对：
   ```
   dir index.html
   ```
   能列出 index.html 就对了；显示“找不到文件”说明进错了文件夹。
3. 发布：
   ```
   surge . wenxinge.surge.sh
   ```

### Mac（终端）

1. 输入 `cd `（cd 后面有个空格），然后把解压出来的文件夹**拖进终端窗口**，回车。
2. 确认位置对：
   ```
   ls index.html
   ```
3. 发布：
   ```
   surge . wenxinge.surge.sh
   ```

### 发布时会发生什么

- 第一次用、或者没登录时，会提示 `email:` 和 `password:`，输入**你自己 Surge 账号**的邮箱和密码（密码不显示字符，输完回车）。
- 然后开始上传，大约 300 多个文件、30 多 MB，网速一般要一两分钟。
- 最后看到 **`Success! - Published to wenxinge.surge.sh`** 就完成了。这一步会**直接覆盖**线上的旧版本。

`glb/`、`dev/`、`tools/`、`docs/` 和说明文档不会被上传，`.surgeignore` 里已经写好。

### 发完检查

1. 手机打开 https://wenxinge.surge.sh ，加载页的按钮能点、能进中堂。
2. 如果手机上还是旧版：在地址后面加 `?v=24` 再打开（https://wenxinge.surge.sh/?v=24 ），或清一下浏览器缓存。
3. 想看兼容情况：打开 https://wenxinge.surge.sh/?diag ，等两三秒会弹出自检面板，可以截图给接手的人。

---

## 四、常见错误

| 看到的提示 | 原因和办法 |
|---|---|
| `'surge' 不是内部或外部命令` / `command not found: surge` | surge 没装上，或装完没重开窗口。重新开一个命令行窗口；还不行就再运行一次 `npm i -g surge`。 |
| PowerShell 里提示 `无法加载文件 ...surge.ps1，因为在此系统上禁止运行脚本` | 这是 PowerShell 的限制。最简单的办法是改用“命令提示符”（`Win + R` 输入 `cmd`），里面同样的命令能用。 |
| `'node' 不是内部或外部命令` / `npm` 找不到 | Node.js 没装好。重装 LTS 版，装完重开窗口。 |
| Mac 上 `EACCES: permission denied` | 用 `sudo npm i -g surge`，输入这台 Mac 的开机密码。 |
| 上传完打开是空白页，或显示 404 / “project not found” | 发布时不在 `index.html` 所在的那一层文件夹。用 `dir index.html`（Mac：`ls index.html`）确认后重新发布。 |
| `You do not have permission to publish to wenxinge.surge.sh` | 当前登录的不是拥有这个域名的 Surge 账号。运行 `surge whoami` 看登录的是谁；不对就 `surge logout`，再重新发布，用正确的账号登录。 |
| 登录失败 / `Invalid email or password` | 邮箱或密码输错。确认用的是当初注册 Surge、发布过 wenxinge.surge.sh 的那个邮箱，运行 `surge login` 再试一次。 |
| 上传到一半报 `ETIMEDOUT`、`ECONNRESET`、`socket hang up` | 网络断了或被代理影响。换个网络（比如手机热点）再运行一次同样的命令即可，重复发布没有坏处。 |
| 手机上还是旧版本 | 缓存。地址后面加 `?v=24`，或清浏览器缓存；微信里打开的话，右上角“刷新”。 |
| 华为/安卓卡在加载页 | 打开 `?diag` 截图发给接手的人；2.0 起已针对这个问题做过修复，但还没有在真机上验证过。 |

---

## 五、出问题了，怎么退回原来的版本

原来的版本保留在仓库的 **`main` 分支**，这次更新没有动过它。

1. 打开 https://github.com/635008780-coder/wenxinge （默认显示的就是 `main`），点 **Code → Download ZIP**，解压。
2. 进到能看到 `index.html` 的那一层文件夹，照第三节同样运行：
   ```
   surge . wenxinge.surge.sh
   ```
3. 看到 Success 就退回去了。想再换回 2.4，用 2.4 的文件夹再发布一次即可。

**说明**：`main` 是 12 月 14 日之前上传到仓库的版本。线上 wenxinge.surge.sh 现在那一版是在另一台电脑上改过后发布的（摇一摇、字体、iOS 粒子等修改），和 `main` 不一定完全一样。如果你想退回的是“线上现在这一版”，那份文件在那台电脑的部署文件夹里，最好在发 2.4 之前先把那个文件夹备份一份。

**可选：给原版本打个标签**（这次我没法从这边建标签，你自己在网页上点几下就行）：
打开仓库 → 右侧 **Releases** → **Create a new release** → “Choose a tag” 输入 `v1.0` → 选 **Create new tag** → Target 选 `main` → 标题写“原版本” → **Publish release**。以后不管分支怎么变，`v1.0` 都指向这一版。

---

## 六、给接手的人：如果改了代码要重新打包

只改素材或 `content.js` 等文案文件时不需要打包。改了 `js/` 里的任何文件，需要重新生成 `dist/app.js`：

```
npm i
npm run build
```

改了 CSS 后补兜底：`node tools/css-fallback.mjs css/main.css css/panels.css`

发新版前，把 `index.html` 里所有 `?v=2.4.0` 改成新版本号（`package.json` 和 `tools/build.mjs` 的 banner 也一起改），免得手机读到旧缓存。
