import fs from "node:fs";
import { db, log, type Job } from "./db.ts";
import { removeDeliveredVideos } from "./deliver.ts";

/** Jobs whose videos are past the retention window and still on disk. */
export function expiredJobs(jobs: Job[], now: Date, retentionDays: number): Job[] {
  const cutoff = now.getTime() - retentionDays * 24 * 60 * 60 * 1000;
  return jobs.filter(
    (j) => !j.video_deleted_at && (j.final_video || j.raw_video) && new Date(j.updated_at).getTime() < cutoff,
  );
}

/** Deletes videos older than the retention window, locally and in the share (Drive) folder. Copy text stays. */
export function purgeExpiredVideos(retentionDays: number, now = new Date()): number {
  const jobs = db.prepare("SELECT * FROM jobs").all() as unknown as Job[];
  const expired = expiredJobs(jobs, now, retentionDays);
  for (const j of expired) {
    for (const f of [j.final_video, j.raw_video]) {
      if (f && fs.existsSync(f)) fs.rmSync(f);
    }
    if (j.drive_path) removeDeliveredVideos(j.drive_path);
    db.prepare("UPDATE jobs SET video_deleted_at = ? WHERE id = ?").run(now.toISOString(), j.id);
    log(j.id, `Deleted video files, local and shared (older than ${retentionDays} days)`);
  }
  return expired.length;
}
