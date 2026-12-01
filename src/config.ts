import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = process.env.DATA_DIR || path.join(root, "data");

/** Default share folder: "LAH Video Studio" in Google Drive for desktop's My Drive, if Drive is installed. */
function defaultShareDir(): string {
  const cloud = path.join(os.homedir(), "Library", "CloudStorage");
  const drive = fs.existsSync(cloud) ? fs.readdirSync(cloud).find((d) => d.startsWith("GoogleDrive-")) : undefined;
  return drive ? path.join(cloud, drive, "My Drive", "LAH Video Studio") : "";
}

export const config = {
  root,
  promptsDir: path.join(root, "prompts"),
  publicDir: path.join(root, "public"),
  dataDir,
  dbPath: path.join(dataDir, "studio.db"),
  jobsDir: path.join(dataDir, "jobs"),
  chromeProfileDir: path.join(dataDir, "chrome-profile"),
  assetsDir: process.env.ASSETS_DIR || "/Users/lingyunzhao/Desktop/loveathome",
  /** Finished videos + copy go to <driveSyncDir>/<date_topic>/; share this folder with Love At Home. */
  driveSyncDir: process.env.DRIVE_SYNC_DIR ?? defaultShareDir(),
  port: Number(process.env.PORT || 4310),
  /** Videos (local and in the share folder) are deleted after this many days; the copy text stays. */
  retentionDays: Number(process.env.RETENTION_DAYS || 30),
  model: "claude-opus-5-5",
  /** How long to wait for NotebookLM to finish a Video Overview. */
  notebooklmTimeoutMs: 75 * 60 * 1000,
};

export type Language = "EN" | "ZH";
export type Aspect = "9x16" | "16x9";

export const languageName: Record<Language, string> = {
  EN: "English",
  ZH: "Simplified Chinese (Mandarin narration)",
};
