"""Sends one plain-text + HTML email through Gmail SMTP (app password).

Usage: python3 send_mail.py <kind> <page-url> [topic-title] [--dry-run]
kind: "topics" (new topics are ready), "reminder" (no topic picked yet),
      "picked" (topic received; pass its title), "ready" (video made on the Mac;
      url = delivery page) or "failed" (video failed on the Mac; url = pick page).

Env (GitHub secrets, never in the repo, the repo is public):
  MAIL_USER          Gmail address that sends
  MAIL_APP_PASSWORD  16-character Google app password for MAIL_USER
  MAIL_TO            recipient address
"""

import html
import os
import smtplib
import sys
from email.message import EmailMessage

TEXT = {
    "topics": (
        "Love At Home：本周 3 个视频选题已生成，请选一个",
        "本周的 3 个视频选题已经生成。打开下面的页面，点一个选题，后面会自动完成。",
    ),
    "reminder": (
        "提醒：Love At Home 本周选题还没选",
        "本周的视频选题还没选。打开下面的页面点一个就行。",
    ),
    "picked": (
        "已收到选题：{title}",
        "已收到你选的「{title}」。Lingyun 的 Mac 开着时会自动用 NotebookLM 做视频，做好后再发邮件给你。",
    ),
    "ready": (
        "视频做好了，请先审片：{title}",
        "「{title}」的视频已经用 NotebookLM 做好，并上传到 Google Drive。发布前请完整看一遍，核对事实、数字和联系方式。",
    ),
    "failed": (
        "视频制作失败：{title}",
        "「{title}」的视频在 Mac 上制作失败了。打开 http://localhost:4310 查看原因并点 Retry。",
    ),
}

BUTTON = {"ready": "打开交付页", "failed": "打开选题页"}


def build(kind: str, url: str, sender: str, to: str, title: str = "") -> EmailMessage:
    subject, line = (s.format(title=title) for s in TEXT[kind])
    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = f"LAH Video Studio <{sender}>"
    msg["To"] = to
    msg.set_content(f"{line}\n\n{url}\n")
    msg.add_alternative(
        f'<p>{html.escape(line)}</p><p><a href="{html.escape(url)}" '
        f'style="display:inline-block;background:#B5523B;color:#fff;padding:10px 18px;'
        f'border-radius:8px;text-decoration:none">{BUTTON.get(kind, "打开选题页")}</a></p>'
        f'<p style="color:#7A6F66;font-size:13px">{html.escape(url)}</p>',
        subtype="html",
    )
    return msg


def main() -> None:
    args = [a for a in sys.argv[1:] if a != "--dry-run"]
    if len(args) not in (2, 3) or args[0] not in TEXT:
        sys.exit(__doc__)
    kind, url, title = args[0], args[1], (args[2] if len(args) == 3 else "")
    if "--dry-run" in sys.argv:
        print(build(kind, url, "sender@example.com", "to@example.com", title))
        return
    sender, password, to = (os.environ.get(k, "").strip() for k in ("MAIL_USER", "MAIL_APP_PASSWORD", "MAIL_TO"))
    # Google shows app passwords as "abcd efgh ijkl mnop"; the spaces are not part of it.
    password = "".join(password.split())
    if not (sender and password and to):
        sys.exit("MAIL_USER, MAIL_APP_PASSWORD and MAIL_TO must be set (GitHub secrets).")
    # Shape checks only, never the values (the repo and its logs are public).
    print(f"MAIL_USER looks like an email: {'@' in sender and ' ' not in sender}; "
          f"MAIL_TO looks like an email: {'@' in to and ' ' not in to}; "
          f"app password: {len(password)} chars (expected 16), ascii letters only: {password.isascii() and password.isalpha()}")
    with smtplib.SMTP("smtp.gmail.com", 587, timeout=30) as smtp:
        smtp.starttls()
        try:
            smtp.login(sender, password)
        except smtplib.SMTPAuthenticationError as e:
            sys.exit(f"Gmail refused the login ({e.smtp_code}): {e.smtp_error.decode(errors='replace')}")
        smtp.send_message(build(kind, url, sender, to, title))
    print(f"sent {kind} email")


if __name__ == "__main__":
    main()
