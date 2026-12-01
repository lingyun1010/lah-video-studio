import { describe, expect, it, vi } from "vitest";

vi.mock("./db.ts", () => ({ db: {}, log: () => {} }));
vi.mock("./deliver.ts", () => ({ removeDeliveredVideos: () => 0 }));
vi.mock("./drive-upload.ts", () => ({ driveConfigured: async () => false, deleteRemoteVideos: async () => {} }));
const { expiredJobs } = await import("./retention.ts");

const job = (id: string, updated: string, extra: Record<string, unknown> = {}) =>
  ({ id, updated_at: updated, final_video: `/v/${id}.mp4`, raw_video: null, video_deleted_at: null, ...extra }) as never;

describe("expiredJobs", () => {
  const now = new Date("2026-12-10T00:00:00Z");

  it("selects videos older than the retention window", () => {
    const jobs = [job("old", "2026-12-01T00:00:00Z"), job("new", "2026-12-05T00:00:00Z")];
    expect(expiredJobs(jobs, now, 7).map((j) => j.id)).toEqual(["old"]);
  });

  it("skips jobs already purged or without a video", () => {
    const jobs = [
      job("gone", "2026-11-01T00:00:00Z", { video_deleted_at: "2026-11-09T00:00:00Z" }),
      job("none", "2026-11-01T00:00:00Z", { final_video: null }),
    ];
    expect(expiredJobs(jobs, now, 7)).toEqual([]);
  });
});
