# ADDA — Setup Guide

Works on **Windows (PowerShell)**, macOS and Linux. No Docker required for
local development — Docker is an optional production path (see
`deployment-guide.md`).

---

## 1. Prerequisites

| Tool | Version | Check |
| --- | --- | --- |
| Python | 3.10+ (3.12 recommended) | `python --version` |
| Node.js | 18+ | `node --version` |
| PostgreSQL | 14+ (or use bundled SQLite for a quick start) | `psql --version` |
| Redis | 6+ (optional locally — see §5) | `redis-cli ping` |

**Windows installs:**
- Python: <https://www.python.org/downloads/> — tick *"Add Python to PATH"*.
- Node.js: <https://nodejs.org> (LTS).
- PostgreSQL: <https://www.postgresql.org/download/windows/> (remember the
  password you set for the `postgres` user).
- Redis: easiest via WSL (`wsl --install` then `sudo apt install redis-server`)
  or Memurai (<https://www.memurai.com>). For a local single-process setup you
  can skip Redis entirely (§5).

---

## 2. Get the code

```powershell
cd path\to\adda        # the monorepo root
```

Project layout: `frontend/` (React) + `backend/` (Django) + `docs/` +
`infrastructure/`.

---

## 3. Backend setup

```powershell
# 3.1 Create & activate a virtual environment
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1        # PowerShell
# macOS/Linux:  source .venv/bin/activate

# 3.2 Install dependencies
pip install -r requirements.txt

# 3.3 Create the environment file
copy .env.example .env              # macOS/Linux: cp .env.example .env
```

Edit `backend/.env`:

```ini
DJANGO_SECRET_KEY=any-long-random-string-here
DJANGO_DEBUG=true
FRONTEND_URL=http://localhost:5173
DB_ENGINE=sqlite3                   # zero-setup local start
EMAIL_BACKEND=console               # verification emails print to the terminal
```

```powershell
# 3.4 Migrate & create an admin
python manage.py migrate
python manage.py createsuperuser

# 3.5 (optional) Load demo data — accounts, chats, a group, stories
python manage.py seed_demo
```

Demo accounts (password `adda-demo-2024`): `aya`, `omar`, `riya`, `dev`.

### Using PostgreSQL instead of SQLite

1. Create a database:

```sql
CREATE DATABASE adda;
CREATE USER adda WITH PASSWORD 'adda';
GRANT ALL PRIVILEGES ON DATABASE adda TO adda;
```

2. In `.env`:

```ini
DB_ENGINE=postgresql
DB_NAME=adda
DB_USER=adda
DB_PASSWORD=adda
DB_HOST=localhost
DB_PORT=5432
```

3. `python manage.py migrate` again.

---

## 4. Frontend setup

Open a **second terminal**:

```powershell
cd frontend
npm install
copy .env.example .env              # defaults work with the dev proxy
npm run dev
```

The Vite dev server (http://localhost:5173) proxies `/api`, `/media`, `/admin`
and `/ws` to Django at :8000 — cookies stay first-party and WebSockets work
with no extra CORS configuration.

---

## 5. Real-time: with or without Redis

**Without Redis (quick local start):** the default development settings use
Django's *in-memory* channel layer and in-memory presence. Run only the
processes below — everything works in a single process.

**With Redis (multi-terminal / production-like):** set in `backend/.env`:

```ini
CHANNEL_LAYER=redis
REDIS_URL=redis://localhost:6379/1
PRESENCE_BACKEND=redis
```

---

## 6. Run everything

```powershell
# Terminal 1 (backend) — from backend/ with the venv active
python manage.py runserver           # serves HTTP + WebSockets (ASGI via daphne)

# Optional: background tasks (needs Redis; or skip and use commands in §7)
celery -A config worker -l info
celery -A config beat -l info

# Terminal 2 (frontend)
npm run dev
```

- App: <http://localhost:5173>
- API: <http://localhost:8000/api/>
- Django admin: <http://localhost:8000/admin/>
- Health probe: <http://localhost:8000/api/config/public/>

---

## 7. Housekeeping commands

```powershell
python manage.py expire_stories         # delete expired stories + media
python manage.py purge_disappearing     # hard-delete expired disappearing messages
python manage.py test                   # full backend test suite (73 tests)
```

Frontend checks:

```powershell
npm run test      # vitest suites
npm run build     # production bundle
```

---

## 8. First run checklist

1. Open <http://localhost:5173> → land on the ADDA marketing site.
2. **Get Started** → register (avatar optional) → you're in the app.
3. Search a username (e.g. the seeded `omar`) → send a contact request or
   start chatting directly.
4. Open ADDA in a second browser profile as another user — messages, typing
   indicators, receipts, reactions and presence update live.
   microphone/camera permission; both users must be online).
6. Try stories: **Stories → Add story**, then view it as the other user.

---

## 9. Troubleshooting

| Symptom | Fix |
| --- | --- |
| `runserver` logs WS 401 | You opened the socket without being logged in; sign in first. |
| Registration works but no email | `EMAIL_BACKEND=console` prints the link to terminal 1 — copy it into the browser. |
| WebSockets fail through a corporate proxy | Ensure the proxy passes `Upgrade`/`Connection` headers (nginx sample in `infrastructure/`). |
| `database is locked` (SQLite) | Normal under heavy parallel access; switch to PostgreSQL. |
| PowerShell blocks venv activation | `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`. |

---

## 10. Resetting everything

```powershell
# Backend
Remove-Item db.sqlite3                # macOS/Linux: rm db.sqlite3
Remove-Item -Recurse media            # uploaded files (optional)
python manage.py migrate
python manage.py seed_demo

# Frontend
Remove-Item -Recurse node_modules, dist
npm install
```
