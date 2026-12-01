import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { copyFileNames, deliver, deliveryFolderName, formatCopy, removeDeliveredVideos } from "./deliver.ts";

const platform = (s: string) => ({ title: `${s} title`, caption: `${s} caption`, cta: `${s} cta`, hashtags: ["NDIS", "#aged"], cover_text: `${s} cover` });
const set = (s: string) => ({ youtube: platform(s), facebook: platform(s), xiaohongshu: platform(s), wechat_channels: platform(s) });
const publishing = { zh: set("中"), en: set("en") };
const job = (dir: string) =>
  ({
    id: "j1",
    topic: "NDIS 参与者满65岁：必须转到老年护理吗？",
    language: "ZH",
    aspect: "9x16",
    created_at: "2026-12-01T00:00:00Z",
    final_video: path.join(dir, "final.mp4"),
  }) as never;

describe("deliveryFolderName", () => {
  it("uses the local date and a safe topic slug", () => {
    expect(deliveryFolderName(job("/x"))).toBe("2026-12-01_NDIS-参与者满65岁-必须转到老年护理吗_ZH_9x16");
  });
});

describe("formatCopy", () => {
  it("writes every platform in the chosen language with # hashtags", () => {
    const zh = formatCopy(publishing, "zh", "T");
    expect(zh).toContain("小红书");
    expect(zh).toContain("中 caption");
    expect(zh).toContain("#NDIS #aged");
    expect(zh).not.toContain("en caption");
    expect(formatCopy(publishing, "en", "T")).toContain("WeChat Channels");
  });
});

describe("deliver / removeDeliveredVideos", () => {
  it("copies the video and both copy files, then removes only the video", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lah-deliver-"));
    fs.writeFileSync(path.join(dir, "final.mp4"), "video");
    const folder = deliver(job(dir), publishing, path.join(dir, "share"));
    expect(fs.readdirSync(folder).sort()).toEqual([copyFileNames.en, "final.mp4", copyFileNames.zh].sort());
    expect(removeDeliveredVideos(folder)).toBe(1);
    expect(fs.readdirSync(folder).sort()).toEqual([copyFileNames.en, copyFileNames.zh].sort());
    fs.rmSync(dir, { recursive: true });
  });
});
