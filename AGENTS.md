# Коротко для агентів

- Призначення: HTTP‑сервіс, що генерує плавне морф‑відео (MP4) між 2–N зображеннями. Реалізовано класичний CPU‑морфінг (сітка + Delaunay + афінні варпи + крос‑дизолв). Інтерфейси закладені під RIFE/диffusion у майбутньому без зміни API.
- Навіщо ChatGPT: можна підключити як HTTP‑інструмент для перетворення кількох зображень користувача у відео, або дати посилання на простий веб‑UI для ручного завантаження.

## Швидкий старт

- Локально: `uvicorn app.main:app --host 0.0.0.0 --port 8080`
- Docker: `docker compose up --build` (UI на `http://localhost:${HOST_PORT:-8090}`)
- RunPod/K8s: контейнери без специфічних залежностей; маніфести в `k8s/`.

## API

- POST `/api/v1/morph` (`multipart/form-data`)
  - `files`: 2+ зображень (JPEG/PNG)
  - `frames_per_transition` (int, деф. 30), `fps` (int, деф. 30)
  - `method`: `classical|rife|diffusion` (зараз працює лише `classical`)
  - Відповідь: `video/mp4` (стрім або файл)

## Де що в коді

- Ендпойнти: `app/api/routes_morph.py`, схеми: `app/api/schemas.py`
- Пайплайн: `app/morph/pipeline.py`, двигуни: `app/morph/base.py`, класичний морф: `app/morph/classical_morph.py`
  - `rife` реалізовано через TF Hub FILM (інтерполяція кадрів) у `app/morph/film_engine.py`.
- Зберігання/джоби: `app/services/storage_service.py`, `app/services/morph_service.py`
- Веб‑UI: `web/templates/index.html`, `web/static/*`

## Обмеження і нотатки

- Потрібен ffmpeg для H.264 через `imageio-ffmpeg`; є fallback на OpenCV `VideoWriter`.
- Для методу `rife` потрібні `tensorflow` і `tensorflow_hub`; модель завантажується з `FILM_MODEL_HANDLE` (деф. `https://tfhub.dev/google/film/1`).
- Ліміти аплоадів керуються змінними оточення: `MAX_UPLOAD_IMAGES`, `MAX_IMAGE_SIZE_MB`, `ALLOWED_IMAGE_TYPES`.
- Робочі каталоги: `./data/input|output|jobs` (налаштовується `MORPH_WORK_DIR`).
