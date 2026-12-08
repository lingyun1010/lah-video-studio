import { chromium } from "playwright";
const b = await chromium.launch({ channel: "chrome" });
const p = await b.newPage({ deviceScaleFactor: 2 });
await p.goto("file://" + process.cwd() + "/badge.html");
await p.locator("#b").screenshot({ path: "watermark_badge.png", omitBackground: true });
await b.close();
