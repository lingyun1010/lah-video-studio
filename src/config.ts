import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = process.env.DATA_DIR || path.join(root, "data");

export const config = {
  root,
  promptsDir: path.join(root, "prompts"),
  publicDir: path.join(root, "public"),
  dataDir,
  dbPath: path.join(dataDir, "studio.db"),
  jobsDir: path.join(dataDir, "jobs"),
  chromeProfileDir: path.join(dataDir, "chrome-profile"),
  assetsDir: process.env.ASSETS_DIR || "/Users/lingyunzhao/Desktop/loveathome",
  driveSyncDir: process.env.DRIVE_SYNC_DIR || "",
  port: Number(process.env.PORT || 4310),
  retentionDays: Number(process.env.RETENTION_DAYS || 7),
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
