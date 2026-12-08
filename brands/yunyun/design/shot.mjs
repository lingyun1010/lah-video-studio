import { chromium } from "playwright";
const b = await chromium.launch({ channel: "chrome" });
const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
await p.goto("file://" + process.cwd() + "/frames.html");
for (const id of ["a", "b", "c"]) await p.locator("#" + id).screenshot({ path: `dir-${id}.png` });
await b.close();
