#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""mcp-proxy.py — پل CORS برای سرور iran-bourse-mcp

سرور MCP دادهٔ بورس (iran-bourse-mcp) هدر CORS نمی‌فرستد، بنابراین مرورگر
نمی‌تواند مستقیم به آن وصل شود. این اسکریپت کوچک (فقط کتابخانهٔ استاندارد
پایتون) درخواست‌های سایت را به سرور MCP محلی می‌رساند و هدرهای CORS را
اضافه می‌کند.

اجرا:
    1) در یک پنجرهٔ ترمینال، سرور MCP را بالا بیاورید:
         uvx iran-bourse-mcp serve --transport streamable-http --host 127.0.0.1 --port 8000
    2) در پنجرهٔ دوم:
         python tools/mcp-proxy.py
    3) سایت را باز کنید. آدرس پیش‌فرض در js/env.js برابر
       http://127.0.0.1:8001/mcp است.

تنظیمات (متغیر محیطی):
    MCP_UPSTREAM   آدرس سرور MCP   (پیش‌فرض http://127.0.0.1:8000/mcp)
    MCP_PROXY_PORT پورت این پل     (پیش‌فرض 8001)
    MCP_ALLOW_ORIGIN  مبدأ مجاز    (پیش‌فرض خالی: فقط localhost و فایل محلی)
"""

import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

# کنسول ویندوز گاهی cp1252 است و چاپ متن فارسی خطا می‌دهد؛ خروجی را UTF-8 کن.
for stream in (sys.stdout, sys.stderr):
    try:
        stream.reconfigure(encoding="utf-8", errors="replace")
    except Exception:  # noqa: BLE001
        pass

UPSTREAM = os.environ.get("MCP_UPSTREAM", "http://127.0.0.1:8000/mcp")
PORT = int(os.environ.get("MCP_PROXY_PORT", "8001"))
# پیش‌فرض: فقط صفحه‌های همین دستگاه اجازهٔ استفاده دارند (نه هر سایت روی اینترنت).
# با MCP_ALLOW_ORIGIN می‌توان یک مبدأ مشخص یا * را صریحاً مجاز کرد.
ALLOW_ORIGIN = os.environ.get("MCP_ALLOW_ORIGIN", "")
LOOPBACK_HOSTS = ("127.0.0.1", "localhost", "::1", "[::1]")

# سقف بدنهٔ درخواست؛ پل به حافظهٔ بی‌مرز تبدیل نشود.
MAX_BODY = 8 * 1024 * 1024

# هدرهایی که کلاینت MCP می‌فرستد و باید دست‌نخورده برسند
FORWARD_REQUEST = (
    "content-type",
    "accept",
    "mcp-session-id",
    "mcp-protocol-version",
    "last-event-id",
    "authorization",
)
# هدرهایی که پاسخ سرور باید به مرورگر برساند
EXPOSE_RESPONSE = ("mcp-session-id", "mcp-protocol-version", "content-type")


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):  # کم‌سر‌و‌صدا
        sys.stderr.write("[mcp-proxy] " + (fmt % args) + "\n")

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
        self.send_header(
            "Access-Control-Allow-Headers",
            "Content-Type, Accept, Mcp-Session-Id, MCP-Protocol-Version, Last-Event-ID, Authorization",
        )
        self.send_header("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS")
        self.send_header("Access-Control-Expose-Headers", "Mcp-Session-Id, MCP-Protocol-Version")
        self.send_header("Access-Control-Max-Age", "7200")

    def do_OPTIONS(self):  # preflight
        self.send_response(204)
        self._cors()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def _proxy(self):
        try:
            length = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            length = 0
        if length < 0 or length > MAX_BODY:
            payload = b'{"error":"request body too large"}'
            self.close_connection = True  # بدنه خوانده نمی‌شود؛ اتصال بسته شود
            self.send_response(413)
            self._cors()
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
            return
        body = self.rfile.read(length) if length else None

        req = urllib.request.Request(UPSTREAM, data=body, method=self.command)
        sent_accept = False
        for name in FORWARD_REQUEST:
            value = self.headers.get(name)
            if value:
                req.add_header(name, value)
                if name == "accept":
                    sent_accept = True
        if not sent_accept:
            req.add_header("Accept", "application/json, text/event-stream")

        try:
            with urllib.request.urlopen(req, timeout=60) as resp:
                payload = resp.read()
                self.send_response(resp.status)
                for name in EXPOSE_RESPONSE:
                    value = resp.headers.get(name)
                    if value:
                        self.send_header(name, value)
        except urllib.error.HTTPError as exc:
            payload = exc.read()
            self.send_response(exc.code)
            for name in EXPOSE_RESPONSE:
                value = exc.headers.get(name)
                if value:
                    self.send_header(name, value)
        except Exception as exc:  # noqa: BLE001
            payload = ("پل MCP به سرور وصل نشد: %s" % exc).encode("utf-8")
            self.send_response(502)
            self.send_header("Content-Type", "text/plain; charset=utf-8")

        self._cors()
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    do_POST = _proxy
    do_GET = _proxy
    do_DELETE = _proxy


class Server(ThreadingHTTPServer):
    # تردهای درخواست پس‌زمینه باشند تا Ctrl+C فوری بسته شود.
    daemon_threads = True
    allow_reuse_address = True


def main():
    print("mcp-proxy: CORS bridge for iran-bourse-mcp")
    print("  upstream : %s" % UPSTREAM)
    print("  site URL : http://127.0.0.1:%d/mcp" % PORT)
    print("  stop     : Ctrl+C")
    Server(("127.0.0.1", PORT), Handler).serve_forever()


if __name__ == "__main__":
    main()
