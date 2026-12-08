#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
ساخت فایل‌های videos/manifest.js و manifest.json از روی فایل‌هایی که داخل پوشه‌های videos گذاشته‌اید.

چه موقع لازم است؟
  وقتی سایت را مستقیم با دوبار کلیک روی app.html (آدرس file://) باز می‌کنید، یا روی هاستی که
  «فهرست پوشه» نمی‌دهد (مثل GitHub Pages یا Netlify). روی سرور محلی، Live Server، Apache و Nginx لازم نیست.

روش کار:
  python tools/update-videos.py
هر فایل ویدیویی (mp4, webm, m4v, ogv, mov) با هر نامی داخل videos/<فصل>/<قسمت>/ باشد ثبت می‌شود.
بعد از هر بار اضافه/حذف ویدیو، یک بار این ابزار را اجرا کنید و manifest.json را هم آپلود کنید.
"""
import json
import os
import re
import sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "videos")
EXT = re.compile(r"\.(mp4|m4v|webm|ogv|ogg|mov)$", re.I)


def natural(s):
    return [int(t) if t.isdigit() else t.lower() for t in re.split(r"(\d+)", s)]


def main():
    root = os.path.normpath(ROOT)
    if not os.path.isdir(root):
        print("پوشهٔ videos پیدا نشد:", root)
        sys.exit(1)
    manifest, total = {}, 0
    for ch in sorted(os.listdir(root), key=natural):
        chp = os.path.join(root, ch)
        if not (ch.isdigit() and os.path.isdir(chp)):
            continue
        for n in sorted(os.listdir(chp), key=natural):
            lp = os.path.join(chp, n)
            if not (n.isdigit() and os.path.isdir(lp)):
                continue
            files = sorted([f for f in os.listdir(lp) if EXT.search(f)], key=natural)
            if files:
                manifest["%d/%d" % (int(ch), int(n))] = files
                total += len(files)
    text = json.dumps(manifest, ensure_ascii=False, indent=2)
    with open(os.path.join(root, "manifest.json"), "w", encoding="utf-8") as fh:
        fh.write(text)
    # نسخهٔ جاوااسکریپتی: روی file:// (باز کردن مستقیم app.html) هم کار می‌کند
    with open(os.path.join(root, "manifest.js"), "w", encoding="utf-8") as fh:
        fh.write("window.MONIO_VIDEOS = " + text + ";\n")
    print("manifest.js و manifest.json ساخته شد —", len(manifest), "قسمت،", total, "ویدیو")


if __name__ == "__main__":
    main()
