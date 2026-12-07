// Turns topics picked on GitHub (email → pick page) into NotebookLM videos on this Mac (decision 14):
//   npm run picked            run every new pick, then exit (launchd runs this every 15 minutes)
//   npm run picked -- --dry   only list what would run
// Flow per pick: Claude writes the source document (no approval gate) → NotebookLM → compose → copy →
// Drive + delivery page → email to Lingyun (workflow video-made.yml) for review. Never publishes anywhere.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { config } from "../config.ts";
import { createJob, getJob, handledPickRounds, log, recordPickJob } from "../db.ts";
import { draftSourceDoc, generateWithoutReview } from "../pipeline.ts";
import { pendingPicks, readRounds } from "../picks.ts";

const run = promisify(execFile);
/** A pick older than this (Mac was off) is skipped; start it from the web UI instead. */
const MAX_AGE_DAYS = 4;
const dry = process.argv.includes("--dry");

async function notify(kind: "ready" | "failed", title: string, url: string, jobId: string) {
  try {
    await run("gh", ["workflow", "run", "video-made.yml", "-f", `kind=${kind}`, "-f", `title=${title}`, "-f", `url=${url}`], {
      cwd: config.root,
      timeout: 60 * 1000,
    });
    log(jobId, `Email to Lingyun requested (${kind})`);
  } catch (err) {
    log(jobId, `Email request failed (gh workflow run video-made.yml): ${err instanceof Error ? err.message : err}`);
  }
}

const picks = pendingPicks(await readRounds(config.root), handledPickRounds(), new Date(), MAX_AGE_DAYS);
if (!picks.length) console.log("No new topic picks.");
for (const p of picks) {
  console.log(`${dry ? "Would make" : "Making"}: ${p.round} → ${p.topic}`);
  if (dry) continue;
  const job = createJob({ topic: p.topic, core_question: p.coreQuestion, language: "ZH", aspect: "9x16" });
  // Recorded before any work, so a crash or failure is never retried automatically (retry from the web UI).
  recordPickJob(p.round, job.id);
  log(job.id, `Started from topic pick ${p.round}`);
  if (await draftSourceDoc(job.id)) await generateWithoutReview(job.id);
  const done = getJob(job.id)!;
  if (done.status === "done") await notify("ready", p.topic, `${config.siteUrl}/${job.id}/`, job.id);
  else await notify("failed", p.topic, `${config.siteUrl}/pick/${p.round}/`, job.id);
}
