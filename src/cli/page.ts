// Re-render (and push, unless PUBLISH_SITE=0) the delivery page of a finished job, without
// re-uploading the video or rewriting the copy:
//   npm run page -- <job-id>
import type { Publishing } from "../claude.ts";
import { getJob, log } from "../db.ts";
import { publishDelivery } from "../delivery-page.ts";

const id = process.argv[2];
const job = id ? getJob(id) : undefined;
if (!job) throw new Error(`Usage: npm run page -- <job-id> (job not found: ${id ?? "none"})`);
const publishing = job.publishing ? (JSON.parse(job.publishing) as Partial<Publishing>) : null;
if (!publishing?.zh || !publishing?.en) throw new Error("Job has no bilingual copy: run npm run deliver -- " + id);
const url = await publishDelivery(job, publishing as Publishing);
log(job.id, `Delivery page: ${url}`);
console.log(url);
