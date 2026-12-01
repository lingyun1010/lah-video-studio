import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { config } from "./config.ts";

const run = promisify(execFile);

/** rclone binary: RCLONE_BIN, else Homebrew's path (launchd has a short PATH), else "rclone". */
export function rcloneBin(): string {
  if (process.env.RCLONE_BIN) return process.env.RCLONE_BIN;
  for (const p of ["/usr/local/bin/rclone", "/opt/homebrew/bin/rclone"]) if (fs.existsSync(p)) return p;
  return "rclone";
}

/** "lahdrive:LAH Video Studio" + "2026-12-01_topic" → "lahdrive:LAH Video Studio/2026-12-01_topic" */
export function remoteFolder(remote: string, localFolder: string): string {
  return `${remote.replace(/\/+$/, "")}/${path.basename(localFolder)}`;
}

/** True when the rclone remote named in config.rcloneRemote ("name:path") exists. */
export async function driveConfigured(): Promise<boolean> {
  if (!config.rcloneRemote) return false;
  const name = config.rcloneRemote.split(":")[0] + ":";
  try {
    const { stdout } = await run(rcloneBin(), ["listremotes"]);
    return stdout.split("\n").map((s) => s.trim()).includes(name);
  } catch {
    return false;
  }
}

/** Uploads one delivery folder (video + copy) to Google Drive. Returns the Drive path. */
export async function uploadFolder(localFolder: string): Promise<string> {
  const target = remoteFolder(config.rcloneRemote, localFolder);
  await run(rcloneBin(), ["copy", localFolder, target], { timeout: 30 * 60 * 1000 });
  return target;
}

/** Deletes the videos in a Drive delivery folder (to Drive's trash); the copy text stays. */
export async function deleteRemoteVideos(localFolder: string): Promise<void> {
  const target = remoteFolder(config.rcloneRemote, localFolder);
  await run(rcloneBin(), ["delete", target, "--include", "*.{mp4,mov}"], { timeout: 5 * 60 * 1000 });
}

/** Google Drive file id of the video in a delivery folder (for the player and download link), or null. */
export async function remoteVideoId(localFolder: string): Promise<string | null> {
  const target = remoteFolder(config.rcloneRemote, localFolder);
  const { stdout } = await run(rcloneBin(), ["lsjson", target, "--files-only", "--include", "*.{mp4,mov}"], { timeout: 60 * 1000 });
  return parseVideoId(stdout);
}

/** First file id in `rclone lsjson` output. */
export function parseVideoId(lsjson: string): string | null {
  const files = JSON.parse(lsjson || "[]") as { ID?: string; IsDir?: boolean }[];
  return files.find((f) => !f.IsDir && f.ID)?.ID ?? null;
}
