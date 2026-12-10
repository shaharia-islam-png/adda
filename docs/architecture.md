# ADDA — Architecture

**ADDA — Connect Beyond Words.** A full-stack real-time communication platform
(web first, with architecture prepared for Android via Capacitor and Windows via
Electron sharing the same backend API and accounts).

This document explains the system shape and the reasoning behind key decisions.

---

## 1. System overview

```
┌──────────────────────────────────────────────────────────────────────────┐
│                                  Clients                                 │
│  ┌────────────────────┐   ┌──────────────────┐   ┌────────────────────┐  │
│  │ Web (React + Vite) │   │ Android (future) │   │ Windows (future)   │  │
│  │  - REST (axios)    │   │  Capacitor       │   │  Electron          │  │
│  │  - WS (native)     │   │  same REST + WS  │   │  same REST + WS    │  │
│  └─────────┬──────────┘   └────────┬─────────┘   └─────────┬──────────┘  │
└────────────┼───────────────────────┼───────────────────────┼─────────────┘
             │ HTTPS + WSS           │ HTTPS + WSS           │ HTTPS + WSS
┌────────────▼───────────────────────▼───────────────────────▼─────────────┐
│                       nginx (TLS, static, /ws upgrade)                   │
└────────────┬─────────────────────────────────────────────▲───────────────┘
             │ /api, /admin, /media                        │ /ws
┌────────────▼────────────────────┐        ┌─────────────────┴──────────────┐
│        Django (ASGI)            │        │   External real-time services  │
│  Daphne/UVicorn workers         │        │  Redis (channel layer, cache)  │
│  │ DRF REST API (11 apps)  │    │        │  STUN/TURN (WebRTC relays)     │
│  │ Channels WS consumers   │────┼────────┤  SMTP (verification email)     │
│  │ Celery workers + beat   │    │        │  S3/Cloudinary (media, opt.)   │
│  └───────────┬─────────────┘    │        └────────────────────────────────┘
└──────────────┼──────────────────┘
               │
      ┌────────▼─────────┐
      │   PostgreSQL     │  ← single source of truth for every platform
      └──────────────────┘
```


Real-time events ride the same authenticated WebSocket used for
notifications, presence, chat messages and receipts.


"not configured" state — never a fake screen.

---

## 2. Monorepo layout

```
adda/
├── frontend/                React 18 + Vite + Tailwind (JavaScript/JSX)
│   └── src/
│       ├── api/             axios instance + interceptors (CSRF, 401)
│       ├── services/        typed API wrappers per domain
│       ├── context/         Auth, Socket, Toast, Conversations
│       ├── hooks/           useConversationSocket, useDebounce, useMediaQuery
│       ├── components/      common / layout / navigation / chat / messaging /
│       │                    notifications / modals
│       │                    contacts / groups / stories / settings
│       ├── routes/          ProtectedRoute, PublicOnlyRoute
│       ├── constants/       design tokens, emoji/sticker data, helpers
│       └── __tests__/       vitest + testing-library suites
├── backend/
│   ├── config/              settings (base/dev/production/test), asgi, urls, celery
│   ├── apps/
│   │   ├── accounts/        custom User, sessions, auth flows, emails
│   │   ├── profiles/        UserProfile (avatar, bio)
│   │   ├── contacts/        Contact, ContactRequest, BlockedUser + enforcement
│   │   ├── conversations/   Conversation, ConversationMember + permissions
│   │   ├── messages/        Message, receipts, reactions + ChatConsumer  (label `chat`)
│   │   ├── attachments/     Attachment upload/validation boundary
│   │   ├── groups/          Group metadata, roles, invite links
│   │   ├── stories/         Story, views, reactions, expiry task
│   │   ├── notifications/   Notification + per-type preferences
│   │   └── privacy/         UserPrivacySettings + visibility services
│   └── common/              pagination, presence, middleware, utils, public config
├── infrastructure/          Dockerfiles, nginx
├── docs/                    architecture / setup / api / schema / deployment
├── docker-compose.yml
└── README.md
```

Design rules observed throughout: business logic lives in `services.py`,
permissions in `permissions.py`, WebSocket logic in `consumers.py`,
background work in `tasks.py`/management commands, and views stay thin.

---

## 3. Key design decisions

### 3.1 Session cookies for the web, JWT for native clients

- **Browser:** HttpOnly `sessionid` cookie + `X-CSRFToken` header on every
  unsafe request (DRF `SessionAuthentication` enforces CSRF). No tokens in
  localStorage — immune to XSS token theft.
- **Native (future):** `POST /api/auth/token/` issues SimpleJWT access/refresh
  pairs. The same user rows, conversations and permissions apply.
- **WebSockets** authenticate via the session cookie (browser) or
  `?token=<JWT>` / `Authorization: Bearer` (native). Both paths are tested.

### 3.2 Django Channels for all real-time state

Two socket endpoints keep concerns separate:

| Endpoint | Responsibility |
| --- | --- |
| `ws/chat/<uuid>/` | messages, typing, receipts, reactions, pinning |

- **Persistence is authoritative:** Postgres holds messages; WS is transport.
  Clients catch up after reconnect via `GET /messages/?since=<iso>` — so a
  dropped socket can never lose or reorder data.
- **Duplicate prevention:** clients generate a `client_id` (UUID) per send;
  the server dedupes with a DB unique constraint `(conversation, sender,
  client_id)` and returns the original message — idempotent sends.
- **Delivery/seen receipts are client-acknowledged:** receiving a
  `message:new` triggers a `receipt:delivered` ack; viewing + focus triggers
  `receipt:seen` (respects the recipient's read-receipt privacy setting).
- **Presence** is tracked per-connection (channel name) so multi-tab use is
  correct. In-memory for single-process dev; Redis-backed class included for
  multi-worker production (`PRESENCE_BACKEND=redis`).
- **Origin policy:** browser origins are validated strictly; non-browser
  clients (no Origin header) must still pass JWT/session auth and are closed
  with 4401 otherwise.

### 3.3 Blocking is enforced server-side, everywhere

`apps/contacts/services.py` is the single enforcement point used by message
creation (WS + REST), direct-conversation creation, contact requests, search
results, story viewing/replies. Blocked users cannot reach
each other through any API path or WebSocket.

### 3.4 Privacy as a service layer

`apps/privacy/services.py` (`can_see_online`, `can_see_last_seen`,
`can_see_profile_picture`, `read_receipts_enabled`) is the only
place visibility is decided — consumed by serializers, presence broadcasts and
views alike. Blocked relations always override to "hidden".

### 3.5 Honest external-service boundaries

Every optional integration degrades loudly, not silently:

| Capability | Env | Without it |
| --- | --- | --- |
| GIF search | `TENOR_API_KEY` | GIF tab explains it's disabled; emoji/stickers unaffected |
| Email | `EMAIL_BACKEND=console` | Verification/reset links print to the server log |
| S3/Cloudinary | `FILE_STORAGE` | Local `media/` storage (dev) |

### 3.6 Background jobs are optional-but-real

Story expiration and disappearing-message purge run as Celery tasks
(`config/celery.py` beat schedule) **and** as management commands
(`expire_stories`, `purge_disappearing`) so a local setup without Redis still
has a documented path. Expiry semantics: stories become invisible at
`expires_at` and are hard-deleted (media included) by the next task run;
disappearing messages are hard-deleted and a `message:deleted` broadcast
removes them live from open clients.

### 3.7 Security posture (v1, stated plainly)

- Password hashing (Argon2-capable validators), throttling on auth/upload/
  search scopes, strict upload validation (MIME whitelist + Pillow verify),
  size limits, server-side permission checks on every object.
- Transport security: HTTPS/WSS + HSTS in production settings.
- **End-to-end encryption is intentionally NOT implemented.** We do not
  invent custom cryptography; adopting a reviewed protocol (e.g. MLS) is
  future work. `message:deleted`/disappearing timers are not E2E guarantees.
- Admin never exposes message *content* — metadata only (`MessageAdmin`).

### 3.8 Frontend architecture

- One `axios` client owns CSRF bootstrap + 401 redirect behavior; all
  endpoints are called through domain services — no fetch sprinkled in
  components.
- `SocketContext` = single user socket with exponential-backoff reconnect +
  heartbeat. `useConversationSocket` = per-conversation socket with its own
  reconnect budget. Handlers live in refs to survive re-renders.
- Design tokens live once in `tailwind.config.js` (olive/lime brand with
  mint surfaces; olive incoming / periwinkle outgoing bubbles).

---

## 4. Request lifecycle examples

**Send a message (happy path):**
1. Composer builds `{type:"message:send", message_type:"text", client_id, content}`.
2. If the chat socket is open → WS; else `POST /conversations/<id>/messages/send/`.
3. Server: membership → dedupe → block rules → validation → transaction
   (message + attachments + receipts) → mention/message notifications →
   `message:ack` to sender + `message:new` to the conversation group.
4. Sender's other tabs receive `message:new` and dedupe by message id.
5. Recipients ack `receipt:delivered`; on focus they send `receipt:seen`,
   which fans back to the sender as `receipt:update` (✓✓ states).

**Story lifecycle:**
`POST /api/stories/` (media or text, visibility, expiry ≤48h) → visible in
feed while `expires_at > now` → Celery beat / management command deletes it →
file removed.

---

## 5. What v1 explicitly does not include

- Push notifications via FCM/APNs or Web Push/VAPID server (in-page browser
  notifications are implemented; native push is native-client work).
- Chat "locks" beyond standard auth (documented privacy claim, no false ones).
- AI features (explicitly out of scope for v1).
