# STATUS

## Now (2026-12-01)

- MVP committed locally (54250b5 + uncommitted docs). Compose step and web UI verified end to end with a real NotebookLM raw video (test job `test-compose`); NotebookLM driver and Claude calls written but never run.
- 2026-12-01: Claude calls switched from the Anthropic API to the local Claude Code CLI (`claude -p`, subscription; `src/claude-cli.ts`, decision 9). Live run after `claude auth login` passed for all three Claude steps: `npm run weekly` (3 topics, 23 s); `writeSourceDoc` on "Turning 65 on the NDIS" (13 searches/fetches of ndis.gov.au, myagedcare.gov.au, health.gov.au; 9.6k chars, 255 s); `writePublishing` (4 platforms, 40 s). Outputs in `data/smoke/` (gitignored). Dates now use local time (`en-CA`), not UTC.
- Not run yet: the web UI job flow (`npm start` → approve → NotebookLM → compose). Next: Lingyun runs `npm run login` (Google sign-in in headed Chrome); then one real job to fix NotebookLM selectors from step screenshots.
