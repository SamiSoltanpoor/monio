#!/usr/bin/env bash
# =============================================================================
# install.sh — اجرای خودکار مونیو روی سرور لینوکس (Ubuntu / Debian)
#
# اگر systemd باشد سرویس systemd ساخته می‌شود و در بوت خودکار بالا می‌آید.
# اگر سرور systemd نداشته باشد (کانتینر، WSL، بعضی پنل‌ها)، برنامه در پس‌زمینه
# اجرا می‌شود و یک خط @reboot در cron برای اجرای خودکار ثبت می‌شود.
# دیتابیس SQLite در اولین اجرا خودکار ساخته می‌شود.
#
# اجرا از ریشهٔ پروژه:
#   sudo bash deploy/install.sh
#
# تنظیم‌های اختیاری:
#   APP_PORT=8080 RUN_USER=root sudo -E bash deploy/install.sh
# =============================================================================
set -euo pipefail

APP_DIR="${APP_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
SERVICE="${SERVICE:-monio}"
RUN_USER="${RUN_USER:-root}"
APP_PORT="${APP_PORT:-8080}"
ENV_FILE="$APP_DIR/server/.env"

say() { printf '\033[1;32m==>\033[0m %s\n' "$*"; }
die() { printf '\033[1;31mERROR:\033[0m %s\n' "$*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || die "این اسکریپت را با sudo اجرا کنید: sudo bash deploy/install.sh"
[ -f "$APP_DIR/server/src/server.js" ] || die "پوشهٔ پروژه پیدا نشد: $APP_DIR"

# ---------------------------------------------------------------- Node.js ----
NODE_BIN="$(command -v node || true)"
if [ -n "$NODE_BIN" ]; then
  NODE_VER="$("$NODE_BIN" -p 'process.versions.node')"
  MAJOR="${NODE_VER%%.*}"
  REST="${NODE_VER#*.}"
  MINOR="${REST%%.*}"
  if [ "$MAJOR" -gt 22 ] || { [ "$MAJOR" -eq 22 ] && [ "$MINOR" -ge 5 ]; }; then
    say "Node.js $NODE_VER آماده است"
  else
    NODE_BIN=""
  fi
fi

if [ -z "$NODE_BIN" ]; then
  say "نصب Node.js 22 از NodeSource"
  command -v apt-get >/dev/null || die "این اسکریپت برای Ubuntu/Debian است. از Docker استفاده کنید."
  apt-get update -y
  apt-get install -y curl ca-certificates
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
  NODE_BIN="$(command -v node)"
fi

# ------------------------------------------------------------------- .env ----
if [ ! -f "$ENV_FILE" ]; then
  cp "$APP_DIR/server/.env.example" "$ENV_FILE"
  say "فایل server/.env از نمونه ساخته شد"
fi

set_env() {
  local key="$1" value="$2"
  if grep -q "^${key}=" "$ENV_FILE"; then
    sed -i "s|^${key}=.*|${key}=${value}|" "$ENV_FILE"
  else
    printf '%s=%s\n' "$key" "$value" >>"$ENV_FILE"
  fi
}

set_env HOST "0.0.0.0"
set_env PORT "$APP_PORT"
mkdir -p "$APP_DIR/server/data"
[ "$RUN_USER" = "root" ] || chown -R "$RUN_USER" "$APP_DIR/server/data"

# ------------------------------------------------- شروع خودکار (systemd یا cron) -----
HAVE_SYSTEMD=0
if command -v systemctl >/dev/null 2>&1 && [ -d /run/systemd/system ]; then
  HAVE_SYSTEMD=1
fi

IP="$(hostname -I 2>/dev/null | awk '{print $1}' || true)"

if [ "$HAVE_SYSTEMD" -eq 1 ]; then

say "ساخت سرویس systemd"
cat >"/etc/systemd/system/${SERVICE}.service" <<UNIT
[Unit]
Description=Monio website and database
After=network.target

[Service]
Type=simple
WorkingDirectory=${APP_DIR}
ExecStart=${NODE_BIN} ${APP_DIR}/server/src/server.js
Restart=always
RestartSec=3
User=${RUN_USER}
Environment=NODE_ENV=production
NoNewPrivileges=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
UNIT

systemctl daemon-reload
systemctl enable "$SERVICE" >/dev/null
systemctl restart "$SERVICE"

sleep 2
if systemctl is-active --quiet "$SERVICE"; then
  say "سرور اجرا شد"
else
  systemctl --no-pager status "$SERVICE" || true
  die "سرور اجرا نشد. لاگ را ببینید: journalctl -u $SERVICE -n 50"
fi

cat <<DONE

پایان راه‌اندازی.

  سایت:        http://${IP:-SERVER-IP}:${APP_PORT}
  وضعیت:       systemctl status ${SERVICE}
  لاگ زنده:    journalctl -u ${SERVICE} -f
  ری‌استارت:   systemctl restart ${SERVICE}
  دیتابیس:     ${APP_DIR}/server/data/monio.db

سرویس در بوت خودکار بالا می‌آید؛ نیازی به اجرای دستی نیست.
اگر ufw روشن است: ufw allow ${APP_PORT}/tcp

مهم: رمز ادمین پیش‌فرض را در server/.env عوض کنید و سپس سرویس را ری‌استارت کنید.
DONE
exit 0
fi

# ---------- بدون systemd (کانتینر / WSL / پنل بدون systemd) ----------
say "systemd در دسترس نیست — اجرا با اسکریپت پس‌زمینه"
chmod +x "$APP_DIR/deploy/run-monio.sh"
NODE_BIN="$NODE_BIN" bash "$APP_DIR/deploy/run-monio.sh" start

CRON_LINE="@reboot NODE_BIN=${NODE_BIN} APP_PORT=${APP_PORT} bash ${APP_DIR}/deploy/run-monio.sh start >>${APP_DIR}/server/data/logs/boot.log 2>&1"
CRON_OK=0
if command -v crontab >/dev/null 2>&1; then
  ( crontab -l 2>/dev/null | grep -v "deploy/run-monio.sh start" ; echo "$CRON_LINE" ) | crontab - && CRON_OK=1
fi

if [ "$CRON_OK" -eq 1 ]; then
  say "اجرای خودکار بعد از بوت با cron ثبت شد"
else
  say "cron نبود؛ بعد از هر ری‌استارت این دستور را اجرا کنید: bash deploy/run-monio.sh start"
fi

cat <<DONE

پایان راه‌اندازی (بدون systemd).

  سایت:        http://${IP:-SERVER-IP}:${APP_PORT}
  وضعیت:       bash ${APP_DIR}/deploy/run-monio.sh status
  لاگ زنده:    tail -f ${APP_DIR}/server/data/logs/monio.log
  ری‌استارت:   bash ${APP_DIR}/deploy/run-monio.sh restart
  توقف:        bash ${APP_DIR}/deploy/run-monio.sh stop
  دیتابیس:     ${APP_DIR}/server/data/monio.db

مهم: رمز ادمین پیش‌فرض را در server/.env عوض کنید و سپس ری‌استارت کنید.
DONE
exit 0
