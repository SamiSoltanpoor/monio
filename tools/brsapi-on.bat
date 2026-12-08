@echo off
chcp 65001 >nul
rem پل محلی دادهٔ بورس (BrsApi / TSETMC) برای هوش مصنوعی سایت
rem
rem اگر مرورگر در اتصال مستقیم به Api.BrsApi.ir خطای Failed to fetch داد،
rem این فایل را اجرا کنید. پل روی http://127.0.0.1:8010 بالا می‌آید و
rem برنامه خودش در صورت خطا از آن استفاده می‌کند.
rem
rem پیش‌نیاز: پایتون (همان پایتونی که برای http.server استفاده می‌کنید)

start "brsapi-proxy" cmd /k python "%~dp0brsapi-proxy.py"
exit
