import fs from "node:fs";
import path from "node:path";
import { loadPrompt, writePublishing, writeSourceDoc } from "./claude.ts";
import { composeVideo } from "./compose.ts";
import { config, languageName } from "./config.ts";
import { createJob, getJob, log, updateJob, type Job } from "./db.ts";
import { deliver } from "./deliver.ts";
import { publishDelivery } from "./delivery-page.ts";
import { driveConfigured, uploadFolder } from "./drive-upload.ts";
import { generateVideoOverview } from "./notebooklm.ts";
import { purgeExpiredVideos } from "./retention.ts";

export const jobDir = (id: string) => path.join(config.jobsDir, id);
export const latestScreenshot = new Map<string, string>();

const fail = (id: string, err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  log(id, `FAILED: ${message}`);
  updateJob(id, { status: "failed", error: message, step: "Failed" });
};

const progress = (id: string) => (msg: string) => {
  log(id, msg);
  updateJob(id, { step: msg });
};

/** Step 1: create the job and have Claude research and write the source document (in the background). */
export function startJob(input: Parameters<typeof createJob>[0]): Job {
  const job = createJob(input);
  void draftSourceDoc(job.id);
  return job;
}

/** Claude researches official sources and writes the source document. Resolves true when it is ready for review. */
export async function draftSourceDoc(id: string): Promise<boolean> {
  const job = getJob(id)!;
  fs.mkdirSync(jobDir(id), { recursive: true });
  try {
    const purged = await purgeExpiredVideos(config.retentionDays);
    if (purged) log(id, `Cleaned up ${purged} expired video(s)`);
    progress(id)("Claude is researching official sources and writing the source document");
    const doc = await writeSourceDoc(
      { topic: job.topic, coreQuestion: job.core_question, language: job.language },
      progress(id),
    );
    updateJob(id, { source_doc: doc, status: "awaiting_approval", step: "Source document ready: review and approve" });
    log(id, "Source document ready for review");
    return true;
  } catch (err) {
    fail(id, err);
    return false;
  }
}

// NotebookLM runs in one Chrome profile, so videos are generated one at a time.
let queue: Promise<void> = Promise.resolve();

/** Step 2 (after a human approves the source document): NotebookLM → compose → copy → deliver. */
export function approveAndGenerate(id: string, editedDoc?: string): Job {
  const job = getJob(id);
  if (!job) throw new Error("Job not found");
  if (job.status !== "awaiting_approval" && job.status !== "failed") throw new Error(`Job is ${job.status}`);
  const doc = editedDoc?.trim() || job.source_doc;
  if (!doc) throw new Error("No source document");
  updateJob(id, { source_doc: doc, status: "generating", error: null, step: "Waiting for NotebookLM (queued)" });
  log(id, "Source document approved");
  void enqueueVideo(id);
  return getJob(id)!;
}

/**
 * Topic-pick flow (decision 14): no source-document gate, the finished video goes to Lingyun for review.
 * Resolves when the job is done or failed.
 */
export async function generateWithoutReview(id: string): Promise<void> {
  updateJob(id, { status: "generating", error: null, step: "Waiting for NotebookLM (queued)" });
  log(id, "Source document not reviewed: started from a GitHub topic pick (decision 14)");
  await enqueueVideo(id);
}

/** Runs NotebookLM → compose → copy → deliver after the jobs already queued. Resolves when this job ends (done or failed). */
export function enqueueVideo(id: string): Promise<void> {
  const next = queue.then(() => runVideo(id));
  queue = next.catch(() => {});
  return next;
}

async function runVideo(id: string) {
  const job = getJob(id)!;
  const dir = jobDir(id);
  fs.mkdirSync(dir, { recursive: true });
  const report = progress(id);
  try {
    let raw = job.raw_video && fs.existsSync(job.raw_video) ? job.raw_video : null;
    if (!raw) {
      // NotebookLM gets the approved document without the draft banner.
      const sourceFile = path.join(dir, `LAH-${job.language}-source.txt`);
      fs.writeFileSync(sourceFile, job.source_doc!.replace(/^DRAFT — NOT APPROVED FOR PUBLICATION\.?\s*/m, ""));
      raw = await generateVideoOverview(
        {
          title: `LAH — ${job.topic} — ${job.language}`,
          sourceFile,
          instructions: loadPrompt("notebooklm", {
            LANGUAGE: languageName[job.language],
            CORE_QUESTION: job.core_question,
          }),
          language: job.language,
          aspect: job.aspect,
          outDir: dir,
        },
        {
          onProgress: report,
          onNotebook: (url) => updateJob(id, { notebook_url: url }),
          onScreenshot: (file) => latestScreenshot.set(id, file),
        },
      );
      updateJob(id, { raw_video: raw });
    }

    let finalPath = job.final_video && fs.existsSync(job.final_video) ? job.final_video : null;
    if (!finalPath) {
      updateJob(id, { status: "composing" });
      const slug = job.topic.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 60);
      finalPath = path.join(dir, `${new Date(job.created_at).toLocaleDateString("en-CA")}_${slug}_${job.language}_${job.aspect}.mp4`);
      await composeVideo({ raw, language: job.language, aspect: job.aspect, out: finalPath, onProgress: report });
      updateJob(id, { final_video: finalPath });
    }

    updateJob(id, { status: "writing_copy" });
    report("Claude is writing titles, captions and hashtags (中文 + English)");
    const publishing = await writePublishing({ topic: job.topic, language: job.language, sourceDoc: job.source_doc! });
    updateJob(id, { publishing: JSON.stringify(publishing) });

    const folder = deliver(getJob(id)!, publishing, config.shareDir);
    updateJob(id, { drive_path: folder });
    report(`Video and copy saved: ${folder}`);
    let step = "Done: review the video before publishing";
    if (await driveConfigured()) {
      try {
        report(`Uploading to Google Drive: ${await uploadFolder(folder)}`);
      } catch (err) {
        // The video is fine locally; upload again later with: npm run deliver -- <job-id>
        log(id, `Google Drive upload failed: ${err instanceof Error ? err.message : err}`);
        step = "Done, but the Google Drive upload failed: run npm run deliver -- " + id;
      }
    } else {
      log(id, "Google Drive not set up (rclone remote missing): video kept locally only");
    }
    updateJob(id, { status: "done", step });
    // Last: the page's deletion date is based on updated_at, so no updateJob after this.
    try {
      log(id, `Delivery page: ${await publishDelivery(getJob(id)!, publishing)}`);
    } catch (err) {
      log(id, `Delivery page failed (run npm run deliver -- ${id}): ${err instanceof Error ? err.message : err}`);
    }
    log(id, "Done");
  } catch (err) {
    fail(id, err);
  }
}

/** Retry from the step that failed (keeps the source document and any downloaded video). */
export function retry(id: string): Job {
  const job = getJob(id);
  if (!job) throw new Error("Job not found");
  if (job.status !== "failed") throw new Error(`Job is ${job.status}`);
  if (!job.source_doc) {
    // Failed while drafting: start drafting again in a fresh job.
    return startJob({ topic: job.topic, core_question: job.core_question, language: job.language, aspect: job.aspect });
  }
  return approveAndGenerate(id);
}
