import fs from "node:fs";
import path from "node:path";
import type { PlatformSet, Publishing } from "./claude.ts";
import type { Job } from "./db.ts";

const platformNames: Record<keyof PlatformSet, { zh: string; en: string }> = {
  youtube: { zh: "YouTube", en: "YouTube" },
  facebook: { zh: "Facebook", en: "Facebook" },
  xiaohongshu: { zh: "小红书", en: "Xiaohongshu (RED)" },
  wechat_channels: { zh: "视频号", en: "WeChat Channels" },
};

export const copyFileNames = { zh: "文案-中文.txt", en: "Copy-English.txt" } as const;

/** Folder name for one video: date and topic, safe for Drive and Finder. */
export function deliveryFolderName(job: Pick<Job, "created_at" | "topic" | "language" | "aspect">): string {
  const date = new Date(job.created_at).toLocaleDateString("en-CA");
  const slug = job.topic.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 60);
  return `${date}_${slug}_${job.language}_${job.aspect}`;
}

/** Plain-text copy for all platforms in one language, ready to paste. */
export function formatCopy(p: Publishing, lang: "zh" | "en", topic: string): string {
  const set = p[lang];
  const head = lang === "zh" ? `主题：${topic}\n发布前请先完整看一遍视频，核对事实、数字和联系方式。` : `Topic: ${topic}\nWatch the whole video before publishing; check facts, numbers and contact details.`;
  const labels = lang === "zh"
    ? { title: "标题", caption: "文案", cta: "行动呼吁", tags: "Hashtags", cover: "封面文字" }
    : { title: "Title", caption: "Caption", cta: "Call to action", tags: "Hashtags", cover: "Cover text" };
  const blocks = (Object.keys(platformNames) as (keyof PlatformSet)[]).map((k) => {
    const c = set[k];
    const tags = c.hashtags.map((h) => (h.startsWith("#") ? h : `#${h}`)).join(" ");
    return [
      `==================== ${platformNames[k][lang]} ====================`,
      `【${labels.title}】\n${c.title}`,
      `【${labels.caption}】\n${c.caption}`,
      `【${labels.cta}】\n${c.cta}`,
      `【${labels.tags}】\n${tags}`,
      `【${labels.cover}】\n${c.cover_text}`,
    ].join("\n\n");
  });
  return `${head}\n\n${blocks.join("\n\n\n")}\n`;
}

/**
 * Puts the finished video and the copy (中文 + English) into `<shareDir>/<date_topic>/`.
 * With Google Drive for desktop this folder syncs to Drive, so Love At Home can download from a
 * shared link while this Mac is off. Returns the folder path.
 */
export function deliver(job: Job, publishing: Publishing, shareDir: string): string {
  const folder = path.join(shareDir, deliveryFolderName(job));
  fs.mkdirSync(folder, { recursive: true });
  if (job.final_video && fs.existsSync(job.final_video)) {
    const target = path.join(folder, path.basename(job.final_video));
    if (!fs.existsSync(target)) fs.copyFileSync(job.final_video, target);
  }
  fs.writeFileSync(path.join(folder, copyFileNames.zh), formatCopy(publishing, "zh", job.topic));
  fs.writeFileSync(path.join(folder, copyFileNames.en), formatCopy(publishing, "en", job.topic));
  return folder;
}

/** Deletes the videos in a delivery folder (the copy text stays). */
export function removeDeliveredVideos(folder: string): number {
  if (!folder || !fs.existsSync(folder) || !fs.statSync(folder).isDirectory()) return 0;
  const videos = fs.readdirSync(folder).filter((f) => /\.(mp4|mov)$/i.test(f));
  for (const v of videos) fs.rmSync(path.join(folder, v));
  return videos.length;
}
