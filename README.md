# LAH Video Studio

把 Love At Home 每周的教育视频流程自动化，在你的 Mac 本地运行：

1. **选题**：每周一 Claude 给出 3 个 home care 选题，你也可以自己输入。
2. **Source document**：Claude 用 web search 查官方来源（My Aged Care、NDIS 等），按 SOP 的 Prompt B 写好资料。**你审核、可直接修改，点「批准」后才继续**（对应 SOP 审核 2）。
3. **NotebookLM**：Playwright 打开你本机的 Chrome（已登录的 Google 账号），完成以下步骤：
   - 新建 notebook，上传资料；
   - 在 Video Overview 里设置语言、比例和 instructions，然后开始生成；
   - 遇到确认弹窗自动点掉（不会点任何删除类按钮）；
   - 生成完成后自动下载。
   页面上会显示进度和 NotebookLM 的实时截图。
4. **剪辑**：ffmpeg 自动识别并裁掉 NotebookLM 结尾的品牌卡，在右下角加 `watermark_badge.png`，再接上对应语言和比例的 outro。
5. **交付**：页面上可以在线播放和下载 MP4。成片和中英文案会自动上传到 Google Drive（见第 6 步）。Claude 同时按 Prompt C 写好 YouTube、Facebook、小红书、视频号的标题、文案和 tags。
6. **共享和保留 30 天**：成片和文案（`文案-中文.txt`、`Copy-English.txt`）放进 `data/share/<日期_主题>/`，再用 rclone 上传到 Google Drive 的 `LAH Video Studio/<日期_主题>/`，把这个 Drive 文件夹共享给 Love At Home 即可。一次性设置：`brew install rclone`，然后 `rclone config create lahdrive drive scope=drive.file`（浏览器里授权）。视频 30 天后自动删除（本地和 Drive），文案保留。补交付或重写文案：`npm run deliver -- <job-id>`。
7. **交付页面**：每个视频生成一个网页 `https://lingyun1010.github.io/lah-video-studio/<job-id>/`（列表：`/lah-video-studio/`），发给 Love At Home 即可。页面上可以在线播放和下载视频（存在 Google Drive，需要用已获共享的 Google 账号登录），显示视频还有多久被删除，并按平台（YouTube、Facebook、小红书、视频号）列出标题、文案、行动呼吁、tags 和封面文字，每段一键复制，中文 / English 可切换。页面由 studio 写到 `site/`，自动 commit 并 push，GitHub Actions 部署到 GitHub Pages（几分钟后生效）。**文案是公开的**（网页不进搜索引擎，但有链接的人都能看）；视频不公开。只重做页面：`npm run page -- <job-id>`；只写文件不 push：`PUBLISH_SITE=0`。

不会自动发布到任何平台。发布前请完整看一遍视频（SOP 审核 3、4）。

## 第一次使用

```bash
npm install
claude auth login         # 用 Claude 订阅登录本机的 Claude Code CLI（只需一次，不需要 API key）
cp .env.example .env      # 按需修改素材目录、Google Drive 文件夹等
npm run login             # 弹出 Chrome，登录一次 Google 账号；登录状态保存在 data/chrome-profile
npm start                 # 打开 http://localhost:4310
```

可选：

- **每周一 08:00 自动生成选题**：`./scripts/install-weekly.sh`（会安装一个 launchd 任务，卸载命令写在脚本开头）。
- **在邮件/选题页选好题后自动用 NotebookLM 做视频**：`./scripts/install-picked.sh`（launchd，Mac 醒着时每 15 分钟检查一次 GitHub 上的新选题；手动跑：`npm run picked`，只看不做：`npm run picked -- --dry`）。这条路不需要批准来源文档，做好后发邮件给 Lingyun 审片（decision 14）。超过 4 天的选题会跳过，请在 web UI 手动做。正在做时不要在 web UI 里同时生成视频（共用一个 Chrome profile）。
- **自动传 Google Drive**：`brew install rclone`，再运行 `rclone config create lahdrive drive scope=drive.file` 并在浏览器里授权。上传目标可以用 `.env` 里的 `RCLONE_REMOTE` 修改（默认 `lahdrive:LAH Video Studio`）。不要用 Google Drive for desktop 的文件夹，studio 写不进去。
- **品牌信息**：在 `brands/loveathome/prompts/brand.md` 里填已核实的电话、邮箱和网址。Claude 写资料和文案时只会用这里的信息。

## 素材

每个品牌一个文件夹（decision 15），都在 git 里：

| 文件夹 | 内容 |
|---|---|
| `brands/loveathome/` | Love At Home：`assets/`（`watermark_badge.png`、`outro_{EN,ZH}_{16x9,9x16}.mp4`、带语音的 `outro_ZH_9x16.mov`）和 `prompts/`（选题、来源文档、NotebookLM、文案） |
| `brands/yunyun/` | 云云AI进化录：`assets/`（结尾 `outro_ZH_9x16.mov`、水印、logo）、`prompts/notebooklm.md`、`design/`（结尾和水印的源文件） |

同一个品牌、语言和画幅，`.mov` 结尾（带语音）优先于 `.mp4`。换结尾就直接替换 `assets/` 里对应的文件。

## 云云AI进化录

自己写好一份来源文档（Markdown，第一行 `# 标题`），然后：

```bash
npm run yunyun -- 来源.md --focus "这次要讲清楚的几点"
```

NotebookLM 生成约 1 分钟的中文竖屏视频，然后剪掉 NotebookLM 片尾，加上云云的水印和结尾。输出在 `data/yunyun/<来源文件名>/`。这条流程不建 job，不传 Google Drive，不生成 delivery page，也不碰 git。已经有 NotebookLM 原片、只想重新剪的话，加 `--raw notebooklm.mp4`。

小红书文案网页（decision 16）：把文案写成 JSON（`slug`、`date`、`topic`、`titles`、`body`、`tags`、`source`），然后：

```bash
npm run yunyun-page -- data/yunyun/<slug>/xhs.json --push
```

页面地址是 `https://lingyun1010.github.io/lah-video-studio/yunyun/<slug>/`，所有文案列表在 `/yunyun/`。页面上只放文案：封面带你的照片，不上传到这个 public repo。

手动剪一个已有的 NotebookLM 视频：

```bash
npm run compose -- raw.mp4 ZH 9x16 final.mp4            # 默认 loveathome；最后加 yunyun 用云云的结尾
```

## Prompts

`brands/loveathome/prompts/` 下的文件来自 SOP，可以直接改：`topics.md`（Prompt A）、`source-doc.md`（Prompt B）、`notebooklm.md`（NotebookLM instructions）、`publishing.md`（Prompt C）、`brand.md`（品牌信息）。

## Claude 是怎么调用的

所有 Claude 步骤（选题、写 source document、写发布文案）都通过本机的 Claude Code CLI 以非交互模式运行（`claude -p`，见 `src/claude-cli.ts`），用的是 `claude auth login` 登录的订阅额度，不需要 `ANTHROPIC_API_KEY`。

- 写 source document 时只开放 `WebSearch` 和 `WebFetch` 两个工具，页面上会显示每次搜索的关键词；选题和文案不开放任何工具。
- 运行时会忽略你的 CLAUDE.md、hooks、plugins 和 MCP 配置（`--safe-mode`），也会去掉环境里的 `ANTHROPIC_*` 变量，避免误用 API key。
- 如果提示没登录，在 terminal 里跑一次 `claude auth login` 再点「重试」。如果 `claude` 不在 PATH 里，在 `.env` 里设 `CLAUDE_BIN`。
- 订阅有用量上限：写一份 source document 大约要几分钟和十几次搜索。

## 已知限制

- NotebookLM 没有生成视频的 API，只能靠 Playwright 点网页。Google 改界面后，`src/notebooklm.ts` 里的选择器可能失效。每一步都会截图存到 `data/jobs/<id>/`，出错时可以看截图定位问题，然后点「重试」。
- 一个 Chrome profile 同一时间只能生成一个视频，任务会自动排队。生成期间电脑不能休眠。
- NotebookLM 画面底部中间的小水印裁不掉，只能裁掉结尾的品牌卡。
- 如果 studio 在生成过程中被重启，正在跑的任务会被标为失败，点「重试」即可：已经下载的原片和已批准的资料都会保留。

## 开发

```bash
npm test          # vitest
npm run typecheck
npm run dev       # 改代码自动重启
```
