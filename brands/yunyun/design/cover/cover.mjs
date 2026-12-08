import { chromium } from "playwright";
const b = await chromium.launch({ channel: "chrome" });
const p = await b.newPage({ viewport: { width: 1080, height: 1440 } });
await p.goto("file://" + process.cwd() + "/cover.html");
await p.waitForLoadState("networkidle");
await p.screenshot({ path: "cover.png" });
await b.close();
