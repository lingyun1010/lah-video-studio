# CLAUDE.md

Local tool (runs only on Lingyun's Mac) that automates Love At Home's weekly educational video workflow: topics → source document (human approval) → NotebookLM Video Overview via Playwright → ffmpeg trim + watermark + outro → download / Google Drive → publishing copy. User guide: `README.md`. Decisions: `docs/decisions.md`. Progress: `STATUS.md`.

## Commands

```bash
npm start             # http://localhost:4310 (binds 127.0.0.1 only)
npm run login         # one-time Google sign-in for data/chrome-profile
npm run compose -- raw.mp4 ZH 9x16 out.mp4 [loveathome|yunyun]
npm run yunyun -- source.md --focus "…"   # 云云AI进化录: own source doc → NotebookLM → yunyun outro
npm run yunyun-page -- post.json --push    # 云云 小红书 copy page → site/yunyun/<slug>/
npm run weekly        # topic suggestions + 7-day cleanup
npm run picked        # make NotebookLM videos for new GitHub topic picks (--dry to list)
npm test && npm run typecheck
```

## Rules

- Never auto-publish to any platform (SOP: human approval before publishing). Drafts only (e.g. WeChat 公众号 draft box).
- Local web UI: the source document must be approved by a human before NotebookLM runs. Topic-pick flow (GitHub pick → `npm run picked` on the Mac): no source-document gate; the finished video goes to Lingyun for review first (`docs/decisions.md` 13, 14).
- NotebookLM auto-confirm must never click delete/remove buttons.
- Ask before installing a launchd job (`scripts/install-weekly.sh`, `scripts/install-picked.sh`) or creating/pushing a GitHub repo.
- Brands live in `brands/<brand>/` (assets + prompts, decision 15). `yunyun` = Lingyun's own account 云云AI进化录: never put Love At Home branding or contact details on it, and vice versa.
- `data/` (db, videos, Chrome profile with Google session) and `.env` are gitignored; never commit them.
