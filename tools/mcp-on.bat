@echo off
chcp 65001 >nul
rem راه‌اندازی پل دادهٔ بورس برای هوش مصنوعی سایت
rem 1) سرور iran-bourse-mcp روی پورت 8000
rem 2) پل CORS روی پورت 8001 (همان آدرسی که js/env.js می‌خواند)
rem
rem پیش‌نیاز: نصب یک‌بارهٔ بسته با پایتون:
rem   python -m pip install --user iran-bourse-mcp
rem
remاگر اینترنت دستگاه از داخل ایران نیست (یا VPN روشن است)، TSETMC و کدال
rem پاسخ نمی‌دهند. در آن حالت یکی از این دو کار را بکنید:
rem   - VPN را خاموش کنید (سرور باید از IP ایران اجرا شود)، یا
rem   - یک پروکسی داخل ایران بدهید و خط زیر را از حالت توضیح خارج کنید:
rem set IRAN_BOURSE_PROXY=http://127.0.0.1:PORT

start "iran-bourse-mcp" cmd /k "python -m iran_bourse_mcp serve --transport streamable-http --host 127.0.0.1 --port 8000"
timeout /t 4 >nul
start "mcp-proxy" cmd /k python "%~dp0mcp-proxy.py"
exit
