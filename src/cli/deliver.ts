// Re-write the publishing copy (中文 + English) and save video + copy to the share folder for one job:
//   npm run deliver -- <job-id> [--rewrite]
// Without --rewrite, existing bilingual copy is reused; older single-language copy is always rewritten.
import { writePublishing, type Publishing } from "../claude.ts";
import { config } from "../config.ts";
import { getJob, log, updateJob } from "../db.ts";
import { deliver } from "../deliver.ts";

const id = process.argv[2];
const rewrite = process.argv.includes("--rewrite");
const job = id ? getJob(id) : undefined;
if (!job) throw new Error(`Usage: npm run deliver -- <job-id> [--rewrite] (job not found: ${id ?? "none"})`);
if (!job.source_doc) throw new Error("Job has no source document");
if (!config.driveSyncDir) throw new Error("No share folder: set DRIVE_SYNC_DIR or install Google Drive for desktop");

let publishing = job.publishing ? (JSON.parse(job.publishing) as Partial<Publishing>) : null;
if (rewrite || !publishing?.zh || !publishing?.en) {
  console.log("Claude is writing the copy (中文 + English)…");
  publishing = await writePublishing({ topic: job.topic, language: job.language, sourceDoc: job.source_doc });
  updateJob(job.id, { publishing: JSON.stringify(publishing) });
}
const folder = deliver(getJob(job.id)!, publishing as Publishing, config.driveSyncDir);
updateJob(job.id, { drive_path: folder });
log(job.id, `Video and copy saved to the share folder: ${folder}`);
console.log(folder);
