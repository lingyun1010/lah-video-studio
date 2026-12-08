import { chromium } from "playwright";
import fs from "node:fs";
const fps = 30, dur = 7;
fs.rmSync("frames", { recursive: true, force: true }); fs.mkdirSync("frames");
const b = await chromium.launch({ channel: "chrome" });
const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
await p.goto("file://" + process.cwd() + "/outro.html");
await p.evaluate(() => document.fonts.ready);
for (let i = 0; i < fps * dur; i++) {
  await p.evaluate((t) => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = t; }), (i / fps) * 1000);
  await p.screenshot({ path: `frames/${String(i).padStart(4, "0")}.png` });
}
await b.close();
