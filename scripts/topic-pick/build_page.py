"""Builds the weekly topic-pick page: site/pick/<round>/index.html.

Usage: python3 build_page.py <round-id> <topics.json> <site-dir>
topics.json: [{"title": "...", "summary": "...", "why": "..."}, ...]

Test version: the buttons are not wired to a backend yet. They only show
which topic was clicked. Wiring (a small Worker that starts the next
workflow with a one-time code) comes after the reminder test.
"""

import html
import json
import sys
from pathlib import Path

CSS = """
:root { --bg:#F8F3EE; --card:#fff; --ink:#2E2A27; --muted:#7A6F66; --line:#E7DDD3; --accent:#B5523B; --accent-soft:#F3E3DC; --warn:#9A6A12; --warn-soft:#FBF0D9; }
* { box-sizing:border-box; }
body { margin:0; background:var(--bg); color:var(--ink); font:16px/1.7 -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Segoe UI", sans-serif; }
main { max-width:760px; margin:0 auto; padding:32px 16px 64px; }
h1 { font-size:22px; line-height:1.4; margin:0 0 4px; text-wrap:balance; }
.sub { margin:0 0 20px; color:var(--muted); font-size:14px; }
.banner { background:var(--warn-soft); color:var(--warn); border-radius:10px; padding:10px 14px; margin-bottom:16px; font-size:14px; }
.card { background:var(--card); border:1px solid var(--line); border-radius:14px; padding:16px 18px; margin-bottom:14px; }
.card h2 { font-size:17px; margin:0 0 6px; }
.card p { margin:0 0 10px; }
.why { font-size:14px; color:var(--muted); }
.num { color:var(--accent); margin-right:6px; }
button { font:inherit; font-size:15px; cursor:pointer; border:1px solid var(--accent); background:var(--accent); color:#fff; border-radius:8px; padding:6px 16px; min-height:40px; }
button:hover { filter:brightness(.95); }
button:disabled { cursor:default; background:#fff; color:var(--muted); border-color:var(--line); }
.card.chosen { border-color:var(--accent); box-shadow:0 0 0 2px var(--accent-soft); }
#status { font-size:15px; min-height:1.7em; }
:focus-visible { outline:2px solid var(--accent); outline-offset:2px; }
"""

JS = """
const status = document.getElementById('status');
document.querySelectorAll('button[data-topic]').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('button[data-topic]').forEach(b => b.disabled = true);
    btn.closest('.card').classList.add('chosen');
    btn.textContent = '已选择';
    status.textContent = '测试版：已记下你点的是第 ' + btn.dataset.topic + ' 个。按钮还没连到后台，所以不会开始生成，提醒邮件照常会发。';
  });
});
"""


def build(round_id: str, topics: list[dict], site: Path) -> Path:
    cards = []
    for i, t in enumerate(topics, 1):
        cards.append(
            f'<section class="card"><h2><span class="num">{i}</span>{html.escape(t["title"])}</h2>'
            f'<p>{html.escape(t["summary"])}</p>'
            f'<p class="why">为什么是这周：{html.escape(t["why"])}</p>'
            f'<button type="button" data-topic="{i}">选这个</button></section>'
        )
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
  <div class="banner">这是提醒流程的测试页：按钮还没连到后台。</div>
  {''.join(cards)}
  <p id="status" role="status" aria-live="polite"></p>
</main>
<script>{JS}</script>
</body>
</html>
"""
    out = site / "pick" / round_id / "index.html"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(page, encoding="utf-8")
    return out


if __name__ == "__main__":
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    round_id, topics_path, site_dir = sys.argv[1:]
    topics = json.loads(Path(topics_path).read_text(encoding="utf-8"))
    print(build(round_id, topics, Path(site_dir)))
