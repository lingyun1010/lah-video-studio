# 云云AI进化录

Lingyun's own account: helping Sydney local businesses adopt AI and go digital. Call to action is "欢迎私信"; no personal contact details anywhere.

- `assets/outro_ZH_9x16.mov`: 7 s outro with voice-over (Lingyun's final version, 2026-12-08).
- `assets/watermark_badge.png`: logo + name pill, bottom-right.
- `assets/logo.svg`: logo draft (cloud + rising arrow, blue → teal).
- `prompts/notebooklm.md`: NotebookLM instructions; `{{TITLE}}` comes from the source document's `# ` line, `{{FOCUS}}` from `--focus`.
- `design/`: sources of the outro and badge. `outro.html` + `render.mjs` render 7 s of frames, `badge.html` + `badge.mjs` the watermark, `tts.mjs` the voice (Google TTS `cmn-CN-Chirp3-HD-Vindemiatrix`, needs `GOOGLE_TTS_API_KEY`). Run them from this folder with `NODE_PATH=../../../node_modules`. `directions.png` shows the three first directions (B was chosen).

Make a video: `npm run yunyun -- <source.md> --focus "…"` (see the main README).
