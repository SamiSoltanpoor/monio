#!/usr/bin/env bash
# =============================================================================
# run-monio.sh — اجرای مونیو بدون systemd
#
# برای سرورهایی که systemd ندارند (کانتینر، WSL، بعضی پنل‌ها).
#
#   bash deploy/run-monio.sh start     اجرا در پس‌زمینه
#   bash deploy/run-monio.sh stop      توقف
#   bash deploy/run-monio.sh restart   اجرای دوباره
#   bash deploy/run-monio.sh status    وضعیت
#   bash deploy/run-monio.sh log       دیدن ۵۰ خط آخر لاگ
# =============================================================================
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DATA_DIR="$APP_DIR/server/data"
PID_FILE="$DATA_DIR/monio.pid"
LOG_FILE="$DATA_DIR/logs/monio.log"
NODE_BIN="${NODE_BIN:-$(command -v node || true)}"

say() { printf '==> %s\n' "$*"; }
die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }

is_running() {
  [ -f "$PID_FILE" ] || return 1
  local pid
  pid="$(cat "$PID_FILE" 2>/dev/null || true)"
  [ -n "$pid" ] || return 1
  kill -0 "$pid" 2>/dev/null
}

start() {
  [ -n "$NODE_BIN" ] || die "Node.js پیدا نشد. first: apt-get install -y nodejs"
  mkdir -p "$DATA_DIR/logs"
  if is_running; then
    say "مونیو از قبل اجرا شده است (pid $(cat "$PID_FILE"))"
    return 0
  fi
  cd "$APP_DIR"
  nohup "$NODE_BIN" "$APP_DIR/server/src/server.js" >>"$LOG_FILE" 2>&1 &
  echo $! >"$PID_FILE"
  sleep 2
  if is_running; then
    say "مونیو اجرا شد (pid $(cat "$PID_FILE")) — لاگ: $LOG_FILE"
  else
    tail -n 30 "$LOG_FILE" 2>/dev/null || true
    die "مونیو اجرا نشد. لاگ بالا را ببینید."
  fi
}

stop() {
  if is_running; then
    kill "$(cat "$PID_FILE")" 2>/dev/null || true
    sleep 1
    is_running && kill -9 "$(cat "$PID_FILE")" 2>/dev/null || true
    say "متوقف شد"
  else
    say "در حال اجرا نبود"
  fi
  rm -f "$PID_FILE"
}

status() {
  if is_running; then
    say "در حال اجرا (pid $(cat "$PID_FILE"))"
  else
    say "متوقف است"
  fi
}

case "${1:-start}" in
  start) start ;;
  stop) stop ;;
  restart) stop; start ;;
  status) status ;;
  log) tail -n 50 "$LOG_FILE" 2>/dev/null || say "لاگی نیست" ;;
  *) die "استفاده: bash deploy/run-monio.sh {start|stop|restart|status|log}" ;;
esac
