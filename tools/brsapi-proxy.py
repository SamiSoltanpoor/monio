#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""brsapi-proxy.py — پل محلی برای دادهٔ بورس BrsApi

بعضی مرورگرها هنگام اتصال مستقیم به Api.BrsApi.ir خطای «Failed to fetch»
می‌گیرند (فایروال سایت اتصال بعضی کلاینت‌ها را می‌بندد)، در حالی که همان
درخواست با پایتون/curl درست جواب می‌دهد. این اسکریپت فقط با کتابخانهٔ
استاندارد پایتون، درخواست‌های برنامه را به همان API می‌رساند و هدر CORS
اضافه می‌کند.

اجرا:
    python tools/brsapi-proxy.py
یا در ویندوز:
    tools/brsapi-on.bat

برنامه آدرس این پل را از js/env.js (کلید BRSAPI_PROXY_URL، پیش‌فرض
http://127.0.0.1:8010) می‌خواند و اگر اتصال مستقیم نشد از آن استفاده می‌کند.

تنظیمات (متغیر محیطی):
    BRSAPI_UPSTREAM    آدرس اصلی      (پیش‌فرض https://Api.BrsApi.ir)
    BRSAPI_PROXY_PORT  پورت این پل    (پیش‌فرض 8010)
    BRSAPI_ALLOW_ORIGIN مبدأ مجاز     (پیش‌فرض خالی: فقط localhost و فایل محلی)
"""

import os
import shutil
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

for stream in (sys.stdout, sys.stderr):
    try:
        stream.reconfigure(encoding="utf-8", errors="replace")
    except Exception:  # noqa: BLE001
        pass

UPSTREAM = os.environ.get("BRSAPI_UPSTREAM", "https://Api.BrsApi.ir").rstrip("/")
PORT = int(os.environ.get("BRSAPI_PROXY_PORT", "8010"))
# پیش‌فرض: فقط صفحه‌های همین دستگاه اجازهٔ استفاده دارند (نه هر سایت روی اینترنت).
# با BRSAPI_ALLOW_ORIGIN می‌توان یک مبدأ مشخص یا * را صریحاً مجاز کرد.
ALLOW_ORIGIN = os.environ.get("BRSAPI_ALLOW_ORIGIN", "")
LOOPBACK_HOSTS = ("127.0.0.1", "localhost", "::1", "[::1]")

# فقط دو مسیر لازم؛ پل تبدیل به پروکسی عمومی نشود.
ALLOWED = ("/Tsetmc/AllSymbols.php", "/Tsetmc/Index.php")

# بدون این User-Agent، فایروال سایت درخواست پایتون را می‌بندد.
USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)


def fetch_upstream(url, timeout=45):
    """دریافت داده از BrsApi.

    فایروال سایت، دست‌دادنِ TLS پایتون را می‌بندد (UNEXPECTED_EOF) در حالی که
    curl همان درخواست را درست می‌گیرد؛ پس اول curl و اگر نبود/خطا داد،
    urllib امتحان می‌شود. اگر هیچ‌کدام جواب نداد، خطای آخر بالا می‌رود.
    """
    curl = shutil.which("curl") or shutil.which("curl.exe")
    if curl:
        cmd = [
            curl, "-sS", "--compressed", "--max-time", str(timeout),
            "-A", USER_AGENT,
            "-H", "Accept: application/json, text/plain, */*",
            url,
        ]
        proc = subprocess.run(cmd, capture_output=True, timeout=timeout + 5)
        if proc.returncode == 0 and proc.stdout:
            return 200, proc.stdout, "application/json; charset=utf-8"

    req = urllib.request.Request(
        url, headers={"User-Agent": USER_AGENT, "Accept": "application/json, text/plain, */*"}
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.status, resp.read(), resp.headers.get("Content-Type", "application/json; charset=utf-8")


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):  # آدرس شامل کلید است؛ لاگ نکنیم
        pass

    def _allowed_origin(self):
        """مبدأ مجاز: تنظیم صریح، هر صفحهٔ همین دستگاه، یا فایل محلی (Origin: null).
        بدون Origin (curl) لازم نیست."""
        origin = self.headers.get("Origin")
        if not origin:
            return None
        if ALLOW_ORIGIN:
            return ALLOW_ORIGIN if ALLOW_ORIGIN == "*" or ALLOW_ORIGIN == origin else None
        # صفحه‌ای که با file:// باز شده (یا داخل iframe سندباکس) Origin: null می‌فرستد.
        # باز کردن مستقیم index.html با مرورگر هم از همین مسیر استفاده می‌کند.
        if origin == "null":
            return "null"
        try:
            host = urllib.parse.urlparse(origin).hostname or ""
        except ValueError:
            return None
        return origin if host in LOOPBACK_HOSTS else None

    def _cors(self):
        allowed = self._allowed_origin()
        if allowed:
            self.send_header("Access-Control-Allow-Origin", allowed)
            self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Methods", "GET, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Accept")
        self.send_header("Access-Control-Max-Age", "7200")

    def _send(self, status, payload, ctype="application/json; charset=utf-8"):
        self.send_response(status)
        self._cors()
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_OPTIONS(self):  # preflight
        self.send_response(204)
        self._cors()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path not in ALLOWED:
            self._send(404, b'{"error":"not found"}')
            return

        query = urllib.parse.parse_qs(parsed.query)
        if "key" not in query:
            self._send(400, b'{"error":"missing key"}')
            return
        url = UPSTREAM + parsed.path + "?" + urllib.parse.urlencode(
            {k: v[0] for k, v in query.items()}
        )

        try:
            status, payload, ctype = fetch_upstream(url)
            self._send(status, payload, ctype)
        except urllib.error.HTTPError as exc:
            payload = exc.read()
            self._send(exc.code, payload, exc.headers.get("Content-Type", "application/json"))
        except Exception as exc:  # noqa: BLE001
            # متن خطا ممکن است آدرس (و کلید) را داشته باشد؛ فقط نوع خطا را بفرست.
            message = "BrsApi proxy error: %s" % type(exc).__name__
            self._send(502, ('{"error":"%s"}' % message).encode("utf-8"))


class Server(ThreadingHTTPServer):
    # تردهای هر درخواست پس‌زمینه باشند تا Ctrl+C فوری بسته شود،
    # و پورت بلافاصله بعد از بالا آمدن مجدد قابل استفاده باشد.
    daemon_threads = True
    allow_reuse_address = True


def main():
    print("brsapi-proxy: local bridge for BrsApi (TSETMC)")
    print("  upstream : %s" % UPSTREAM)
    print("  site URL : http://127.0.0.1:%d" % PORT)
    print("  stop     : Ctrl+C")
    Server(("127.0.0.1", PORT), Handler).serve_forever()


if __name__ == "__main__":
    main()
