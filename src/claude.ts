import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { runClaude, runClaudeJson } from "./claude-cli.ts";
import { config, languageName, type Language } from "./config.ts";

export function loadPrompt(name: string, vars: Record<string, string>, dir = config.promptsDir): string {
  const raw = fs.readFileSync(path.join(dir, `${name}.md`), "utf8");
  return raw.replace(/\{\{(\w+)\}\}/g, (_, key: string) => vars[key] ?? `{{${key}}}`);
}

export function brandDetails(): string {
  return fs.readFileSync(path.join(config.promptsDir, "brand.md"), "utf8").trim();
}

// Local (Sydney) date, YYYY-MM-DD: toISOString() would give the UTC date, which is the previous day before 11am.
const today = () => new Date().toLocaleDateString("en-CA");

// ---------- Weekly topics ----------

const TopicsSchema = z.object({
  topics: z
    .array(
      z.object({
        title_en: z.string(),
        title_zh: z.string(),
        rationale: z.string(),
        core_question: z.string(),
        sources: z.array(z.string()),
        time_sensitive: z.boolean(),
      }),
    )
    .length(3),
});
export type Topics = z.infer<typeof TopicsSchema>["topics"];

export async function suggestTopics(recent: string[]): Promise<Topics> {
  const prompt = loadPrompt("topics", {
    TODAY: today(),
    RECENT_TOPICS: recent.length ? recent.map((t) => `- ${t}`).join("\n") : "(none yet)",
  });
  const res = await runClaudeJson(TopicsSchema, { prompt, model: config.model, effort: "medium" });
  return res.topics;
}

// ---------- Source document (web research) ----------

export async function writeSourceDoc(
  input: { topic: string; coreQuestion: string; language: Language },
  onProgress: (msg: string) => void,
): Promise<string> {
  const prompt = loadPrompt("source-doc", {
    TOPIC: input.topic,
    CORE_QUESTION: input.coreQuestion,
    LANGUAGE: languageName[input.language],
    TODAY: today(),
    BRAND_DETAILS: brandDetails(),
  });

  // Claude Code's WebSearch/WebFetch tools do the research; each search shows up as progress.
  const res = await runClaude({
    prompt,
    model: config.model,
    effort: "high",
    tools: ["WebSearch", "WebFetch"],
    onProgress,
    timeoutMs: 30 * 60 * 1000,
  });
  if (!res.text) throw new Error("Claude returned an empty source document");
  return res.text;
}

// ---------- Publishing package ----------

const PlatformCopy = z.object({
  title: z.string(),
  caption: z.string(),
  cta: z.string(),
  hashtags: z.array(z.string()),
  cover_text: z.string(),
});
const Platforms = z.object({
  youtube: PlatformCopy,
  facebook: PlatformCopy,
  xiaohongshu: PlatformCopy,
  wechat_channels: PlatformCopy,
});
export type PlatformSet = z.infer<typeof Platforms>;
/** The same package in both languages, so the copy can be switched between 中文 and English. */
const PublishingSchema = z.object({ zh: Platforms, en: Platforms });
export type Publishing = z.infer<typeof PublishingSchema>;

export async function writePublishing(input: {
  topic: string;
  language: Language;
  sourceDoc: string;
}): Promise<Publishing> {
  const prompt = loadPrompt("publishing", {
    TOPIC: input.topic,
    LANGUAGE: languageName[input.language],
    BRAND_DETAILS: brandDetails(),
    SOURCE_DOC: input.sourceDoc,
  });
  return runClaudeJson(PublishingSchema, { prompt, model: config.model, effort: "medium" });
}
