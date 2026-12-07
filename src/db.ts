import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { config, type Aspect, type Language } from "./config.ts";

export type JobStatus =
  | "drafting" // Claude is writing the source document
  | "awaiting_approval" // source document ready, waiting for a human
  | "generating" // NotebookLM is building the video
  | "composing" // ffmpeg: trim, watermark, outro
  | "writing_copy" // Claude is writing the publishing package
  | "done"
  | "failed";

export interface Job {
  id: string;
  topic: string;
  core_question: string;
  language: Language;
  aspect: Aspect;
  status: JobStatus;
  step: string; // human-readable progress line
  source_doc: string | null;
  notebook_url: string | null;
  raw_video: string | null;
  final_video: string | null;
  drive_path: string | null;
  publishing: string | null; // JSON
  error: string | null;
  created_at: string;
  updated_at: string;
  video_deleted_at: string | null;
}

export interface TopicSuggestion {
  id: number;
  week: string;
  title_en: string;
  title_zh: string;
  rationale: string;
  core_question: string;
  sources: string; // JSON array
  time_sensitive: number;
  created_at: string;
}

fs.mkdirSync(config.dataDir, { recursive: true });
export const db = new DatabaseSync(config.dbPath);

db.exec(`
CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY,
  topic TEXT NOT NULL,
  core_question TEXT NOT NULL,
  language TEXT NOT NULL,
  aspect TEXT NOT NULL,
  status TEXT NOT NULL,
  step TEXT NOT NULL DEFAULT '',
  source_doc TEXT,
  notebook_url TEXT,
  raw_video TEXT,
  final_video TEXT,
  drive_path TEXT,
  publishing TEXT,
  error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  video_deleted_at TEXT
);
CREATE TABLE IF NOT EXISTS job_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_id TEXT NOT NULL,
  at TEXT NOT NULL,
  message TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS topics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  week TEXT NOT NULL,
  title_en TEXT NOT NULL,
  title_zh TEXT NOT NULL,
  rationale TEXT NOT NULL,
  core_question TEXT NOT NULL,
  sources TEXT NOT NULL,
  time_sensitive INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
-- Topic picks from GitHub already turned into a job on this Mac (decision 14).
CREATE TABLE IF NOT EXISTS pick_jobs (
  round TEXT PRIMARY KEY,
  job_id TEXT NOT NULL,
  created_at TEXT NOT NULL
);
`);

const now = () => new Date().toISOString();

export function createJob(input: {
  topic: string;
  core_question: string;
  language: Language;
  aspect: Aspect;
}): Job {
  const id = `${new Date().toLocaleDateString("en-CA")}-${Math.random().toString(36).slice(2, 8)}`;
  db.prepare(
    `INSERT INTO jobs (id, topic, core_question, language, aspect, status, step, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'drafting', 'Queued', ?, ?)`,
  ).run(id, input.topic, input.core_question, input.language, input.aspect, now(), now());
  return getJob(id)!;
}

export function getJob(id: string): Job | undefined {
  return db.prepare("SELECT * FROM jobs WHERE id = ?").get(id) as Job | undefined;
}

export function listJobs(): Job[] {
  return db.prepare("SELECT * FROM jobs ORDER BY created_at DESC LIMIT 50").all() as unknown as Job[];
}

type JobPatch = Partial<Omit<Job, "id" | "created_at">>;

export function updateJob(id: string, patch: JobPatch): Job {
  const keys = Object.keys(patch) as (keyof JobPatch)[];
  if (keys.length) {
    const sets = keys.map((k) => `${k} = ?`).join(", ");
    const values = keys.map((k) => (patch[k] ?? null) as string | null);
    db.prepare(`UPDATE jobs SET ${sets}, updated_at = ? WHERE id = ?`).run(...values, now(), id);
  }
  return getJob(id)!;
}

export function log(jobId: string, message: string) {
  db.prepare("INSERT INTO job_log (job_id, at, message) VALUES (?, ?, ?)").run(jobId, now(), message);
  console.log(`[${jobId}] ${message}`);
}

export function getLog(jobId: string) {
  return db.prepare("SELECT at, message FROM job_log WHERE job_id = ? ORDER BY id").all(jobId) as {
    at: string;
    message: string;
  }[];
}

export function saveTopics(week: string, topics: Omit<TopicSuggestion, "id" | "week" | "created_at">[]) {
  const stmt = db.prepare(
    `INSERT INTO topics (week, title_en, title_zh, rationale, core_question, sources, time_sensitive, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  for (const t of topics) {
    stmt.run(week, t.title_en, t.title_zh, t.rationale, t.core_question, t.sources, t.time_sensitive, now());
  }
}

export function latestTopics(): TopicSuggestion[] {
  const row = db.prepare("SELECT week FROM topics ORDER BY id DESC LIMIT 1").get() as { week: string } | undefined;
  if (!row) return [];
  return db.prepare("SELECT * FROM topics WHERE week = ? ORDER BY id").all(row.week) as unknown as TopicSuggestion[];
}

export function recentTopicTitles(limit = 20): string[] {
  const rows = db
    .prepare("SELECT topic FROM jobs UNION SELECT title_en FROM topics ORDER BY 1 DESC LIMIT ?")
    .all(limit) as { topic: string }[];
  return rows.map((r) => r.topic);
}

export function handledPickRounds(): Set<string> {
  const rows = db.prepare("SELECT round FROM pick_jobs").all() as { round: string }[];
  return new Set(rows.map((r) => r.round));
}

export function recordPickJob(round: string, jobId: string) {
  db.prepare("INSERT INTO pick_jobs (round, job_id, created_at) VALUES (?, ?, ?)").run(round, jobId, now());
}
