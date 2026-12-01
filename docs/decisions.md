# Decisions

Recorded 2026-12-01 (Lingyun, in the Claude session that built the MVP).

1. **Form**: local website + weekly schedule (launchd), not an Artifact. Reason: NotebookLM has no API for Video Overviews (only the Enterprise audio overview API), so it must be driven by Playwright in a Chrome profile signed in to Lingyun's Google account, which only works locally.
2. **Repo**: separate from homehub (`~/Desktop/lah-video-studio`). Local git only; no GitHub repo yet.
3. **Source material**: Claude researches official Australian sources with web search and writes the source document (SOP Prompt B); the tool uploads it to NotebookLM.
4. **Approval gates**: keep a one-click approval of the source document before generation; the finished video is marked for review before publishing. NotebookLM's own confirmation dialogs are clicked automatically.
5. **Stack**: plain Node 24 + TypeScript via tsx, `node:sqlite`, `node:http`, single static `public/index.html`; Playwright with `channel: "chrome"` (installed Chrome, no bundled browser); ffmpeg.
6. **Compose recipe**: detect NotebookLM's end card as the trailing run of near-uniform frames (signalstats YHIGH−YLOW ≤ 12, ≥ 1 s) in the last 10 s and trim it; scale/pad to 1080×1920 or 1920×1080; `watermark_badge.png` bottom-right (26% / 16% of width, 3% margin); append outro. ZH 9:16 prefers `结尾竖版中文带语音.mov` (has voice-over).
7. **Retention and sharing (updated 2026-12-01)**: each finished video goes with its copy (`文案-中文.txt`, `Copy-English.txt`) into `<DRIVE_SYNC_DIR>/<date_topic_lang_aspect>/` (default `My Drive/LAH Video Studio` via Google Drive for desktop, no OAuth). Lingyun shares that one Drive folder with Love At Home, so they can download while the Mac is off. Videos are deleted after 30 days, locally and in the share folder; the copy text stays. Chosen over a Cloudflare Pages site (more setup) on 2026-12-01.
10. **Bilingual copy (2026-12-01)**: the publishing package is written in both 中文 and English (`{ zh, en }`), switchable in the UI. The source document approval gate stays (Lingyun, 2026-12-01).
8. **Publishing (phase 2, not built)**: WeChat 公众号 via official API into the draft box (needs verified account, AppID/Secret, IP whitelist); 小红书 has no publishing API for normal accounts and browser automation risks a ban, so only "copy text + open creator centre". 视频号 has no publish API.
9. **Claude via subscription (2026-12-01)**: Lingyun does not want an API key. All three Claude calls run the local Claude Code CLI headless (`claude -p --output-format stream-json`, prompt on stdin, `--safe-mode`, only `WebSearch`/`WebFetch` for the source document, `--json-schema` + zod validation for topics and publishing copy). `ANTHROPIC_*` and `CLAUDE*` env vars are stripped from the child so the subscription login is used. `@anthropic-ai/sdk` removed.

