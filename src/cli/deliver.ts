// Re-write the publishing copy (中文 + English), save video + copy locally, upload to Google Drive
// and publish the delivery page (site/<job-id>/, GitHub Pages):
//   npm run deliver -- <job-id> [--rewrite]
// Without --rewrite, existing bilingual copy is reused; older single-language copy is always rewritten.
import { writePublishing, type Publishing } from "../claude.ts";
import { config } from "../config.ts";
import { getJob, log, updateJob } from "../db.ts";
import { deliver } from "../deliver.ts";
import { publishDelivery } from "../delivery-page.ts";
import { driveConfigured, uploadFolder } from "../drive-upload.ts";

const id = process.argv[2];
const rewrite = process.argv.includes("--rewrite");
const job = id ? getJob(id) : undefined;
if (!job) throw new Error(`Usage: npm run deliver -- <job-id> [--rewrite] (job not found: ${id ?? "none"})`);
if (!job.source_doc) throw new Error("Job has no source document");

let publishing = job.publishing ? (JSON.parse(job.publishing) as Partial<Publishing>) : null;
if (rewrite || !publishing?.zh || !publishing?.en) {
  console.log("Claude is writing the copy (中文 + English)…");
  publishing = await writePublishing({ topic: job.topic, language: job.language, sourceDoc: job.source_doc });
  updateJob(job.id, { publishing: JSON.stringify(publishing) });
}
const folder = deliver(getJob(job.id)!, publishing as Publishing, config.shareDir);
updateJob(job.id, { drive_path: folder });
log(job.id, `Video and copy saved: ${folder}`);
if (!(await driveConfigured())) throw new Error(`rclone remote "${config.rcloneRemote}" not set up: see README (Google Drive)`);
const remote = await uploadFolder(folder);
log(job.id, `Uploaded to Google Drive: ${remote}`);
console.log(remote);
const page = await publishDelivery(getJob(job.id)!, publishing as Publishing);
log(job.id, `Delivery page: ${page}`);
console.log(page);
