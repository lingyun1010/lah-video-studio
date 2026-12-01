import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { suggestTopics } from "./claude.ts";
import { config, type Aspect, type Language } from "./config.ts";
import { db, getJob, getLog, latestTopics, listJobs, recentTopicTitles, saveTopics } from "./db.ts";
import { approveAndGenerate, jobDir, latestScreenshot, retry, startJob } from "./pipeline.ts";

// Jobs that were mid-flight when the server stopped cannot resume by themselves: mark them failed so
// the page offers Retry.
db.prepare(
  `UPDATE jobs SET status = 'failed', error = 'Interrupted: the studio was restarted', step = 'Failed'
   WHERE status IN ('drafting', 'generating', 'composing', 'writing_copy')`,
).run();

export async function refreshTopics() {
  const topics = await suggestTopics(recentTopicTitles());
  const week = new Date().toLocaleDateString("en-CA");
  saveTopics(
    week,
    topics.map((t) => ({ ...t, sources: JSON.stringify(t.sources), time_sensitive: t.time_sensitive ? 1 : 0 })),
  );
  return latestTopics();
}

async function readBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const raw = Buffer.concat(chunks).toString("utf8");
  return raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
}

function json(res: http.ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

function sendFile(res: http.ServerResponse, file: string, type: string, downloadName?: string) {
  if (!fs.existsSync(file)) return json(res, 404, { error: "File not found (it may have expired)" });
  const headers: Record<string, string | number> = { "content-type": type, "content-length": fs.statSync(file).size };
  if (downloadName) headers["content-disposition"] = `attachment; filename*=UTF-8''${encodeURIComponent(downloadName)}`;
  res.writeHead(200, headers);
  fs.createReadStream(file).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  const parts = url.pathname.split("/").filter(Boolean);
  try {
    if (req.method === "GET" && url.pathname === "/") {
      return sendFile(res, path.join(config.publicDir, "index.html"), "text/html; charset=utf-8");
    }
    if (req.method === "GET" && url.pathname === "/api/state") {
      return json(res, 200, { topics: latestTopics(), jobs: listJobs(), retentionDays: config.retentionDays, siteUrl: config.siteUrl });
    }
    if (req.method === "POST" && url.pathname === "/api/topics/refresh") {
      return json(res, 200, { topics: await refreshTopics() });
    }
    if (req.method === "POST" && url.pathname === "/api/jobs") {
      const b = await readBody(req);
      const topic = String(b.topic ?? "").trim();
      if (!topic) return json(res, 400, { error: "Topic is required" });
      const job = startJob({
        topic,
        core_question: String(b.core_question ?? "").trim() || topic,
        language: (b.language === "EN" ? "EN" : "ZH") as Language,
        aspect: (b.aspect === "16x9" ? "16x9" : "9x16") as Aspect,
      });
      return json(res, 201, job);
    }
    if (parts[0] === "api" && parts[1] === "jobs" && parts[2]) {
      const id = parts[2];
      const job = getJob(id);
      if (!job) return json(res, 404, { error: "Job not found" });
      if (req.method === "GET" && parts.length === 3) {
        return json(res, 200, { ...job, log: getLog(id), hasScreenshot: latestScreenshot.has(id) });
      }
      if (req.method === "POST" && parts[3] === "approve") {
        const b = await readBody(req);
        return json(res, 200, approveAndGenerate(id, typeof b.source_doc === "string" ? b.source_doc : undefined));
      }
      if (req.method === "POST" && parts[3] === "retry") return json(res, 200, retry(id));
      if (req.method === "GET" && parts[3] === "screenshot") {
        const shot = latestScreenshot.get(id);
        return shot ? sendFile(res, shot, "image/png") : json(res, 404, { error: "No screenshot yet" });
      }
      if (req.method === "GET" && parts[3] === "video" && job.final_video) {
        const dl = url.searchParams.has("download") ? path.basename(job.final_video) : undefined;
        return sendFile(res, job.final_video, "video/mp4", dl);
      }
      if (req.method === "GET" && parts[3] === "source") {
        return sendFile(res, path.join(jobDir(id), `LAH-${job.language}-source.txt`), "text/plain; charset=utf-8");
      }
    }
    json(res, 404, { error: "Not found" });
  } catch (err) {
    json(res, 400, { error: err instanceof Error ? err.message : String(err) });
  }
});

// Local only: the studio drives your signed-in Google account.
server.listen(config.port, "127.0.0.1", () => {
  console.log(`LAH Video Studio: http://localhost:${config.port}`);
});
