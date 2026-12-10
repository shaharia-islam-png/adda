# ADDA — Deployment Guide

Target: a small production deployment (single VM or container host) serving
web + API + WebSockets with PostgreSQL and Redis.

---

## 1. Topology

| Component | Role | Notes |
| --- | --- | --- |
| nginx | TLS termination, static files, `/api` & `/media` proxy, `/ws` upgrade | sample config included |
| Django (ASGI) | REST + WebSockets | run with **Daphne** or Uvicorn behind the ASGI app (`config.asgi:application`); run ≥2 workers only with Redis |
| PostgreSQL 14+ | source of truth | |
| Redis 6+ | channel layer + presence | required for multi-worker |
| Celery worker + beat | story expiry, disappearing-message purge | |
| TURN (optional) | WebRTC relay for strict NATs | coturn works |

---

## 2. Environment (backend/.env)

```ini
DJANGO_SECRET_KEY=<50+ random chars>
DJANGO_DEBUG=false
DJANGO_ALLOWED_HOSTS=app.example.com
FRONTEND_URL=https://app.example.com

DB_ENGINE=postgresql
DB_NAME=adda
DB_USER=adda
DB_PASSWORD=<strong>
DB_HOST=postgres.internal
DB_PORT=5432

CHANNEL_LAYER=redis
REDIS_URL=redis://redis.internal:6379/1
PRESENCE_BACKEND=redis
CELERY_BROKER_URL=redis://redis.internal:6379/2

EMAIL_BACKEND=smtp
EMAIL_HOST=smtp.example.com
EMAIL_PORT=587
EMAIL_HOST_USER=...
EMAIL_HOST_PASSWORD=...
EMAIL_USE_TLS=true
DEFAULT_FROM_EMAIL=ADDA <no-reply@example.com>

FILE_STORAGE=local            # s3 / cloudinary when configured
MAX_UPLOAD_MB=25

# Optional integrations
TURN_URLS=turn:turn.example.com:3478?transport=udp
TURN_USERNAME=
TURN_PASSWORD=
TENOR_API_KEY=

CORS_ALLOWED_ORIGINS=https://app.example.com
CSRF_TRUSTED_ORIGINS=https://app.example.com
SECURE_SSL_REDIRECT=true
```

Frontend build (`frontend/.env`): leave `VITE_API_BASE`/`VITE_WS_BASE` empty
when same-origin behind nginx.

**Production settings enforce**: `DEBUG=false`, PostgreSQL, Redis channel
layer, `ALLOWED_HOSTS`, HSTS, secure cookies, SSL redirect. Boot fails fast
with a clear message if any of these are missing.

## 3. Deploy steps (bare metal / VM)

```bash
# backend
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python manage.py migrate --settings=config.settings.production
python manage.py collectstatic --noinput --settings=config.settings.production
daphne -b 127.0.0.1 -p 8000 config.asgi:application        # HTTP + WS

# run with a process manager (systemd unit example below)
celery -A config worker -l info --settings=config.settings.production
celery -A config beat  -l info --settings=config.settings.production

# frontend
cd ../frontend
npm ci && npm run build          # -> dist/ served by nginx
```

systemd sketch:

```ini
[Service]
WorkingDirectory=/srv/adda/backend
Environment=DJANGO_SETTINGS_MODULE=config.settings.production
ExecStart=/srv/adda/backend/.venv/bin/daphne -b 127.0.0.1 -p 8000 config.asgi:application
Restart=always
```

## 4. nginx sample (also at infrastructure/nginx/default.conf)

```nginx
server {
    listen 443 ssl http2;
    server_name app.example.com;
    ssl_certificate     /etc/letsencrypt/live/app.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/app.example.com/privkey.pem;

    client_max_body_size 30m;

    location /static/ { alias /srv/adda/backend/static/; }
    location /media/  { alias /srv/adda/backend/media/; }

    location /ws/ {
        proxy_pass http://127.0.0.1:8000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_read_timeout 300s;
    }

    location / {
        root /srv/adda/frontend/dist;
        try_files $uri /index.html;
    }

    location ~ ^/(api|admin)/ {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto https;
    }
}
```

`SECURE_PROXY_SSL_HEADER` is already enabled in production settings — keep the
`X-Forwarded-Proto` header line.

## 5. Docker Compose (all-in-one)

```bash
cp backend/.env.example backend/.env    # fill values
docker compose up --build
```

Services: `postgres`, `redis`, `backend` (daphne), `worker` + `beat` (celery),
`frontend` (nginx serving built SPA + reverse proxy). Ports: **80** (nginx),
**8000** (direct backend, dev/probe).

## 6. Optional infrastructure

### TURN
Not required in v1 — real-time messaging uses the built-in STUN entry only when
the public config endpoint lists one.

### Object storage (S3/Cloudinary)
Uncomment `django-storages`/`boto3` in `requirements.txt`, set `FILE_STORAGE=s3`
+ credentials, and adapt `STORAGES["default"]`. The `Attachment`/`UserProfile`
models use the storage backend transparently. Keep `media/` on disk only for
single-node deployments (volume backup required).

### Email
Any SMTP provider. During staging, `EMAIL_BACKEND=console` prints links.

## 7. Post-deploy checklist

- [ ] `GET /api/config/public/` returns expected feature flags
- [ ] Register → verification email arrives (or console link while staging)
- [ ] Two browsers exchange messages in real time (open two profiles)
- [ ] `wss://` connects (browser devtools → Network → WS → 101)
- [ ] Seen receipts appear when the other profile reads the chat
- [ ] `python manage.py expire_stories` runs (or Celery beat handles it)
- [ ] Admin at `/admin/` accessible to staff only; message content hidden
- [ ] Backups: `pg_dump` cron + `media/` volume snapshot
- [ ] `DJANGO_DEBUG=false` verified (no debug pages on errors)

## 8. Scaling notes

- Run several Daphne workers only after `CHANNEL_LAYER=redis` +
  `PRESENCE_BACKEND=redis` (in-memory layer/presence is per-process).
- Sticky sessions are not required; channel groups are shared via Redis.
- Consider read replicas for heavy message search; add full-text search
  (Postgres `tsvector`) when `icontains` becomes a bottleneck.
- Long-lived sockets: raise nginx `proxy_read_timeout` and daphne limits.
