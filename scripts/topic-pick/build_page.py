"""Builds the weekly topic-pick page: site/pick/<round>/index.html (+ topics.json).

Usage: python3 build_page.py <round-id> <topics.json> <site-dir> <pick-api-url>
topics.json: [{"title": "...", "summary": "...", "why": "..."}, ...]

The email link carries a one-time code in the URL fragment (#k=..., never sent
to a server log). A button click POSTs {round, topic, code} to the pick Worker
(worker/pick), which checks the code and starts the "Topic picked" workflow.
That workflow publishes choice.json next to this page; the page reads it to
show the picked state.
"""

import html
import json
import sys
from pathlib import Path

CSS = """
:root { --bg:#F8F3EE; --card:#fff; --ink:#2E2A27; --muted:#7A6F66; --line:#E7DDD3; --accent:#B5523B; --accent-soft:#F3E3DC; --ok:#3F7D58; --ok-soft:#EAF4EE; --warn:#9A6A12; --warn-soft:#FBF0D9; }
* { box-sizing:border-box; }
body { margin:0; background:var(--bg); color:var(--ink); font:16px/1.7 -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Segoe UI", sans-serif; }
main { max-width:760px; margin:0 auto; padding:32px 16px 64px; }
h1 { font-size:22px; line-height:1.4; margin:0 0 4px; text-wrap:balance; }
.sub { margin:0 0 20px; color:var(--muted); font-size:14px; }
.card { background:var(--card); border:1px solid var(--line); border-radius:14px; padding:16px 18px; margin-bottom:14px; }
.card h2 { font-size:17px; margin:0 0 6px; }
.card p { margin:0 0 10px; }
.why { font-size:14px; color:var(--muted); }
.num { color:var(--accent); margin-right:6px; }
button { font:inherit; font-size:15px; cursor:pointer; border:1px solid var(--accent); background:var(--accent); color:#fff; border-radius:8px; padding:6px 16px; min-height:40px; }
button:hover { filter:brightness(.95); }
button:disabled { cursor:default; background:#fff; color:var(--muted); border-color:var(--line); filter:none; }
.card.chosen { border-color:var(--ok); box-shadow:0 0 0 2px var(--ok-soft); }
.card.chosen button { color:var(--ok); border-color:var(--ok); }
#status { border-radius:10px; padding:10px 14px; font-size:15px; margin:0 0 16px; }
#status:empty { display:none; }
#status.ok { background:var(--ok-soft); color:var(--ok); }
#status.warn { background:var(--warn-soft); color:var(--warn); }
:focus-visible { outline:2px solid var(--accent); outline-offset:2px; }
"""

JS = """
const API = __API__, ROUND = __ROUND__;
const code = new URLSearchParams(location.hash.slice(1)).get('k');
const statusEl = document.getElementById('status');
const buttons = [...document.querySelectorAll('button[data-topic]')];
const say = (text, kind) => { statusEl.textContent = text; statusEl.className = kind || ''; };
const lock = () => buttons.forEach(b => b.disabled = true);
const markChosen = n => {
  lock();
  const b = buttons[n - 1];
  if (b) { b.textContent = '已选择'; b.closest('.card').classList.add('chosen'); }
};
async function load() {
  try {
    const r = await fetch('choice.json', { cache: 'no-store' });
    if (r.ok) {
      const c = await r.json();
      markChosen(c.topic);
      say('这周已经选了第 ' + c.topic + ' 个，后面会自动完成，完成后会发邮件给你。', 'ok');
      return;
    }
  } catch (e) {}
  if (!code) { lock(); say('这个链接缺少确认码。请用邮件里的按钮打开这个页面。', 'warn'); }
}
buttons.forEach(btn => btn.addEventListener('click', async () => {
  const n = Number(btn.dataset.topic);
  lock();
  say('正在提交……');
  try {
    const r = await fetch(API + '/pick', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ round: ROUND, topic: n, code }),
    });
    if (r.ok) { markChosen(n); say('已收到：第 ' + n + ' 个。后面会自动完成，完成后会发邮件给你。', 'ok'); return; }
    if (r.status === 409) { say('这周已经选过了，刷新页面可以看到选了哪个。', 'warn'); return; }
    if (r.status === 403) { say('链接无效或已过期。请用最新一封邮件里的按钮。', 'warn'); return; }
    throw new Error('HTTP ' + r.status);
  } catch (e) {
    buttons.forEach(b => b.disabled = false);
    say('提交失败（' + e.message + '），请稍后再点一次。', 'warn');
  }
}));
load();
"""


def build(round_id: str, topics: list[dict], site: Path, api: str) -> Path:
    cards = []
    for i, t in enumerate(topics, 1):
        cards.append(
            f'<section class="card"><h2><span class="num">{i}</span>{html.escape(t["title"])}</h2>'
            f'<p>{html.escape(t["summary"])}</p>'
            f'<p class="why">为什么是这周：{html.escape(t["why"])}</p>'
            f'<button type="button" data-topic="{i}">选这个</button></section>'
        )
    js = JS.replace("__API__", json.dumps(api.rstrip("/"))).replace("__ROUND__", json.dumps(round_id))
    page = f"""<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<meta name="robots" content="noindex,nofollow" />
<meta name="referrer" content="no-referrer" />
<title>Love At Home · 本周选题</title>
<style>{CSS}</style>
</head>
<body>
<main>
  <h1>Love At Home · 本周选题</h1>
  <p class="sub">点一个选题，后面的视频、文案和上传会自动完成。轮次 {html.escape(round_id)}</p>
  <p id="status" role="status" aria-live="polite"></p>
  {''.join(cards)}
</main>
<script>{js}</script>
</body>
</html>
"""
    out = site / "pick" / round_id / "index.html"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(page, encoding="utf-8")
    (out.parent / "topics.json").write_text(json.dumps(topics, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return out


if __name__ == "__main__":
    if len(sys.argv) != 5:
        sys.exit(__doc__)
    round_id, topics_path, site_dir, api = sys.argv[1:]
    topics = json.loads(Path(topics_path).read_text(encoding="utf-8"))
    print(build(round_id, topics, Path(site_dir), api))
