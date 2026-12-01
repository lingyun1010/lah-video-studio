// Weekly topics for the topic-pick page (GitHub Actions, no local database):
//   npm run topics-json -- <out.json>
// Avoids repeats using the titles of earlier pick rounds in site/pick/*/topics.json.
// Output: [{ title, summary, why, title_en, sources, time_sensitive }] (scripts/topic-pick/build_page.py).
import fs from "node:fs";
import path from "node:path";
import { suggestTopics } from "../claude.ts";
import { config } from "../config.ts";

const out = process.argv[2];
if (!out) {
  console.error("Usage: npm run topics-json -- <out.json>");
  process.exit(1);
}

function recentTitles(limit = 20): string[] {
  const dir = path.join(config.siteDir, "pick");
  if (!fs.existsSync(dir)) return [];
  const rounds = fs
    .readdirSync(dir)
    .filter((r) => !r.startsWith("test-"))
    .sort()
    .reverse();
  const titles: string[] = [];
  for (const r of rounds) {
    const file = path.join(dir, r, "topics.json");
    if (!fs.existsSync(file)) continue;
    for (const t of JSON.parse(fs.readFileSync(file, "utf8")) as { title?: string; title_en?: string }[])
      titles.push(t.title_en || t.title || "");
  }
  return titles.filter(Boolean).slice(0, limit);
}

const topics = await suggestTopics(recentTitles());
const page = topics.map((t) => ({
  title: t.title_zh,
  summary: t.core_question,
  why: t.rationale,
  title_en: t.title_en,
  sources: t.sources,
  time_sensitive: t.time_sensitive,
}));
fs.writeFileSync(out, JSON.stringify(page, null, 2) + "\n");
for (const t of page) console.log(`- ${t.title} / ${t.title_en}`);
