# STATUS

## Now (2026-12-01)

- MVP committed locally (54250b5 + uncommitted docs). Compose step and web UI verified end to end with a real NotebookLM raw video (test job `test-compose`); NotebookLM driver and Claude calls written but never run.
- 2026-12-01: Claude calls switched from the Anthropic API to the local Claude Code CLI (`claude -p`, subscription; `src/claude-cli.ts`, decision 9). Unit-tested with a fake `claude` binary; not run live yet because the CLI on this Mac is not logged in (`claude auth status` → loggedIn false).
- Next: Lingyun runs `claude auth login` and `npm run login`; then `npm run weekly` (topics) and one real job to check the CLI calls and fix NotebookLM selectors from step screenshots.
