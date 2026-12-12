# 部署到 GitHub Pages（手机也能用）

这个项目是**纯静态网页**（只有 HTML / CSS / JS / 图片），不需要服务器、Node、数据库或批处理文件，直接放 GitHub Pages 就能用。

- 内置 **6797 个词**：小学/初中基础词 + 高考核心 3500 词 + 六级词汇 3877 个标记词，每个词都有音标、词性、释义、例句和中文翻译；
- 动词带不规则/规则变形（过去式、过去分词、现在分词、第三人称单数），可数名词带单复数，学习卡片直接展示；
- 答完学习题后会展示该词的**固定搭配 / 短语**（4960 个词条带搭配数据）；
- 支持上传 **PDF 试卷**：有文字层直接提取，扫描版逐页 OCR；指定 8 页试卷实测识别词全部进入词库（0 个未收录词），抽查页词准确率 98.5%；
- 不想拍照时，可在「导入」页直接进入**小学·初中基础词 / 高考 3500 词 / 六级词汇**词书，每 20 词一组学习，进度自动保存；
- 「学习」是**带语境例句的四选一**：从 4 个「词性 + 释义」选项里选出正确项，答错会展示句子的中文翻译和相近词对照；
- 支持浏览器直接拍照、图片上传识词、错词记忆曲线复习，学习进度保存在手机/电脑本地。

下面两种方式选一种即可。全程不需要写代码。

---

## 方式一：网页上传（最简单）

1. 登录 GitHub，右上角 **+ → New repository**；
   - Repository name 随便起，例如 `zhanci`；
   - 选择 **Public**（免费账号的 GitHub Pages 需要公开仓库）；
   - 点 **Create repository**。
2. 进入新仓库，点 **uploading an existing file**（或 `Add file → Upload files`）。
3. 打开本地的 `word-app` 文件夹，**把里面的所有文件和文件夹一起拖进浏览器**：
   ```
   index.html、manifest.json、.nojekyll、css/、js/、data/、assets/、icons/
   ```
   > ⚠️ 注意：要上传这些文件夹里面的内容（保持目录结构），不要只传一个 `index.html`，否则页面会没有样式和数据。`dev/` 目录可以不上传，它只是开发脚本。
4. 点 **Commit changes**。
5. 打开仓库 **Settings → Pages**：
   - **Source** 选择 **Deploy from a branch**；
   - **Branch** 选择 **main**，目录选 **/ (root)**，点 **Save**。
6. 等 1~2 分钟，刷新 Settings → Pages 页面，会看到：
   ```
   Your site is live at https://<你的用户名>.github.io/<仓库名>/
   ```
   这就是网站地址，电脑和手机都可以直接打开。

## 方式二：命令行推送（已安装 Git）

项目目录已经初始化好一个 Git 仓库并完成首次提交，只需要：

```bash
cd word-app

# 改成你自己的仓库地址
git remote add origin https://github.com/<你的用户名>/<仓库名>.git
git branch -M main
git push -u origin main
```

推送成功后，同样去 **Settings → Pages** 按上面的第 5 步开启即可。

以后修改了页面/词库，只需要：

```bash
git add -A
git commit -m "update words"
git push
```

GitHub Pages 会自动重新发布（1 分钟左右）。

---

## 手机端使用

1. 用手机浏览器（Safari / Chrome / Edge）打开你的 Pages 地址；
2. **添加到主屏幕**：
   - iPhone Safari：底部分享按钮 → 「添加到主屏幕」；
   - Android Chrome：右上角菜单 → 「添加到主屏幕」/「安装应用」；
3. 安装后图标是绿色的「斩」字，打开后是全屏样式（PWA manifest 已配置）。

手机上的使用流程：
- 「导入」→ 点「📸 直接拍照」→ 浏览器请求摄像头权限时点「允许」→ 对准单词表拍照（默认后置摄像头，可切换前后镜头），拍完自动识词；
- 也可以点「上传图片」从相册选照片，或用「📸 用摄像头直接拍照」再次拍照；
- 识别完成后勾选要背的词 → 「开始学习」；
- 学习、测试、错词复习和进度都保存在手机浏览器本地，关掉再打开还在。

> 摄像头功能需要 **HTTPS**（GitHub Pages 默认提供）并允许浏览器使用摄像头；电脑端同样支持，会调用电脑摄像头。
> 首次图片识词需要联网下载约 4MB 的英文识别数据，之后会走浏览器缓存。如果网络受限，识词可能失败，可以直接用「粘贴文本」导入（学习功能完全可用）。

---

## 常见问题

**1. 打开网址显示 404 / Not Found**
- 确认仓库是 **Public**；
- 确认 Settings → Pages 里已经选了分支并保存；
- 确认地址是 `https://用户名.github.io/仓库名/`（区分大小写，注意结尾的 `/`）；
- 首次发布需要 1~2 分钟，稍等再刷新。

**2. 页面没有样式、按钮没反应**
- 上传时目录结构被破坏：确认仓库里 `css/`、`js/`、`data/`、`assets/`、`icons/` 与 `index.html` 在同一层级；
- 如果是私有仓库，Pages 需要 GitHub Pro 才能使用，建议改成 Public。

**3. 图片识词失败 / 一直转圈**
- 需要联网加载识别引擎（Tesseract.js）；换 Wi-Fi 或稍后重试；
- 项目内置 4 个 CDN 轮流尝试，仍失败时请改用「粘贴文本」；
- 图片尽量清晰、正对、光线充足，纯英文单词表识别效果最好。

**3.1 点「直接拍照」打不开摄像头**
- 确认访问的是 `https://` 地址（GitHub Pages 默认就是 HTTPS）、不是直接双击本地文件；
- 浏览器弹权限时点「允许」；拒绝过的话，在地址栏站点设置里重新开启摄像头权限；
- 电脑检查摄像头是否被其他软件占用；手机检查是否有其他 App 正在使用相机；
- 打不开时用「上传图片」即可，功能完全一样。

**4. 换手机后进度没了**
- 进度存在当前浏览器本地，不跟随 GitHub 账号。在旧设备「我的 → 导出全部数据」，新设备「导入备份」即可。

**5. 想换成自己的域名**
- 仓库 Settings → Pages → Custom domain 填域名，并在域名服务商加 CNAME 解析；
- 启用 HTTPS（GitHub 会自动签证书）。

**6. 以后怎么更新词库 / 页面？**
- 网页方式：在 GitHub 仓库里直接编辑文件或重新上传，Commit 后自动发布；
- 命令行方式：本地修改后 `git push`；
- 修改词库源数据后记得运行 `node dev/build-wordbank.mjs` 重新生成 `js/wordbank.js` 再推送。

---

## 部署文件清单（Checklist）

上传/推送前确认站点根目录包含：

- [x] `index.html`
- [x] `manifest.json`
- [x] `.nojekyll`（可选，建议保留）
- [x] `css/style.css`
- [x] `js/`（wordbank.js、store.js、ocr.js、app.js、demo.js）
- [x] `data/`（part-a ~ part-d，词库源文件）
- [x] `assets/sample-wordlist.jpg`
- [x] `icons/`（PWA 图标）
- [ ] `dev/`（可不传，仅是开发测试脚本）
