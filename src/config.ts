import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = process.env.DATA_DIR || path.join(root, "data");


export const config = {
  root,
  /** One folder per brand (decision 15): brands/<brand>/{assets,prompts}. Love At Home is the default. */
  brandsDir: path.join(root, "brands"),
  promptsDir: path.join(root, "brands", "loveathome", "prompts"),
  publicDir: path.join(root, "public"),
  dataDir,
  dbPath: path.join(dataDir, "studio.db"),
  jobsDir: path.join(dataDir, "jobs"),
  chromeProfileDir: path.join(dataDir, "chrome-profile"),
  /** Finished videos + copy go to <shareDir>/<date_topic>/ locally... */
  shareDir: process.env.SHARE_DIR || path.join(dataDir, "share"),
  /** ...and are uploaded with rclone to this Google Drive folder ("remote:path"); share it with Love At Home. */
  rcloneRemote: process.env.RCLONE_REMOTE ?? "lahdrive:LAH Video Studio",
  /** Static delivery pages (GitHub Pages, decision 11) and where they are served. */
  siteDir: path.join(root, "site"),
  siteUrl: (process.env.SITE_URL || "https://lingyun1010.github.io/lah-video-studio").replace(/\/+$/, ""),
  /** Commit and push site/ after each delivery (PUBLISH_SITE=0 to only write the files). */
  publishSite: process.env.PUBLISH_SITE !== "0",
  port: Number(process.env.PORT || 4310),
  /** Videos (local and in the share folder) are deleted after this many days; the copy text stays. */
  retentionDays: Number(process.env.RETENTION_DAYS || 30),
  model: "claude-opus-5-5",
  /** How long to wait for NotebookLM to finish a Video Overview. */
  notebooklmTimeoutMs: 75 * 60 * 1000,
};

export type Language = "EN" | "ZH";
/** loveathome: the Love At Home pipeline. yunyun: Lingyun's own account 云云AI进化录. */
export type Brand = "loveathome" | "yunyun";
export const brands: Brand[] = ["loveathome", "yunyun"];
export type Aspect = "9x16" | "16x9";

export const languageName: Record<Language, string> = {
  EN: "English",
  ZH: "Simplified Chinese (Mandarin narration)",
};
