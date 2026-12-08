// 小红书 copy page for 云云AI进化录 (decision 16): npm run yunyun-page -- <post.json> [--push]
// Writes site/yunyun/<slug>/ ; --push commits and pushes site/ so GitHub Pages deploys it.
import fs from "node:fs";
import path from "node:path";
import { publishSite } from "../delivery-page.ts";
import { config } from "../config.ts";
import { writePostSite, XhsPostSchema } from "../yunyun-page.ts";

const [file, flag] = process.argv.slice(2);
if (!file) {
  console.error("Usage: npm run yunyun-page -- <post.json> [--push]");
  process.exit(1);
}
const post = XhsPostSchema.parse(JSON.parse(fs.readFileSync(file, "utf8")));
const dir = writePostSite(config.siteDir, post, path.join(config.brandsDir, "yunyun", "assets", "logo.svg"));
console.log(`Written: ${dir}`);
const url = `${config.siteUrl}/yunyun/${post.slug}/`;
if (flag === "--push") {
  const pushed = await publishSite(config.root, config.siteDir, `site: yunyun 小红书 ${post.slug}`);
  console.log(pushed ? `Pushed. Live in about a minute: ${url}` : "Push failed (see above); the files are written.");
} else {
  console.log(`Not pushed. URL after push: ${url}`);
}
