// Static delivery pages for Love At Home, published on GitHub Pages (decision 11):
//   site/index.html          list of delivered videos
//   site/<job-id>/index.html one video: Drive player + download link, deletion countdown,
//                            copy per platform in 中文 / English with copy buttons
// The video itself stays in Google Drive; only people the Drive folder is shared with can play it.
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import type { PlatformSet, Publishing } from "./claude.ts";
import { config } from "./config.ts";
import type { Job } from "./db.ts";
import { driveConfigured, remoteVideoId } from "./drive-upload.ts";

const run = promisify(execFile);

export interface DeliveryEntry {
  id: string;
  topic: string;
  language: Job["language"];
  aspect: Job["aspect"];
  date: string; // YYYY-MM-DD (local)
  /** When the video is deleted (local + Drive); the copy stays. */
  expiresAt: string;
  /** Google Drive file id of the video, null when the upload failed or is not set up. */
  driveFileId: string | null;
}

export const platformOrder: (keyof PlatformSet)[] = ["youtube", "facebook", "xiaohongshu", "wechat_channels"];

/** Same rule as retention.ts: the video goes `retentionDays` after the job's last update. */
export function videoExpiresAt(job: Pick<Job, "updated_at">, retentionDays: number): Date {
  return new Date(new Date(job.updated_at).getTime() + retentionDays * 24 * 60 * 60 * 1000);
}

export function deliveryEntry(job: Job, driveFileId: string | null, retentionDays: number): DeliveryEntry {
  return {
    id: job.id,
    topic: job.topic,
    language: job.language,
    aspect: job.aspect,
    date: new Date(job.created_at).toLocaleDateString("en-CA"),
    expiresAt: videoExpiresAt(job, retentionDays).toISOString(),
    driveFileId,
  };
}

export const driveLinks = (id: string) => ({
  preview: `https://drive.google.com/file/d/${encodeURIComponent(id)}/preview`,
  view: `https://drive.google.com/file/d/${encodeURIComponent(id)}/view`,
  download: `https://drive.google.com/uc?export=download&id=${encodeURIComponent(id)}`,
});

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** JSON safe inside <script type="application/json">. */
const jsonForScript = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c");

const STYLE = `
  :root { --bg:#F8F3EE; --card:#fff; --ink:#2E2A27; --muted:#7A6F66; --line:#E7DDD3; --accent:#B5523B; --accent-soft:#F3E3DC; --ok:#3F7D58; --warn:#9A6A12; --warn-soft:#FBF0D9; }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--bg); color:var(--ink); font:16px/1.7 -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Segoe UI", sans-serif; }
  main { max-width:760px; margin:0 auto; padding:32px 16px 64px; }
  a { color:var(--accent); }
  header { display:flex; gap:12px; align-items:flex-start; margin-bottom:20px; }
  header .grow { flex:1; min-width:0; }
  @media (max-width:480px) { header { flex-direction:column-reverse; } header .lang { align-self:flex-end; } }
  header h1 { font-size:22px; line-height:1.4; margin:0 0 4px; text-wrap:balance; }
  header p { margin:0; color:var(--muted); font-size:14px; }
  .lang { flex:none; display:inline-flex; border:1px solid var(--accent); border-radius:999px; overflow:hidden; }
  .lang button { border:0; border-radius:0; min-height:32px; padding:2px 14px; }
  .lang button[aria-pressed="true"] { background:var(--accent); color:#fff; }
  .card { background:var(--card); border:1px solid var(--line); border-radius:14px; padding:16px 18px; margin-bottom:16px; }
  .card h2 { font-size:17px; margin:0 0 10px; }
  .player { position:relative; width:100%; max-width:360px; margin:0 auto 12px; aspect-ratio:9/16; background:#1d1a18; border-radius:10px; overflow:hidden; }
  .player.wide { max-width:none; aspect-ratio:16/9; }
  .player iframe { position:absolute; inset:0; width:100%; height:100%; border:0; }
  .actions { display:flex; flex-wrap:wrap; gap:8px; align-items:center; }
  .note { font-size:13px; color:var(--muted); margin:10px 0 0; }
  .expiry { display:flex; flex-direction:column; gap:2px; background:var(--warn-soft); color:var(--warn); border-radius:10px; padding:10px 14px; margin-bottom:12px; font-size:15px; }
  .expiry strong { font-variant-numeric:tabular-nums; }
  .expiry .meta { color:inherit; opacity:.85; }
  .expiry.gone { background:#EFEAE5; color:var(--muted); }
  .tabs { display:flex; flex-wrap:wrap; gap:6px; margin-bottom:12px; }
  .tabs button[aria-selected="true"] { background:var(--accent); color:#fff; }
  .block { border:1px solid var(--line); border-radius:10px; margin-top:12px; }
  .block-head { display:flex; align-items:center; gap:8px; padding:6px 12px; background:#FBF8F5; border-bottom:1px solid var(--line); border-radius:10px 10px 0 0; }
  .block-head span { font-size:14px; font-weight:600; flex:1; }
  pre { margin:0; padding:12px 14px; white-space:pre-wrap; word-break:break-word; font:inherit; }
  button, .button { font:inherit; font-size:14px; cursor:pointer; border:1px solid var(--accent); background:#fff; color:var(--accent); border-radius:8px; padding:4px 12px; min-height:34px; text-decoration:none; display:inline-flex; align-items:center; }
  button:hover, .button:hover { background:var(--accent-soft); }
  .primary { background:var(--accent); color:#fff; }
  .primary:hover { background:var(--accent); filter:brightness(.95); }
  .done { border-color:var(--ok) !important; color:var(--ok) !important; background:#EAF4EE !important; }
  ul.videos { list-style:none; margin:0; padding:0; }
  ul.videos li { background:var(--card); border:1px solid var(--line); border-radius:14px; margin-bottom:10px; }
  ul.videos a { display:grid; grid-template-columns:auto 1fr; column-gap:14px; row-gap:2px; align-items:baseline; padding:14px 18px; color:inherit; text-decoration:none; }
  ul.videos a:hover .title { color:var(--accent); }
  .date { flex:none; font-size:13px; font-weight:600; color:var(--accent); background:var(--accent-soft); padding:2px 10px; border-radius:999px; font-variant-numeric:tabular-nums; }
  .title { font-weight:600; min-width:0; }
  .meta { font-size:13px; color:var(--muted); }
  ul.videos .meta { grid-column:2; }
  footer { color:var(--muted); font-size:13px; margin-top:24px; }
  :focus-visible { outline:2px solid var(--accent); outline-offset:2px; }
`;

/** Shared client code: copy to clipboard and the 中文/English switch (remembered across pages). */
const CLIENT_COMMON = `
  const UI_LANG_KEY = "lah-delivery-lang";
  async function copyText(text, btn, doneLabel) {
    try { await navigator.clipboard.writeText(text); }
    catch { const ta = document.createElement("textarea"); ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove(); }
    const label = btn.textContent; btn.textContent = doneLabel; btn.classList.add("done");
    setTimeout(() => { btn.textContent = label; btn.classList.remove("done"); }, 1500);
  }
  function el(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) { if (k === "class") n.className = v; else if (k.startsWith("on")) n[k] = v; else n.setAttribute(k, v); }
    n.append(...kids.filter((k) => k != null));
    return n;
  }
  function initialLang(fallback) {
    const h = location.hash.slice(1); if (h === "zh" || h === "en") return h;
    const s = localStorage.getItem(UI_LANG_KEY); return s === "zh" || s === "en" ? s : fallback;
  }
  function bindLangSwitch(lang, onChange) {
    const btns = document.querySelectorAll(".lang button");
    const set = (l) => { lang = l; localStorage.setItem(UI_LANG_KEY, l); document.documentElement.lang = l === "zh" ? "zh-CN" : "en";
      btns.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lang === l))); onChange(l); };
    btns.forEach((b) => (b.onclick = () => set(b.dataset.lang)));
    set(lang);
  }
  function remaining(ms, l) {
    const d = Math.floor(ms / 864e5), h = Math.floor((ms % 864e5) / 36e5), m = Math.floor((ms % 36e5) / 6e4);
    if (l === "zh") return d > 0 ? d + " 天 " + h + " 小时" : h > 0 ? h + " 小时 " + m + " 分钟" : m + " 分钟";
    const p = (n, w) => n + " " + w + (n === 1 ? "" : "s");
    return d > 0 ? p(d, "day") + " " + p(h, "hour") : h > 0 ? p(h, "hour") + " " + p(m, "minute") : p(m, "minute");
  }
  function fmtDate(iso, l) { return new Date(iso).toLocaleString(l === "zh" ? "zh-CN" : "en-AU", { dateStyle: "long", timeStyle: "short" }); }
`;

const langSwitch = `<div class="lang" role="group" aria-label="Language / 语言"><button type="button" data-lang="zh">中文</button><button type="button" data-lang="en">English</button></div>`;

function shell(title: string, body: string): string {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<meta name="robots" content="noindex,nofollow" />
<meta name="referrer" content="no-referrer" />
<title>${esc(title)}</title>
<style>${STYLE}</style>
</head>
<body>
${body}
</body>
</html>
`;
}

/** One video's delivery page. All text is rendered client-side from the embedded JSON so 中文/English can switch. */
export function renderDeliveryPage(entry: DeliveryEntry, publishing: Publishing): string {
  const data = { entry, publishing, platformOrder, links: entry.driveFileId ? driveLinks(entry.driveFileId) : null };
  const body = `<main>
  <header>
    <div class="grow"><h1 id="topic">${esc(entry.topic)}</h1><p id="sub"></p></div>
    ${langSwitch}
  </header>
  <section class="card" id="video"></section>
  <section class="card" id="copy"></section>
  <footer><a href="../" id="back"></a></footer>
</main>
<script type="application/json" id="data">${jsonForScript(data)}</script>
<script>
${CLIENT_COMMON}
  const { entry, publishing, platformOrder, links } = JSON.parse(document.getElementById("data").textContent);
  const T = {
    zh: { sub: (e) => e.date + " · 视频语言 " + (e.language === "ZH" ? "中文" : "英文") + " · " + (e.aspect === "9x16" ? "竖屏 9:16" : "横屏 16:9"),
      video: "视频", download: "下载 MP4", open: "在 Google Drive 打开",
      left: "视频还有", leftAfter: "就会被删除", at: "删除时间：", gone: "视频已于 {d} 删除（Google Drive 和本地）。下面的文案仍然可用。",
      access: "视频存在 Love At Home 的 Google Drive 共享文件夹里：请用已获共享的 Google 账号登录后播放或下载。删除后文案仍保留在这个页面。",
      noVideo: "这个视频没有上传到 Google Drive，请联系 Lingyun 获取文件。",
      review: "发布前请完整看一遍视频，核对事实、数字和联系方式。",
      copy: "各平台文案", copyBtn: "复制", copied: "已复制 ✓", copyAll: "复制这个平台的全部",
      platforms: { youtube: "YouTube", facebook: "Facebook", xiaohongshu: "小红书", wechat_channels: "视频号" },
      fields: { title: "标题", caption: "文案", cta: "行动呼吁", hashtags: "话题标签", cover_text: "封面文字" },
      back: "← 全部视频" },
    en: { sub: (e) => e.date + " · Narration in " + (e.language === "ZH" ? "Chinese" : "English") + " · " + (e.aspect === "9x16" ? "vertical 9:16" : "landscape 16:9"),
      video: "Video", download: "Download MP4", open: "Open in Google Drive",
      left: "The video will be deleted in", leftAfter: "", at: "Deletion time: ", gone: "The video was deleted on {d} (Google Drive and local copy). The copy below is still available.",
      access: "The video is in Love At Home's shared Google Drive folder: sign in with a Google account the folder is shared with to play or download it. The copy stays on this page after the video is deleted.",
      noVideo: "This video was not uploaded to Google Drive; ask Lingyun for the file.",
      review: "Watch the whole video before publishing; check facts, numbers and contact details.",
      copy: "Copy for each platform", copyBtn: "Copy", copied: "Copied ✓", copyAll: "Copy everything for this platform",
      platforms: { youtube: "YouTube", facebook: "Facebook", xiaohongshu: "Xiaohongshu (RED)", wechat_channels: "WeChat Channels" },
      fields: { title: "Title", caption: "Caption", cta: "Call to action", hashtags: "Hashtags", cover_text: "Cover text" },
      back: "← All videos" },
  };
  const fieldOrder = ["title", "caption", "cta", "hashtags", "cover_text"];
  let lang = initialLang(entry.language === "EN" ? "en" : "zh");
  let platform = platformOrder[0];
  let player = null; // keep the iframe across language switches so playback is not interrupted

  const fieldText = (c, f) => f === "hashtags" ? c.hashtags.map((h) => (h.startsWith("#") ? h : "#" + h)).join(" ") : c[f];

  function renderVideo() {
    const t = T[lang], box = document.getElementById("video"), expires = new Date(entry.expiresAt), left = expires - Date.now();
    box.replaceChildren(el("h2", {}, t.video));
    if (left <= 0) { box.append(el("div", { class: "expiry gone" }, t.gone.replace("{d}", fmtDate(entry.expiresAt, lang)))); return; }
    box.append(el("div", { class: "expiry", role: "status" },
      el("span", {}, t.left + " ", el("strong", { id: "left" }, remaining(left, lang)), t.leftAfter ? " " + t.leftAfter : ""),
      el("span", { class: "meta" }, t.at + fmtDate(entry.expiresAt, lang))));
    if (!links) { box.append(el("p", {}, t.noVideo)); return; }
    player ||= el("div", { class: "player" + (entry.aspect === "16x9" ? " wide" : "") },
      el("iframe", { src: links.preview, allow: "autoplay; fullscreen", allowfullscreen: "", title: entry.topic, loading: "lazy" }));
    box.append(player,
      el("div", { class: "actions" },
        el("a", { class: "button primary", href: links.download, rel: "noreferrer" }, t.download),
        el("a", { class: "button", href: links.view, target: "_blank", rel: "noreferrer" }, t.open)),
      el("p", { class: "note" }, t.access),
      el("p", { class: "note" }, t.review));
  }

  function renderCopy() {
    const t = T[lang], box = document.getElementById("copy"), c = publishing[lang][platform];
    const tabs = el("div", { class: "tabs", role: "tablist" }, ...platformOrder.map((p) =>
      el("button", { type: "button", role: "tab", "aria-selected": String(p === platform), onclick: () => { platform = p; renderCopy(); } }, t.platforms[p])));
    const all = fieldOrder.map((f) => "【" + t.fields[f] + "】\\n" + fieldText(c, f)).join("\\n\\n");
    const allBtn = el("button", { type: "button", class: "primary" }, t.copyAll);
    allBtn.onclick = () => copyText(all, allBtn, t.copied);
    box.replaceChildren(el("h2", {}, t.copy), tabs, el("div", { class: "actions" }, allBtn),
      ...fieldOrder.map((f) => {
        const text = fieldText(c, f), b = el("button", { type: "button" }, t.copyBtn);
        b.onclick = () => copyText(text, b, t.copied);
        return el("div", { class: "block" }, el("div", { class: "block-head" }, el("span", {}, t.fields[f]), b), el("pre", {}, text));
      }));
  }

  bindLangSwitch(lang, (l) => {
    lang = l;
    document.getElementById("topic").textContent = l === "en" ? publishing.en.youtube.title : entry.topic;
    document.getElementById("sub").textContent = T[l].sub(entry);
    document.getElementById("back").textContent = T[l].back;
    renderVideo(); renderCopy();
  });
  setInterval(() => {
    const n = document.getElementById("left"), left = new Date(entry.expiresAt) - Date.now();
    if (left <= 0) renderVideo(); else if (n) n.textContent = remaining(left, lang);
  }, 30000);
</script>`;
  return shell(`${entry.topic} · Love At Home`, body);
}

/** The list of all delivered videos, newest first. */
export function renderIndex(entries: DeliveryEntry[]): string {
  const sorted = [...entries].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  const body = `<main>
  <header>
    <div class="grow"><h1 id="h1">Love At Home · 视频交付</h1><p id="sub"></p></div>
    ${langSwitch}
  </header>
  <ul class="videos" id="list"></ul>
</main>
<script type="application/json" id="data">${jsonForScript(sorted)}</script>
<script>
${CLIENT_COMMON}
  const entries = JSON.parse(document.getElementById("data").textContent);
  const T = {
    zh: { h1: "Love At Home · 视频交付", sub: "点开一个视频：在线播放、下载 MP4，并复制各平台文案。视频会在到期后自动删除，文案保留。", left: (r) => "还有 " + r + " 删除", gone: "视频已删除，文案仍在", empty: "还没有视频。" },
    en: { h1: "Love At Home · Video delivery", sub: "Open a video to play it, download the MP4 and copy the text for each platform. Videos are deleted when they expire; the copy stays.", left: (r) => "deleted in " + r, gone: "video deleted, copy kept", empty: "No videos yet." },
  };
  bindLangSwitch(initialLang("zh"), (l) => {
    const t = T[l];
    document.getElementById("h1").textContent = t.h1;
    document.getElementById("sub").textContent = t.sub;
    const list = document.getElementById("list");
    list.replaceChildren(...entries.map((e) => {
      const left = new Date(e.expiresAt) - Date.now();
      return el("li", {}, el("a", { href: e.id + "/" }, el("span", { class: "date" }, e.date), el("span", { class: "title" }, e.topic),
        el("span", { class: "meta" }, left > 0 ? t.left(remaining(left, l)) : t.gone)));
    }));
    if (!entries.length) list.append(el("li", {}, el("p", { class: "note", style: "padding:14px 18px;margin:0" }, t.empty)));
  });
</script>`;
  return shell("Love At Home · 视频交付", body);
}

const MANIFEST = "videos.json";

/** Writes site/<id>/index.html, updates site/videos.json and site/index.html. Returns the page path. */
export function writeDeliverySite(siteDir: string, entry: DeliveryEntry, publishing: Publishing): string {
  const manifestPath = path.join(siteDir, MANIFEST);
  const entries: DeliveryEntry[] = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, "utf8")) : [];
  const next = [...entries.filter((e) => e.id !== entry.id), entry];
  const pageDir = path.join(siteDir, entry.id);
  fs.mkdirSync(pageDir, { recursive: true });
  const page = path.join(pageDir, "index.html");
  fs.writeFileSync(page, renderDeliveryPage(entry, publishing));
  fs.writeFileSync(manifestPath, JSON.stringify(next, null, 2) + "\n");
  fs.writeFileSync(path.join(siteDir, "index.html"), renderIndex(next));
  return page;
}

/** Commits only site/ and pushes, so GitHub Actions deploys it to Pages. No-op when nothing changed. */
export async function publishSite(repoDir: string, siteDir: string, message: string): Promise<boolean> {
  const rel = path.relative(repoDir, siteDir) || ".";
  await run("git", ["add", "--", rel], { cwd: repoDir });
  const { stdout } = await run("git", ["diff", "--cached", "--name-only", "--", rel], { cwd: repoDir });
  if (!stdout.trim()) return false;
  await run("git", ["commit", "-m", message, "--", rel], { cwd: repoDir });
  await run("git", ["push"], { cwd: repoDir, timeout: 2 * 60 * 1000 });
  return true;
}

/**
 * Renders the delivery page for a finished job (with the Drive video id when uploaded) and, unless
 * PUBLISH_SITE=0, pushes it. Call after the job's last update: the deletion date comes from updated_at.
 * Returns the public URL.
 */
export async function publishDelivery(job: Job, publishing: Publishing): Promise<string> {
  let fileId: string | null = null;
  if (job.drive_path && (await driveConfigured())) fileId = await remoteVideoId(job.drive_path).catch(() => null);
  writeDeliverySite(config.siteDir, deliveryEntry(job, fileId, config.retentionDays), publishing);
  if (config.publishSite) await publishSite(config.root, config.siteDir, `site: delivery page ${job.id}`);
  return `${config.siteUrl}/${job.id}/`;
}
