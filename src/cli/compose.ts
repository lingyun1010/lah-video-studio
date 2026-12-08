// Compose a NotebookLM video by hand: npm run compose -- <raw.mp4> <EN|ZH> <9x16|16x9> <out.mp4> [loveathome|yunyun]
import { composeVideo } from "../compose.ts";
import { brands, type Aspect, type Brand, type Language } from "../config.ts";

const [raw, language = "ZH", aspect = "9x16", out = "final.mp4", brand = "loveathome"] = process.argv.slice(2);
if (!raw || !brands.includes(brand as Brand)) {
  console.error(`Usage: npm run compose -- <raw.mp4> <EN|ZH> <9x16|16x9> <out.mp4> [${brands.join("|")}]`);
  process.exit(1);
}
const result = await composeVideo({
  raw,
  language: language as Language,
  aspect: aspect as Aspect,
  out,
  brand: brand as Brand,
  onProgress: (m) => console.log(m),
});
console.log(`Done: ${out} (${result.duration.toFixed(1)}s)`);
