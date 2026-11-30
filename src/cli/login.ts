// One-time Google sign-in for the Chrome profile the studio uses: npm run login
import { isSignedIn, openBrowser } from "../notebooklm.ts";

const ctx = await openBrowser(false);
const page = ctx.pages()[0] ?? (await ctx.newPage());
if (await isSignedIn(page)) {
  console.log("Already signed in to NotebookLM. You can close this window.");
} else {
  console.log("Sign in to Google in the Chrome window. Waiting up to 10 minutes…");
  await page.waitForURL(/notebooklm\.google\.com\/?($|\?|notebook)/, { timeout: 10 * 60_000 });
  console.log("Signed in. The session is saved in data/chrome-profile.");
}
await page.waitForTimeout(3000);
await ctx.close();
