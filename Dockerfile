# Dockerfile triển khai FinQuant PRO Backend (Python + Microsoft ODBC 18 cho Azure SQL)
# Tương thích trực tiếp với Hugging Face Spaces (Docker, port 7860, uid=1000), Docker Compose (port 8000), Render, Railway, Azure
FROM python:3.11-slim-bookworm

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    ACCEPT_EULA=Y \
    TF_CPP_MIN_LOG_LEVEL=2 \
    TF_ENABLE_ONEDNN_OPTS=0 \
    HOME=/home/user

# Tạo user không phải root chuẩn bảo mật & yêu cầu của Hugging Face Spaces (uid=1000)
RUN useradd -m -u 1000 user

WORKDIR /app

# Cài đặt Microsoft ODBC Driver 18 for SQL Server (chuẩn kết nối Azure SQL trên Linux)
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl gnupg2 apt-transport-https ca-certificates unixodbc unixodbc-dev build-essential \
    && curl -fsSL https://packages.microsoft.com/keys/microsoft.asc | gpg --dearmor -o /usr/share/keyrings/microsoft-prod.gpg \
    && echo "deb [arch=amd64,arm64 signed-by=/usr/share/keyrings/microsoft-prod.gpg] https://packages.microsoft.com/debian/12/prod bookworm main" > /etc/apt/sources.list.d/mssql-release.list \
    && apt-get update && ACCEPT_EULA=Y apt-get install -y --no-install-recommends msodbcsql18 \
    && rm -rf /var/lib/apt/lists/*

# Dùng tensorflow-cpu trong container Linux để giảm ~450 MB image và build nhanh hơn
COPY requirements.txt /app/requirements.txt
RUN sed 's/^tensorflow>/tensorflow-cpu>/' /app/requirements.txt > /tmp/requirements.docker.txt && \
    pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r /tmp/requirements.docker.txt && \
    rm -f /tmp/requirements.docker.txt

COPY --chown=user:user artifacts /app/artifacts
COPY --chown=user:user backend /app/backend
COPY --chown=user:user app.py /app/app.py

RUN mkdir -p /app/artifacts/live_models /app/backend/cloud_uploads && \
    chown -R user:user /app

USER user

EXPOSE 7860 8000

CMD ["sh", "-c", "uvicorn backend.server:app --host 0.0.0.0 --port ${PORT:-7860}"]
