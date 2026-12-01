// One-time Google sign-in for the Chrome profile the studio uses: npm run login
import { isSignedIn, openBrowser } from "../notebooklm.ts";

const ctx = await openBrowser(false);
const page = ctx.pages()[0] ?? (await ctx.newPage());
let closed = false;
ctx.on("close", () => (closed = true));

if (await isSignedIn(page)) {
  console.log("Already signed in to NotebookLM. The session is saved in data/chrome-profile.");
} else {
  console.log("Sign in to Google in the Chrome window. Waiting up to 10 minutes…");
  // After sign-in Google may land on any page (myaccount, google.com.au, the NotebookLM marketing
  // site), so instead of waiting for one exact URL, re-check NotebookLM every few seconds.
  const deadline = Date.now() + 10 * 60_000;
  let ok = false;
  while (!closed && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 5000));
    if (closed) break;
    if (ctx.pages().some((p) => /accounts\.google\.com/.test(p.url()))) continue; // still signing in
    const probe = await ctx.newPage();
    ok = await isSignedIn(probe).catch(() => false);
    await probe.close().catch(() => {});
    if (ok) break;
  }
  console.log(
    ok
      ? "Signed in. The session is saved in data/chrome-profile."
      : "Not signed in yet. Run `npm run login` again and finish the Google sign-in.",
  );
  if (!ok) process.exitCode = 1;
}
if (!closed) {
  await page.waitForTimeout(3000);
  await ctx.close();
}
