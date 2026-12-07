/**
 * Drives NotebookLM in the user's own Chrome (persistent profile, signed in once with `npm run login`).
 * NotebookLM has no API for Video Overviews, so this clicks through the web UI. Google changes the UI
 * from time to time: every locator below matches English or Chinese labels, and every step saves a
 * screenshot so a broken step is easy to see and fix.
 */
import fs from "node:fs";
import path from "node:path";
import { chromium, type BrowserContext, type Locator, type Page } from "playwright";
import { config, type Aspect, type Language } from "./config.ts";

// NotebookLM was renamed Gemini Notebook: notebooklm.google.com now redirects to notebook.google.com.
const HOME = "https://notebook.google.com/";
const APP_HOST = /^https:\/\/(notebook|notebooklm)\.google\.com\//;

export async function openBrowser(headless = false): Promise<BrowserContext> {
  fs.mkdirSync(config.chromeProfileDir, { recursive: true });
  return chromium.launchPersistentContext(config.chromeProfileDir, {
    channel: "chrome", // the installed Google Chrome: Google sign-in works there
    headless,
    viewport: { width: 1440, height: 900 },
    acceptDownloads: true,
    args: ["--disable-blink-features=AutomationControlled"],
  });
}

export async function isSignedIn(page: Page): Promise<boolean> {
  await page.goto(HOME, { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});
  return APP_HOST.test(page.url()) && !/accounts\.google\.com/.test(page.url());
}

/** First visible element among several candidate locators. */
async function firstVisible(candidates: Locator[], timeoutMs = 15_000): Promise<Locator> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    for (const c of candidates) {
      const loc = c.first();
      if (await loc.isVisible().catch(() => false)) return loc;
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("Element not found");
}

const rx = (...words: string[]) => new RegExp(words.join("|"), "i");

/**
 * Clicks harmless confirmation dialogs (terms notices, "Got it", "Continue") that NotebookLM shows
 * now and then. Never clicks anything that deletes.
 */
async function autoConfirm(page: Page, onProgress: (m: string) => void) {
  const dialog = page.getByRole("dialog");
  if (!(await dialog.first().isVisible().catch(() => false))) return;
  const text = (await dialog.first().innerText().catch(() => "")).slice(0, 300);
  if (/delete|删除|remove|移除/i.test(text)) return;
  const btn = dialog.first().getByRole("button", { name: rx("^got it$", "^continue$", "^ok$", "^accept$", "^i agree$", "知道了", "^继续$", "^确定$", "^确认$", "^同意$") });
  if (await btn.first().isVisible().catch(() => false)) {
    onProgress(`Auto-confirmed dialog: ${text.split("\n")[0]}`);
    await btn.first().click();
  }
}

export interface GenerateInput {
  title: string;
  sourceFile: string; // .txt/.md file to upload as the notebook's source
  instructions: string; // custom focus text for the Video Overview
  language: Language;
  aspect: Aspect;
  outDir: string; // where to save screenshots and the downloaded video
}

export interface GenerateCallbacks {
  onProgress: (msg: string) => void;
  onNotebook?: (url: string) => void;
  onScreenshot?: (file: string) => void;
}

export async function generateVideoOverview(input: GenerateInput, cb: GenerateCallbacks): Promise<string> {
  const ctx = await openBrowser(false);
  const page = ctx.pages()[0] ?? (await ctx.newPage());
  let shot = 0;
  const snap = async (label: string) => {
    const file = path.join(input.outDir, `step-${String(++shot).padStart(2, "0")}-${label}.png`);
    await page.screenshot({ path: file }).catch(() => {});
    cb.onScreenshot?.(file);
  };
  const step = async <T>(label: string, fn: () => Promise<T>): Promise<T> => {
    cb.onProgress(label);
    try {
      await autoConfirm(page, cb.onProgress);
      const out = await fn();
      await snap(label.replace(/\W+/g, "-").toLowerCase().slice(0, 40));
      return out;
    } catch (err) {
      await snap("failed");
      throw new Error(`NotebookLM step failed: ${label} — ${(err as Error).message}`);
    }
  };

  try {
    if (!(await isSignedIn(page))) {
      throw new Error("Not signed in to NotebookLM. Run `npm run login` once and sign in to Google.");
    }

    await step("Create a new notebook", async () => {
      const create = await firstVisible([
        page.getByRole("button", { name: rx("create new", "new notebook", "新建", "创建") }),
        page.getByText(rx("^create new$", "^新建笔记本$")),
      ]);
      await create.click();
      // The URL is /notebook/creating first; wait for the real id.
      await page.waitForURL(/\/notebook\/[0-9a-f]{8}-[0-9a-f-]{27}/, { timeout: 60_000 });
      cb.onNotebook?.(page.url());
    });

    await step("Upload the source document", async () => {
      // The "Add sources" dialog opens automatically for a new notebook, but may take a few
      // seconds to appear: wait for its Upload button, and open the dialog only if it never comes.
      // (The new UI has no <input type=file> until Upload is clicked.)
      const upload = page.getByRole("button", { name: rx("upload", "上传") }).or(page.getByText(rx("^upload files?$", "上传文件", "^upload sources$", "上传来源")));
      const uploadShown = () =>
        upload.first().waitFor({ state: "visible", timeout: 15_000 }).then(() => true, () => false);
      if (!(await uploadShown()) && !(await page.locator('input[type="file"]').count())) {
        const add = await firstVisible([page.getByRole("button", { name: rx("add source", "添加来源", "添加") })]);
        await add.click();
        await uploadShown();
      }
      const chooser = page.waitForEvent("filechooser", { timeout: 10_000 }).catch(() => null);
      if (await upload.first().isVisible().catch(() => false)) await upload.first().click();
      const fc = await chooser;
      if (fc) await fc.setFiles(input.sourceFile);
      else await page.locator('input[type="file"]').first().setInputFiles(input.sourceFile);
      // Wait until the source shows up in the left panel.
      await page
        .getByText(path.basename(input.sourceFile, path.extname(input.sourceFile)), { exact: false })
        .first()
        .waitFor({ timeout: 120_000 });
      await page.keyboard.press("Escape").catch(() => {});
    });

    await step("Open Video Overview options", async () => {
      // Gemini Notebook "luminous" UI (2026-12): clicking the Studio tile opens "Customize Video
      // Overview" (it does not start generating). The old pencil/customise button is hidden by CSS.
      const tile = await firstVisible([
        page.locator('[data-testid="create-artifact-tile"][aria-label="Video Overview"]'),
        page.getByRole("button", { name: rx("^video overview$", "^视频概览$") }),
      ], 30_000);
      // Right after the upload the tile can ignore clicks (source still processing, page still
      // hydrating), so click, wait for the dialog, and retry until it opens.
      const customise = page.getByRole("dialog").filter({ hasText: rx("customi[sz]e video overview", "自定义视频概览") }).first();
      await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});
      const deadline = Date.now() + 120_000;
      for (;;) {
        await autoConfirm(page, cb.onProgress);
        await tile.click().catch(() => {});
        if (await customise.waitFor({ timeout: 10_000 }).then(() => true, () => false)) break;
        if (Date.now() > deadline) throw new Error("Customize Video Overview dialog did not open");
        await page.waitForTimeout(5_000);
      }
    });

    await step("Set format, language and focus", async () => {
      const dialog = page.getByRole("dialog").filter({ hasText: rx("customi[sz]e video overview", "自定义视频概览") }).first();
      // Format: "Short" is the vertical (9:16) video, "Explainer" the landscape (16:9) one.
      const format = input.aspect === "9x16" ? rx("^short", "^短视频") : rx("^explainer", "^讲解");
      const radio = dialog.getByRole("radio", { name: format }).or(dialog.locator("label").filter({ hasText: format }));
      await radio.first().click();
      // Language: a button showing the current language, opening a menu of menuitemradio items.
      const langButton = dialog.locator("button").filter({ has: page.locator("mat-icon", { hasText: "keyboard_arrow_down" }) })
        .filter({ hasNotText: rx("source", "来源") });
      await langButton.first().click();
      const names = input.language === "ZH" ? [/^中文（简体）$/, /^中文/] : [/^English \(Australia\)$/, /^English$/];
      let picked = false;
      for (const name of names) {
        const item = page.getByRole("menuitemradio", { name });
        if (await item.first().isVisible({ timeout: 3_000 }).catch(() => false)) {
          await item.first().click();
          picked = true;
          break;
        }
      }
      if (!picked) {
        await page.keyboard.press("Escape");
        throw new Error(`Language option not found for ${input.language}`);
      }
      // Focus: "Custom topic" + the free-text box.
      await dialog.getByRole("button", { name: rx("^custom topic$", "自定义主题") }).first().click().catch(() => {});
      await dialog.getByRole("textbox", { name: rx("what should the video focus on", "视频.*重点") })
        .or(dialog.locator("textarea")).first().fill(input.instructions);
    });

    await step("Start generating", async () => {
      const dialog = page.getByRole("dialog").filter({ hasText: rx("customi[sz]e video overview", "自定义视频概览") }).first();
      await dialog.getByRole("button", { name: rx("^generate now$", "^立即生成$") }).click();
      await dialog.waitFor({ state: "hidden", timeout: 30_000 });
    });

    const deadline = Date.now() + config.notebooklmTimeoutMs;
    cb.onProgress("NotebookLM is generating the video (this often takes 10–40 minutes)…");
    let lastShot = 0;
    while (Date.now() < deadline) {
      await autoConfirm(page, cb.onProgress);
      const generating = await page.getByText(rx("generating video overview", "正在生成", "generating")).first().isVisible().catch(() => false);
      if (!generating) {
        // A finished Video Overview shows a play button / video element in Studio.
        const ready = await page.locator("video").first().isVisible().catch(() => false)
          || await page.getByRole("button", { name: rx("^play", "播放") }).first().isVisible().catch(() => false);
        if (ready) break;
      }
      if (Date.now() - lastShot > 60_000) {
        await snap("waiting");
        lastShot = Date.now();
      }
      await page.waitForTimeout(15_000);
    }
    if (Date.now() >= deadline) throw new Error("Timed out waiting for NotebookLM to finish the video");

    return await step("Download the video", async () => {
      const more = await firstVisible([
        page.getByRole("button", { name: rx("more", "更多") }).last(),
        page.locator('[aria-label*="more" i]').last(),
      ]);
      const downloadP = page.waitForEvent("download", { timeout: 120_000 });
      await more.click();
      await page.getByRole("menuitem", { name: rx("download", "下载") }).first().click();
      const download = await downloadP;
      const target = path.join(input.outDir, "notebooklm.mp4");
      await download.saveAs(target);
      return target;
    });
  } finally {
    await ctx.close().catch(() => {});
  }
}
