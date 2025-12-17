Colab quick start (no Docker)

Run the following cells in Google Colab in order. These commands install deps, load the project, start FastAPI, and expose a public URL via ngrok.

1) System packages

```python
!apt-get -y install ffmpeg
```

2) Python dependencies (includes FILM for `rife`)

```python
!pip -q install fastapi uvicorn pydantic python-multipart jinja2 opencv-python-headless numpy imageio imageio-ffmpeg tensorflow tensorflow-hub pyngrok
```

3) Get the project code into Colab

- Option A (upload ZIP of this repo):
```python
import io, zipfile, os
from google.colab import files
up = files.upload()  # choose your repo ZIP
zip_name = next(iter(up))
workdir = "/content/pic2video"
os.makedirs(workdir, exist_ok=True)
with zipfile.ZipFile(io.BytesIO(up[zip_name])) as zf:
    zf.extractall(workdir)
%cd /content/pic2video
```

- Option B (git clone — set your URL):
```python
REPO_URL = ""  # e.g. "https://github.com/you/pic2video.git"
if REPO_URL:
    %cd /content
    !git clone "$REPO_URL" pic2video
    %cd /content/pic2video
else:
    print("Set REPO_URL to use git clone, or use the ZIP method above.")
```

4) Env vars (optional but recommended for FILM caching)

```python
import os
os.environ["FILM_MODEL_HANDLE"] = os.environ.get("FILM_MODEL_HANDLE", "https://tfhub.dev/google/film/1")
os.environ["TFHUB_CACHE_DIR"] = os.environ.get("TFHUB_CACHE_DIR", "/content/tfhub_cache")
os.makedirs(os.environ["TFHUB_CACHE_DIR"], exist_ok=True)
```

5) Start FastAPI (background)

```python
import os
%cd /content/pic2video
!nohup uvicorn app.main:app --host 0.0.0.0 --port 8080 >/content/server.log 2>&1 &
print("Server started on :8080; logs: /content/server.log")
```

6) Expose public URL with ngrok

Спочатку отримайте безкоштовний токен ngrok:
1. Зареєструйтеся на https://dashboard.ngrok.com/signup
2. Скопіюйте ваш authtoken зі сторінки https://dashboard.ngrok.com/get-started/your-authtoken
3. Вставте його в код нижче замість `"ВАШ_NGROK_TOKEN"`

```python
import os
from pyngrok import ngrok

# Вставте свій токен тут (або встановіть змінну оточення NGROK_AUTHTOKEN)
NGROK_TOKEN = "ВАШ_NGROK_TOKEN"  # отримайте на https://dashboard.ngrok.com/get-started/your-authtoken

token = os.getenv("NGROK_AUTHTOKEN", NGROK_TOKEN)
if token and token != "ВАШ_NGROK_TOKEN":
    ngrok.set_auth_token(token)
    public_url = ngrok.connect(8080, "http")
    print("Public URL:", public_url)
else:
    print("⚠️ Будь ласка, встановіть NGROK_AUTHTOKEN!")
    print("Отримати токен можна тут: https://dashboard.ngrok.com/get-started/your-authtoken")
```

7) Open the UI

- Open the printed `Public URL` → you should see the web UI. Click "Додати демо‑фото" and then "Згенерувати відео".

8) (Optional) Quick API test

```python
import requests
r = requests.get(str(public_url) + "/docs")
print("Docs status:", r.status_code)
```

9) View logs

```python
!tail -n 200 /content/server.log
```

