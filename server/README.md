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

سرور خود سایت (`index.html`، `app.html`، `admin.html`) را هم سرو می‌کند.
آدرس پیش‌فرض: `http://127.0.0.1:8080`

نکته: در این ماشین Node.js نصب نیست؛ اگر نصب شد همین دستور کار می‌کند.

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
