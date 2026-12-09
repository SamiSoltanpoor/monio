# سرور و دیتابیس مونیو

حساب‌ها، پیشرفت درس‌ها، تراکنش‌ها و همهٔ داده‌ها روی سرور نگه‌داری می‌شوند.
مرورگر چیزی ذخیره نمی‌کند؛ با یک حساب از هر دستگاهی وارد می‌شوید.

## نیازها

- Node.js ۲۲٫۵ یا بالاتر (ماژول داخلی `node:sqlite`)
- هیچ پکیجی لازم نیست؛ هیچ `npm install`ی لازم نیست

## راه‌اندازی

```bash
# ۱) فایل تنظیمات
cp server/.env.example server/.env      # در ویندوز: copy

# ۲) رمز ادمین و سایر مقادیر را داخل server/.env بگذارید

# ۳) اجرا
node server/src/server.js
```

در ویندوز می‌توانید فایل `start-server.bat` را در ریشهٔ پروژه دوبار کلیک کنید.
این فایل سرور را اجرا می‌کند و مرورگر را باز می‌کند. اگر Node.js نصب نباشد،
از Bun موجود در Freebuff استفاده می‌کند.

سرور خود سایت (`index.html`، `app.html`، `admin.html`) را هم سرو می‌کند.
آدرس پیش‌فرض: `http://127.0.0.1:8080`

نکته: در این ماشین Node.js نصب نیست؛ اگر نصب شد همین دستور کار می‌کند.

## اجرا روی سرور خودتان (خودکار، بدون اجرای دستی)

سرور شما باید لینوکس (Ubuntu/Debian) با دسترسی root باشد. فایل‌ها را در پوشه‌ای
مثل `/var/www/monio` بگذارید و یک بار این را اجرا کنید:

```bash
cd /var/www/monio
sudo bash deploy/install.sh
```

این اسکریپت:

1. Node.js 22 را نصب می‌کند (اگر نباشد یا قدیمی باشد).
2. فایل `server/.env` را می‌سازد و پورت و آدرس را تنظیم می‌کند.
3. سرویس `monio` را در systemd می‌سازد، فعال می‌کند و همین حالا اجرا می‌کند.
4. دیتابیس را در اولین اجرا خودکار می‌سازد.

بعد از این، سرور در بوت خودکار بالا می‌آید و در صورت خطا دوباره اجرا می‌شود.
هیچ اجرای دستی لازم نیست.

```bash
systemctl status monio      # وضعیت
journalctl -u monio -f      # لاگ زنده
systemctl restart monio     # ری‌استارت بعد از تغییر .env
```

پورت پیش‌فرض ۸۰۸۰ است. سایت: `http://IP-سرور:8080`

### راه دیگر: Docker

اگر Docker دارید:

```bash
cp server/.env.example server/.env
nano server/.env            # رمز ادمین را عوض کنید
docker compose up -d --build
```

`restart: unless-stopped` یعنی کانتینر بعد از ری‌استارت سرور و در خطا خودکار
بالا می‌آید. دیتابیس در `server/data` روی خود سرور می‌ماند و پاک نمی‌شود.

### دامنه و HTTPS

نمونهٔ Nginx در `deploy/nginx-monio.conf` است. بعد از فعال کردن آن، در
`server/.env` مقدار `TRUST_PROXY=1` بگذارید و سرویس را ری‌استارت کنید.
برای HTTPS می‌توانید با Certbot گواهی بگیرید.

> **مهم**: رمز ادمین پیش‌فرض (`samimine2022`) را قبل از باز کردن سایت برای
> همه عوض کنید و سرویس را ری‌استارت کنید. اگر رمز را عوض کردید و بعد فراموش
> شد: `node server/src/reset-password.js soltani "رمز-تازه"`

## چه چیزی ساخته می‌شود

| جدول | کاربرد |
| --- | --- |
| `users` | حساب‌ها؛ رمزها با scrypt هش می‌شوند |
| `sessions` | نشست‌ها؛ فقط هش توکن در دیتابیس می‌ماند |
| `login_attempts` | جلوگیری از حدس زدن رمز |
| `kv_docs` | تنظیمات و داده‌های سایت (داده‌های مشترک و دادهٔ هر حساب) |
| `records` | پروفایل، پیشرفت، تراکنش، قلک، تاریخ آزمون، نشان و ذخیرهٔ بازی‌ها |
| `audit_log` | لاگ کارهای مهم (ورود، ساخت/حذف حساب و …) |

فایل دیتابیس به‌صورت پیش‌فرض: `server/data/monio.db`
از این پوشه بکاپ بگیرید. در حالت WAL فایل‌های `-wal` و `-shm` هم کنارش هستند.

## امنیت

- رمز عبور: scrypt با نمک تصادفی؛ رمز خام هیچ‌جا ذخیره نمی‌شود
- نشست: کوکی `HttpOnly`، `SameSite=Strict`، توکن تصادفی ۳۲ بایتی، هش‌شده در دیتابیس
- نشست با تغییر رمز باطل می‌شود
- محدودیت ۱۰ تلاش ورود ناموفق در ۱۵ دقیقه
- محدودیت ۹۰۰ درخواست در دقیقه برای هر IP
- بررسی Origin و Content-Type برای همهٔ درخواست‌های تغییردهنده
- هدرهای امنیتی: `nosniff`، `X-Frame-Options: DENY`، `Referrer-Policy`
- پوشه‌های `server/`، `data/` و فایل‌های نقطه‌دار از دسترس عمومی بیرون‌اند

## مسیرهای API

```
POST   /api/auth/login            ورود
POST   /api/auth/logout           خروج
GET    /api/auth/me               حساب فعلی
GET    /api/state                 همهٔ دادهٔ حساب (تنظیمات + رکوردها + حساب‌ها)
PUT    /api/kv/:key               ذخیرهٔ یک کلید
DELETE /api/kv/:key               حذف یک کلید
GET    /api/data/:collection      رکوردهای یک مجموعه
PUT    /api/data/:collection/:id  ذخیرهٔ یک رکورد
DELETE /api/data/:collection/:id  حذف یک رکورد
DELETE /api/data/:collection      پاک کردن یک مجموعه
GET    /api/accounts              فهرست حساب‌ها
POST   /api/accounts              ساخت حساب
PATCH  /api/accounts/:username    ویرایش حساب
POST   /api/accounts/:username/password
POST   /api/accounts/:username/renew
DELETE /api/accounts/:username
POST   /api/accounts/import
GET    /api/accounts/export
```

## اگر رمز ادمین را گم کردید

```bash
node server/src/reset-password.js soltani "new-password"
```

## اجرا روی سرور اصلی

- پروژه را روی سرور بگذارید و `node server/src/server.js` را با `systemd` یا PM2 اجرا کنید
- برای HTTPS از Nginx یا Caddy به‌عنوان پروکسی استفاده کنید و `TRUST_PROXY=1` بگذارید
- از پوشهٔ `server/data` بکاپ روزانه بگیرید
