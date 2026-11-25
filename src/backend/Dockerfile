FROM python:3.12-slim

WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 DATASET_DIR=/app/data/train SETTINGS_PATH=/app/data/settings.json

COPY src/backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY src/backend/eigenfaces ./eigenfaces
COPY src/backend/app ./app
COPY data/train ./seed/train

EXPOSE 8000

CMD ["sh", "-c", "[ -d /app/data/train ] || { mkdir -p /app/data && cp -r /app/seed/train /app/data/train; }; exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --workers 1"]
