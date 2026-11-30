import fs from "node:fs";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { config, languageName, type Language } from "./config.ts";

const client = new Anthropic();

export function loadPrompt(name: string, vars: Record<string, string>): string {
  const raw = fs.readFileSync(path.join(config.promptsDir, `${name}.md`), "utf8");
  return raw.replace(/\{\{(\w+)\}\}/g, (_, key: string) => vars[key] ?? `{{${key}}}`);
}

export function brandDetails(): string {
  return fs.readFileSync(path.join(config.promptsDir, "brand.md"), "utf8").trim();
}

const today = () => new Date().toISOString().slice(0, 10);

function refusalCheck(msg: { stop_reason: string | null }) {
  if (msg.stop_reason === "refusal") throw new Error("Claude declined this request (stop_reason: refusal)");
  if (msg.stop_reason === "max_tokens") throw new Error("Claude ran out of output tokens");
}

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
  const res = await client.messages.parse({
    model: config.model,
    max_tokens: 16000,
    output_config: { effort: "medium", format: zodOutputFormat(TopicsSchema) },
    messages: [{ role: "user", content: prompt }],
  });
  refusalCheck(res);
  if (!res.parsed_output) throw new Error("Could not parse topic suggestions");
  return res.parsed_output.topics;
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

  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: prompt }];
  // Web search runs server-side; a long research turn can pause (pause_turn) and must be resumed.
  for (let round = 0; round < 5; round++) {
    const stream = client.beta.messages.stream({
      model: config.model,
      max_tokens: 64000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "high" },
      tools: [
        {
          type: "web_search_20260209",
          name: "web_search",
          max_uses: 12,
          user_location: { type: "approximate", country: "AU", city: "Sydney", timezone: "Australia/Sydney" },
        },
      ],
      messages,
    });
    stream.on("contentBlock", (block) => {
      if (block.type === "server_tool_use") {
        const q = (block.input as { query?: string })?.query;
        if (q) onProgress(`Searching: ${q}`);
      }
    });
    const msg = await stream.finalMessage();
    if (msg.stop_reason === "pause_turn") {
      messages.push({ role: "assistant", content: msg.content });
      continue;
    }
    refusalCheck(msg);
    const text = msg.content
      .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
      .map((b) => b.text)
      .join("")
      .trim();
    if (!text) throw new Error("Claude returned an empty source document");
    return text;
  }
  throw new Error("Research did not finish after 5 rounds");
}

// ---------- Publishing package ----------

const PlatformCopy = z.object({
  title: z.string(),
  caption: z.string(),
  cta: z.string(),
  hashtags: z.array(z.string()),
  cover_text: z.string(),
});
const PublishingSchema = z.object({
  youtube: PlatformCopy,
  facebook: PlatformCopy,
  xiaohongshu: PlatformCopy,
  wechat_channels: PlatformCopy,
});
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
  const res = await client.messages.parse({
    model: config.model,
    max_tokens: 16000,
    output_config: { effort: "medium", format: zodOutputFormat(PublishingSchema) },
    messages: [{ role: "user", content: prompt }],
  });
  refusalCheck(res);
  if (!res.parsed_output) throw new Error("Could not parse publishing package");
  return res.parsed_output;
}
