#!/usr/bin/env bash
# =============================================================================
# setup-nginx.sh — اتصال Nginx به سرور مونیو
#
# مسئله: Nginx فایل‌های سایت را سرو می‌کند، ولی درخواست‌های /api را به
# برنامهٔ Node نمی‌فرستد. نتیجه: ورود کار نمی‌کند (خطای 405).
#
# این اسکریپت کانفیگ Nginx را می‌نویسد، پوشهٔ server را از دسترس بیرون
# می‌بندد، TRUST_PROXY را روشن می‌کند و برنامه را ری‌استارت می‌کند.
#
#   sudo bash deploy/setup-nginx.sh
# =============================================================================
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WEB_ROOT="${WEB_ROOT:-$APP_DIR}"
ENV_FILE="$APP_DIR/server/.env"
CONF="/etc/nginx/conf.d/default.conf"

say() { printf '\033[1;32m==>\033[0m %s\n' "$*"; }
die() { printf '\033[1;31mERROR:\033[0m %s\n' "$*" >&2; exit 1; }

PORT="$(grep -E '^PORT=' "$ENV_FILE" 2>/dev/null | tail -1 | cut -d= -f2- | tr -d '\r')"
PORT="${PORT:-8080}"

[ "$(id -u)" -eq 0 ] || die "این اسکریپت را با sudo اجرا کنید."
command -v nginx >/dev/null 2>&1 || die "Nginx نصب نیست."
[ -d /etc/nginx ] || die "پوشه /etc/nginx پیدا نشد."
[ -f "$APP_DIR/server/src/server.js" ] || die "پوشهٔ پروژه پیدا نشد: $APP_DIR"

BACKUP=""
mkdir -p /etc/nginx/conf.d
if [ -f "$CONF" ]; then
  BACKUP="$CONF.bak.$(date +%Y%m%d-%H%M%S)"
  cp "$CONF" "$BACKUP"
  say "نسخهٔ قبلی ذخیره شد: $BACKUP"
fi

say "نوشتن کانفیگ Nginx"
cat >"$CONF" <<NGINX
server {
    listen 80 default_server;
    listen [::]:80 default_server;
    server_name _;

    root ${WEB_ROOT};
    index index.html;

    client_max_body_size 4m;

    # پوشهٔ سرور، دیتابیس و فایل‌های تنظیمات از دسترس عمومی بیرون‌اند
    location /server/ { deny all; }
    location /data/   { deny all; }
    location ~ /\.    { deny all; }

    # درخواست‌های برنامه به Node می‌روند
    location /api/ {
        proxy_pass http://127.0.0.1:${PORT};
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_read_timeout 60s;
    }

    location / {
        try_files \$uri \$uri/ =404;
    }
}
NGINX

if grep -q '^TRUST_PROXY=' "$ENV_FILE"; then
  sed -i 's|^TRUST_PROXY=.*|TRUST_PROXY=1|' "$ENV_FILE"
else
  printf 'TRUST_PROXY=1\n' >>"$ENV_FILE"
fi
say "TRUST_PROXY=1 در server/.env ثبت شد"

nginx -t || die "کانفیگ Nginx ایراد دارد. نسخهٔ قبلی را برگردانید: cp $BACKUP $CONF"
nginx -s reload
say "Nginx ری‌لود شد"

bash "$APP_DIR/deploy/run-monio.sh" restart
sleep 2

printf '\n'
curl -s -m 5 -o /dev/null -w 'health مستقیم از Node:  %{http_code}\n' "http://127.0.0.1:${PORT}/api/health" || true
curl -s -m 5 -o /dev/null -w 'health از Nginx:        %{http_code}\n' "http://127.0.0.1/api/health" || true
curl -s -m 5 -o /dev/null -w 'server/.env مسدود است:  %{http_code}\n' "http://127.0.0.1/server/.env" || true

cat <<DONE

اگر هر سه عدد ۲۰۰ (و آخری ۴۰۳) بود، ورود باید کار کند.

  سایت:  http://${IP:-دامنه-شما}
  لاگ:   tail -f ${APP_DIR}/server/data/logs/monio.log

اگر آخری ۲۰۰ بود، فایل .env از بیرون خوانده می‌شود؛ فوراً خبر دهید.
DONE
