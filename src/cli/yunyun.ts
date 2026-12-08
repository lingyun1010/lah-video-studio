// 云云AI进化录 (decision 15): a source document you wrote → NotebookLM Video Overview → compose with the yunyun brand.
// No DB job, no source-document gate, no Google Drive, no delivery page, no git.
//   npm run yunyun -- <source.md> [--focus "这次要讲清楚的点"] [--raw notebooklm.mp4] [--aspect 9x16|16x9]
// Output: data/yunyun/<source file name>/<date>_<title>_ZH_<aspect>.mp4 (+ notebooklm.mp4 and step screenshots).
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { loadPrompt } from "../claude.ts";
import { composeVideo } from "../compose.ts";
import { config, type Aspect } from "../config.ts";
import { generateVideoOverview } from "../notebooklm.ts";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { focus: { type: "string" }, raw: { type: "string" }, aspect: { type: "string", default: "9x16" } },
});
const source = positionals[0];
const aspect = values.aspect as Aspect;
if (!source || !fs.existsSync(source) || !["9x16", "16x9"].includes(aspect)) {
  console.error('Usage: npm run yunyun -- <source.md> [--focus "…"] [--raw notebooklm.mp4] [--aspect 9x16|16x9]');
  process.exit(1);
}

const doc = fs.readFileSync(source, "utf8");
const title = doc.match(/^#\s+(.+)$/m)?.[1].trim() ?? path.basename(source, path.extname(source));
const outDir = path.join(config.dataDir, "yunyun", path.basename(source, path.extname(source)));
fs.mkdirSync(outDir, { recursive: true });
const log = (m: string) => console.log(new Date().toLocaleTimeString(), m);

const raw =
  values.raw ??
  (await generateVideoOverview(
    {
      title: `云云AI进化录 — ${title}`,
      sourceFile: path.resolve(source),
      instructions: loadPrompt(
        "notebooklm",
        { TITLE: title, FOCUS: values.focus?.trim() || "按来源文件的结构讲清楚核心观点，每个观点配一个文中的具体例子。" },
        path.join(config.brandsDir, "yunyun", "prompts"),
      ),
      language: "ZH",
      aspect,
      outDir,
    },
    { onProgress: log, onNotebook: (url) => log(`Notebook: ${url}`) },
  ));
log(`Raw video: ${raw}`);

const slug = title.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 40);
const out = path.join(outDir, `${new Date().toLocaleDateString("en-CA")}_${slug}_ZH_${aspect}.mp4`);
const { duration } = await composeVideo({ raw, language: "ZH", aspect, out, brand: "yunyun", onProgress: log });
console.log(`Done: ${out} (${duration.toFixed(1)}s)`);
