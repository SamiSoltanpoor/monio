#!/usr/bin/env bash
# =============================================================================
# doctor.sh — بررسی سریع مشکل ورود
#
#   bash deploy/doctor.sh
#
# خروجی را کامل کپی کنید و بفرستید.
# =============================================================================
set -uo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="$APP_DIR/server/.env"
NODE_BIN="${NODE_BIN:-$(command -v node || true)}"
DB_SET="$(grep -E '^DB_PATH=' "$ENV_FILE" 2>/dev/null | tail -1 | cut -d= -f2- | tr -d '\r')"
DB_FILE="${DB_SET:-$APP_DIR/server/data/monio.db}"

envval() { grep -E "^$1=" "$ENV_FILE" 2>/dev/null | tail -1 | cut -d= -f2- | tr -d '\r'; }

PORT="$(envval PORT)"
PORT="${PORT:-8080}"
U="$(envval ADMIN_USER)"
P="$(envval ADMIN_PASSWORD)"

line() { printf '\n=== %s ===\n' "$*"; }

line "node"
if [ -n "$NODE_BIN" ]; then "$NODE_BIN" -v; else echo "node NOT FOUND"; fi

line "process"
ps -ef 2>/dev/null | grep "[s]erver/src/server.js" || echo "سرور در حال اجرا نیست"

line "env file"
if [ -f "$ENV_FILE" ]; then echo "found: $ENV_FILE"; echo "ADMIN_USER=$U"; echo "ADMIN_PASSWORD طول: ${#P}"; else echo "server/.env وجود ندارد"; fi

line "database file"
ls -l "$DB_FILE"* 2>/dev/null || echo "دیتابیس ساخته نشده"

line "health: 127.0.0.1:$PORT"
curl -s -m 5 "http://127.0.0.1:$PORT/api/health" || echo "no answer"

line "me: 127.0.0.1:$PORT"
curl -s -m 5 -o /dev/null -w 'status=%{http_code}\n' "http://127.0.0.1:$PORT/api/auth/me"

line "login direct to node"
curl -s -m 5 -w '\nstatus=%{http_code}\n' -X POST \
  -H 'Content-Type: application/json' \
  -d "{\"username\":\"$U\",\"password\":\"$P\"}" \
  "http://127.0.0.1:$PORT/api/auth/login" | cut -c1-400

line "login through nginx (port 80)"
curl -s -m 5 -w '\nstatus=%{http_code}\n' -X POST \
  -H 'Content-Type: application/json' \
  -d "{\"username\":\"$U\",\"password\":\"$P\"}" \
  "http://127.0.0.1/api/auth/login" | cut -c1-400

line "users in database"
if [ -f "$DB_FILE" ] && [ -n "$NODE_BIN" ]; then
  "$NODE_BIN" -e 'const {DatabaseSync}=require("node:sqlite");const d=new DatabaseSync(process.argv[1]);for(const r of d.prepare("select username,type,is_active,created_at from users").all())console.log(JSON.stringify(r));' "$DB_FILE" 2>&1 | head -20
else
  echo "skip"
fi

line "login_attempts (last 5)"
if [ -f "$DB_FILE" ] && [ -n "$NODE_BIN" ]; then
  "$NODE_BIN" -e 'const {DatabaseSync}=require("node:sqlite");const d=new DatabaseSync(process.argv[1]);for(const r of d.prepare("select at,ip,username from login_attempts order by at desc limit 5").all())console.log(JSON.stringify(r));' "$DB_FILE" 2>&1 | head -10
fi

line "nginx: location /api"
nginx -T 2>/dev/null | grep -n "location /api" || echo "در nginx مسیر /api تنظیم نشده"

line "nginx: server blocks"
nginx -T 2>/dev/null | grep -E "listen|server_name|root " | head -20 || echo "nginx -T کار نکرد"

line "log (last 15)"
tail -n 15 "$APP_DIR/server/data/logs/monio.log" 2>/dev/null || echo "لاگی نیست"
