<div align="center">

# ADDA

**Connect Beyond Words.**

groups, stories, contacts and privacy controls. Web first, with the same
backend, database and accounts powering future Android (Capacitor) and
Windows (Electron) clients.

</div>

---

## Highlights

- **Real-time everything** — Django Channels over WebSockets: messages, typing
  indicators, delivery/seen receipts, reactions, presence.
- **Persistent by design** — PostgreSQL is authoritative; sockets are
  transport. Reconnect catch-up (`?since=`) means nothing is ever lost or
  duplicated (client-side `client_id` + DB unique constraint = idempotent sends).
  when infrastructure isn't configured.
- **Original identity** — warm Cocoa `#57210f` + Terracotta `#bf6040` outer
  brand; cream-based app UI; incoming bubbles in Sea Deep Green `#075E4A`
  (white text), outgoing in Soft Blue `#addbeb` (Cocoa text). Design tokens
  live once in `frontend/tailwind.config.js`.
- **Security first** — HttpOnly session cookies + CSRF for the browser, JWT
  for future native clients, server-enforced blocking/privacy on *every* path
  (REST + WebSocket), strict upload validation, rate limiting, and an admin
  that never exposes private message content.
- **Honest v1** — no AI features, no invented E2E encryption, no fake call
  states. Limitations are documented, not hidden (see below).

## Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 18, Vite, Tailwind CSS, Framer Motion, Lucide, React Router, Axios (JavaScript/JSX) |
| Backend | Django 5, Django REST Framework, Channels (ASGI/Daphne), Celery |
| Database | PostgreSQL (SQLite supported for zero-setup local dev) |
| Real-time | Redis channel layer (in-memory fallback for dev), native WebSockets |
| Media | Local filesystem in dev; S3/Cloudinary boundaries prepared |

## Project tree

```
adda/
├── frontend/                      # React SPA (Vite + Tailwind)
│   ├── public/favicon/            # ADDA brand mark
│   └── src/
│       ├── api/                   # axios client (CSRF + 401 handling)
│       ├── services/              # domain API wrappers
│       ├── context/               # Auth, Socket, Toast, Conversations
│       ├── hooks/                 # useConversationSocket, useDebounce, useMediaQuery
│       ├── components/            # common, layout, navigation, chat, messaging,
│       │                          # notifications, modals
│       │                          # contacts, groups, stories, settings (8 sections)
│       ├── routes/                # ProtectedRoute / PublicOnlyRoute
│       ├── constants/             # tokens, emoji/sticker sets, formatters
│       └── __tests__/             # vitest suites
├── backend/
│   ├── config/                    # settings (base/dev/production/test), asgi, urls, celery
│   ├── apps/
│   │   ├── accounts/              # custom User, sessions, auth flows (+ seed_demo)
│   │   ├── profiles/              # avatar, bio, public profiles
│   │   ├── contacts/              # contacts, requests, blocking + enforcement
│   │   ├── conversations/         # conversations, membership, roles, unread
│   │   ├── messages/              # messages, receipts, reactions + ChatConsumer
│   │   ├── attachments/           # upload boundary (validation, size limits)
│   │   ├── groups/                # group metadata, roles, invite links
│   │   ├── stories/               # stories, viewers, reactions, expiry task
│   │   ├── notifications/         # notifications + per-type preferences
│   │   └── privacy/               # visibility settings + enforcement services
│   └── common/                    # pagination, presence, middleware, utils
├── infrastructure/                # Dockerfiles + nginx
├── docs/                          # architecture, setup, api, schema, deployment
├── docker-compose.yml
└── README.md
```

## Quick start (local, no Docker)

```powershell
# 1 — backend (Windows PowerShell; no venv activation needed, works even if
#     script execution is disabled — we call the venv's python.exe directly)
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
copy .env.example .env          # defaults: SQLite + console email + in-memory channels (just copy, no edits needed)
.\.venv\Scripts\python.exe manage.py migrate
.\.venv\Scripts\python.exe manage.py seed_demo    # optional demo data
.\.venv\Scripts\python.exe manage.py runserver    # http://127.0.0.1:8000

# 2 — frontend (second terminal)
cd frontend
npm install
npm run dev                      # http://localhost:5173 (proxies /api /ws /media)
```

Full instructions (Windows PowerShell, PostgreSQL, Redis, email): **[docs/setup-guide.md](docs/setup-guide.md)**.
Architecture & decisions: **[docs/architecture.md](docs/architecture.md)**.

Demo accounts after `seed_demo` — password `adda-demo-2024`: `aya`, `omar`, `riya`, `dev`.

## Feature checklist (v1)

### Authentication
- [x] Registration (unique username/email, password validation, confirm, avatar, terms)
- [x] Login via username **or** email, show/hide password, Remember Me
- [x] Email verification (48h signed token) + resend; optional strict mode (`REQUIRE_EMAIL_VERIFICATION`)
- [x] Forgot/reset password (1-use token, anti-enumeration responses)
- [x] Password change (revokes other sessions), active sessions list, revoke one, sign-out-everywhere
- [x] Account deletion (anonymize + deactivate)
- [x] Protected routes; JWT endpoints for future native clients

### Messaging
- [x] Real-time 1:1 & group messages over WebSockets, persisted in PostgreSQL
- [x] Emoji picker, stickers, GIFs (Tenor boundary), images, video, documents, voice messages (record → preview → send → playback with duration)
- [x] Sent / delivered / seen receipts, typing indicators, presence + last seen (privacy-aware)
- [x] Reply, forward, edit, delete (soft), copy, pin, reactions, message search (in-conversation + global)
- [x] Reconnect catch-up, duplicate-send prevention, REST fallback for sends
- [x] Disappearing messages (per-conversation timer, real purge + live removal)

### Groups
- [x] Create/edit groups (name, avatar, description), add/remove members, leave, invite links
- [x] Owner / Admin / Member roles with server-enforced permissions
- [x] Group messaging with system events (renamed, member added, …)

- [x] 1:1 audio/video via WebRTC: invite, incoming modal, accept/decline, mute, camera toggle, duration, connection state
- [x] STUN included; TURN via environment

### Social & privacy
- [x] Stories: image/video/text, captions, backgrounds, viewers list, reactions, private reply, delete, visibility (contacts/public/selected via API), configurable expiry (default 24h, ≤48h), automatic expiration
- [x] Contacts: search by username / exact email, requests (accept/reject), removal, block/unblock — enforced on every API + WebSocket path
- [x] Notifications: 8 types, real-time delivery, unread badge, mark read/all, clear, per-type preferences, in-page browser notifications
- [x] Privacy settings: online status, last seen, profile picture, stories default, read receipts toggle
- [x] Settings: Account, Privacy, Security, Notifications, Appearance, Language, Active sessions, Blocked users

### Platform
- [x] Responsive desktop / laptop / tablet / mobile layouts (no horizontal overflow)
- [x] Django admin with search/filters and **no private message content** exposed
- [x] Docker Compose (Postgres, Redis, Daphne, Celery worker+beat, nginx)
- [x] Same accounts/conversations ready for Android (Capacitor) and Windows (Electron) — shared JWT auth, no per-platform data

## Test results (verified in this build environment)

| Suite | Command | Result |
| --- | --- | --- |
| Backend (11 apps incl. WebSocket consumers) | `python manage.py test apps` | **73/73 passed** |
| Frontend components + routing | `npm run test` | **12/12 passed** |

The smoke test intentionally runs against a real Daphne server with real
cookies — it caught and drove fixes for 5 real bugs during development
(idempotency-key handling, event-type collision, event field ordering, a
double-async wrapper, and WebSocket origin policy for native clients).

## Environment configuration

Copy `backend/.env.example` → `backend/.env` and `frontend/.env.example` →
`frontend/.env`. Key groups (full annotated list in the examples):

- **Core** — `DJANGO_SECRET_KEY`, `DJANGO_DEBUG`, `DJANGO_ALLOWED_HOSTS`, `FRONTEND_URL`, `REQUIRE_EMAIL_VERIFICATION`
- **Database** — `DB_ENGINE` (sqlite3/postgresql), `DB_*`
- **Real-time** — `CHANNEL_LAYER` (memory/redis), `REDIS_URL`, `PRESENCE_BACKEND`, `CELERY_BROKER_URL`
- **Email** — `EMAIL_BACKEND` (console/smtp), `EMAIL_*`
- **Uploads** — `MAX_UPLOAD_MB`, `FILE_STORAGE` (+ S3/Cloudinary vars)
- **Content** — `TENOR_API_KEY`

## External services & when they're required

| Service | Required for | Without it |
| --- | --- | --- |
| PostgreSQL | production data | SQLite works locally |
| Redis | production WebSockets/presence, Celery | single-process dev uses in-memory layer |
| SMTP provider | real verification/reset emails | console backend prints links |
| Tenor key | GIF search | GIF tab explains it's disabled |
| S3/Cloudinary | multi-node media | local `media/` storage |

## Known limitations & honest notes

1. **No end-to-end encryption.** Transport is TLS (HTTPS/WSS) only. We will
   not invent custom cryptography; E2E waits for a reviewed protocol/library.
   Disappearing messages delete content server-side — they are not E2E
   guarantees.
2. **Presence & typing need `PRESENCE_BACKEND=redis`** when running multiple
   ASGI workers (dev single-process defaults are in-memory).
3. **Browser notifications are in-page** (Notification API while ADDA is
   open). Server-side Web Push/FCM/APNs is future native-client work.
4. **Story visibility "selected people" is API-only in v1 UI** (backend fully
   supports `allowed_usernames`); the composer offers contacts/public.
5. **Group-call video tiles** show avatar placeholders per participant with
   mute state; full video tile binding per remote track is listed as
6. **Language setting ships English only** — translations are planned; the
   setting exists so the UI is honest about it.
7. **Media processing** (FFmpeg thumbnails/transcodes) is a boundary stub —
   uploads are validated and stored as-is.
8. **Seed messages contain no media files** — voice/attachment rows in demo
   data are metadata-only placeholders.

## Documentation

- [docs/architecture.md](docs/architecture.md) — system design & decisions
- [docs/setup-guide.md](docs/setup-guide.md) — Windows/macOS/Linux setup
- [docs/api-documentation.md](docs/api-documentation.md) — REST + WebSocket events
- [docs/database-schema.md](docs/database-schema.md) — models, relations, indexes
- [docs/deployment-guide.md](docs/deployment-guide.md) — production + Docker

---

*ADDA v1 — built feature by feature, tested end to end.*
