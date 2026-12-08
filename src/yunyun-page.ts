// 小红书 copy pages for 云云AI进化录 on GitHub Pages (decision 16), apart from the Love At Home delivery pages:
//   site/yunyun/index.html          list of posts
//   site/yunyun/<slug>/index.html   one post: title options, body, hashtags, each with a copy button
// Copy only: no video and no cover (the cover has Lingyun's photo; the repo is public).
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";

export const XhsPostSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/, "slug: lowercase letters, digits and dashes"),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  topic: z.string().min(1),
  titles: z.array(z.string().min(1)).min(1),
  body: z.string().min(1),
  tags: z.array(z.string().min(1)),
  source: z.string().optional(),
});
export type XhsPost = z.infer<typeof XhsPostSchema>;

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export const hashtagLine = (tags: string[]) => tags.map((t) => `#${t.replace(/^#/, "")}`).join(" ");

const STYLE = `*{box-sizing:border-box}body{margin:0;font-family:"PingFang SC","Noto Sans SC",system-ui,sans-serif;color:#1d2433;
background:#faf7f0;background-image:radial-gradient(#d9d2c3 1.5px,transparent 1.5px);background-size:24px 24px}
main{max-width:720px;margin:0 auto;padding:28px 18px 60px}
header{display:flex;align-items:center;gap:12px;margin-bottom:22px}header img{width:44px;height:44px}
header b{font-size:20px}header span{display:block;font-size:13px;color:#667}
h1{font-size:24px;line-height:1.4;margin:0 0 6px}.meta{color:#667;font-size:14px;margin-bottom:22px}
section{background:#fff;border:3px solid #1d2433;border-radius:18px;box-shadow:6px 6px 0 #21D4C4;padding:18px;margin-bottom:22px}
h2{font-size:17px;margin:0 0 12px;display:flex;justify-content:space-between;align-items:center}
.row{display:flex;gap:10px;align-items:flex-start;border-top:1px dashed #d9d2c3;padding:12px 0}.row:first-of-type{border-top:0}
.row p{flex:1;margin:0;font-size:16px;line-height:1.6}.n{font-size:12px;color:#889;flex:none;margin-top:4px}
pre{white-space:pre-wrap;font-family:inherit;font-size:16px;line-height:1.75;margin:0}
button{flex:none;font-family:inherit;font-weight:600;font-size:14px;padding:7px 14px;border-radius:999px;border:2px solid #1d2433;background:#FFE45C;cursor:pointer}
button.done{background:#2BB673;color:#fff}
.all{display:block;width:100%;padding:14px;font-size:17px;margin-bottom:22px}
ul{list-style:none;padding:0;margin:0}li a{display:block;padding:14px 0;border-top:1px dashed #d9d2c3;color:#1d2433;text-decoration:none;font-size:17px}
li:first-child a{border-top:0}li small{display:block;color:#889;font-size:13px}.src{font-size:13px;color:#667;margin-top:10px}`;

const SCRIPT = `document.querySelectorAll("button[data-copy]").forEach((b) => b.addEventListener("click", async () => {
  const text = document.getElementById(b.dataset.copy).textContent;
  try { await navigator.clipboard.writeText(text); } catch { const t = document.createElement("textarea"); t.value = text; document.body.append(t); t.select(); document.execCommand("copy"); t.remove(); }
  const label = b.textContent; b.textContent = "已复制"; b.classList.add("done");
  setTimeout(() => { b.textContent = label; b.classList.remove("done"); }, 1500);
}));`;

function shell(title: string, logoHref: string, body: string): string {
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${esc(title)}</title><style>${STYLE}</style></head><body><main>
<header><img src="${logoHref}" alt=""><div><b>云云AI进化录</b><span>小红书文案</span></div></header>
${body}</main><script>${SCRIPT}</script></body></html>`;
}

export function renderPostPage(p: XhsPost): string {
  const tags = hashtagLine(p.tags);
  const full = `${p.titles[0]}\n\n${p.body.trim()}\n\n${tags}`;
  const titles = p.titles
    .map((t, i) => `<div class="row"><span class="n">${i + 1}</span><p id="t${i}">${esc(t)}</p><button data-copy="t${i}">复制</button></div>`)
    .join("");
  return shell(
    `${p.topic} · 小红书文案`,
    "../logo.svg",
    `<h1>${esc(p.topic)}</h1><div class="meta">${esc(p.date)}</div>
<pre id="full" hidden>${esc(full)}</pre><button class="all" data-copy="full">一键复制：标题 1 + 正文 + 话题</button>
<section><h2>标题（选一个，≤20 字）</h2>${titles}</section>
<section><h2>正文 <button data-copy="body">复制正文</button></h2><pre id="body">${esc(p.body.trim())}</pre>
${p.source ? `<div class="src">出处：${esc(p.source)}</div>` : ""}</section>
<section><h2>话题标签 <button data-copy="tags">复制话题</button></h2><p id="tags">${esc(tags)}</p></section>`,
  );
}

export function renderPostIndex(posts: XhsPost[]): string {
  const items = [...posts]
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((p) => `<li><a href="${p.slug}/">${esc(p.topic)}<small>${esc(p.date)}</small></a></li>`)
    .join("");
  return shell("云云AI进化录 · 小红书文案", "logo.svg", `<section><h2>全部文案</h2><ul>${items}</ul></section>`);
}

/** Writes site/yunyun/<slug>/index.html, the post manifest and the list page. Returns the post's folder. */
export function writePostSite(siteDir: string, post: XhsPost, logoSvg: string): string {
  const root = path.join(siteDir, "yunyun");
  const manifestPath = path.join(root, "posts.json");
  const posts: XhsPost[] = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, "utf8")) : [];
  const merged = [...posts.filter((p) => p.slug !== post.slug), post];
  const dir = path.join(root, post.slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "index.html"), renderPostPage(post));
  fs.writeFileSync(manifestPath, JSON.stringify(merged, null, 2) + "\n");
  fs.writeFileSync(path.join(root, "index.html"), renderPostIndex(merged));
  fs.copyFileSync(logoSvg, path.join(root, "logo.svg"));
  return dir;
}
