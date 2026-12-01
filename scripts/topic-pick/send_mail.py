"""Sends one plain-text + HTML email through Gmail SMTP (app password).

Usage: python3 send_mail.py <kind> <page-url> [--dry-run]
kind: "topics" (new topics are ready) or "reminder" (no topic picked yet).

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
}


def build(kind: str, url: str, sender: str, to: str) -> EmailMessage:
    subject, line = TEXT[kind]
    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = f"LAH Video Studio <{sender}>"
    msg["To"] = to
    msg.set_content(f"{line}\n\n{url}\n")
    msg.add_alternative(
        f'<p>{html.escape(line)}</p><p><a href="{html.escape(url)}" '
        f'style="display:inline-block;background:#B5523B;color:#fff;padding:10px 18px;'
        f'border-radius:8px;text-decoration:none">打开选题页</a></p>'
        f'<p style="color:#7A6F66;font-size:13px">{html.escape(url)}</p>',
        subtype="html",
    )
    return msg


def main() -> None:
    args = [a for a in sys.argv[1:] if a != "--dry-run"]
    if len(args) != 2 or args[0] not in TEXT:
        sys.exit(__doc__)
    kind, url = args
    if "--dry-run" in sys.argv:
        print(build(kind, url, "sender@example.com", "to@example.com"))
        return
    sender, password, to = (os.environ.get(k, "") for k in ("MAIL_USER", "MAIL_APP_PASSWORD", "MAIL_TO"))
    if not (sender and password and to):
        sys.exit("MAIL_USER, MAIL_APP_PASSWORD and MAIL_TO must be set (GitHub secrets).")
    with smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=30) as smtp:
        smtp.login(sender, password)
        smtp.send_message(build(kind, url, sender, to))
    print(f"sent {kind} email")


if __name__ == "__main__":
    main()
