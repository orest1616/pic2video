#!/usr/bin/env bash
set -e

# Simple logs
log() { echo "[setup] $*"; }
die() { echo "[setup][error] $*" >&2; exit 1; }

# 1) Ensure we are in project root (must contain pyproject.toml or requirements.txt)
if [[ ! -f "pyproject.toml" && ! -f "requirements.txt" ]]; then
  die "Скрипт слід запускати з кореня проєкту, де є 'pyproject.toml' або 'requirements.txt'."
fi

# 2) Update system and install packages (Ubuntu / RunPod). Fallback if sudo is unavailable.
if command -v sudo >/dev/null 2>&1; then SUDO="sudo"; else SUDO=""; fi

log "Оновлення списку пакетів..."
$SUDO apt-get update -y

log "Встановлення системних залежностей: python3, venv, pip, ffmpeg, git..."
$SUDO apt-get install -y python3 python3-venv python3-pip ffmpeg git

# 3) Basic checks for python3 and pip
if ! command -v python3 >/dev/null 2>&1; then
  log "python3 не знайдено. Спроба встановити..."
  $SUDO apt-get install -y python3 || die "Не вдалося встановити python3."
fi

if ! command -v pip3 >/dev/null 2>&1; then
  log "pip3 не знайдено. Спроба встановити..."
  $SUDO apt-get install -y python3-pip || die "Не вдалося встановити python3-pip."
fi

# 4) Create and activate virtual environment
if [[ ! -d ".venv" ]]; then
  log "Створення virtualenv у .venv ..."
  python3 -m venv .venv || die "Не вдалося створити віртуальне середовище. Перевірте наявність пакету python3-venv."
else
  log "Virtualenv вже існує (.venv). Використовуємо його."
fi

# shellcheck disable=SC1091
source .venv/bin/activate
log "Активовано віртуальне середовище: $(python --version 2>/dev/null)"

# 5) Ensure pip inside venv and upgrade it
python -m pip --version >/dev/null 2>&1 || die "pip недоступний у віртуальному середовищі."
log "Оновлення pip..."
python -m pip install --upgrade pip >/dev/null

# 6) Install project dependencies
if [[ -f "pyproject.toml" ]]; then
  log "Знайдено pyproject.toml → встановлення залежностей через 'pip install .'"
  python -m pip install .
elif [[ -f "requirements.txt" ]]; then
  log "Знайдено requirements.txt → встановлення залежностей через 'pip install -r requirements.txt'"
  python -m pip install -r requirements.txt
fi

# 7) Ensure uvicorn is installed in the venv
if ! python -c 'import uvicorn' >/dev/null 2>&1; then
  log "Uvicorn не знайдено у віртуальному середовищі. Встановлюємо..."
  python -m pip install "uvicorn[standard]" fastapi
fi

# 8) Create working directories
log "Створення робочих директорій у ./data ..."
mkdir -p ./data ./data/input ./data/output ./data/jobs

# 9) Create .env if missing
if [[ -f .env ]]; then
  log ".env вже існує — не перезаписую."
else
  log "Створення .env з базовими змінними..."
  cat > .env <<'EOF'
APP_HOST=0.0.0.0
APP_PORT=8080
MORPH_WORK_DIR=./data
MAX_UPLOAD_IMAGES=10
MAX_IMAGE_SIZE_MB=25
DEFAULT_FRAMES_PER_TRANSITION=30
DEFAULT_FPS=30
EOF
fi

# 10) Export environment variables from .env for current process
set -a
if [[ -f .env ]]; then
  # shellcheck disable=SC1091
  source .env
fi
set +a

# Provide defaults if not set in .env
APP_HOST=${APP_HOST:-0.0.0.0}
APP_PORT=${APP_PORT:-8080}
export APP_HOST APP_PORT

# 11) Final info and run the server
log "Сервіс запускається на http://${APP_HOST}:${APP_PORT} (зовнішній URL залежить від RunPod endpoint)."

# Ensure app entry exists to avoid confusing error
if [[ ! -d "app" ]]; then
  die "Каталог 'app' не знайдено. Очікується 'app/main.py' з FastAPI 'app'."
fi

exec uvicorn app.main:app --host "$APP_HOST" --port "$APP_PORT"

