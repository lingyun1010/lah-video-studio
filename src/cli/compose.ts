// Compose a NotebookLM video by hand: npm run compose -- <raw.mp4> <EN|ZH> <9x16|16x9> <out.mp4>
import { composeVideo } from "../compose.ts";
import type { Aspect, Language } from "../config.ts";

const [raw, language = "ZH", aspect = "9x16", out = "final.mp4"] = process.argv.slice(2);
if (!raw) {
  console.error("Usage: npm run compose -- <raw.mp4> <EN|ZH> <9x16|16x9> <out.mp4>");
  process.exit(1);
}
const result = await composeVideo({
  raw,
  language: language as Language,
  aspect: aspect as Aspect,
  out,
  onProgress: (m) => console.log(m),
});
console.log(`Done: ${out} (${result.duration.toFixed(1)}s)`);
