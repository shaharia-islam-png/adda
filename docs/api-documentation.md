# ADDA — API Documentation

Base URL: `/api`. Content type: JSON (multipart for uploads).
Auth: session cookie + `X-CSRFToken` header (browser) or
`Authorization: Bearer <JWT>` (native clients). All endpoints require
authentication unless marked **Public**.

Error format:

```json
{ "detail": "Human readable message." }
```

Field errors use `{ "<field>": ["message", ...] }`. HTTP codes: 200/201/204
success, 400 validation, 401 unauthenticated, 403 forbidden/not-a-member,
404 missing, 429 throttled, 503 optional service not configured.

---

## 1. Authentication — `/api/auth/`

| Method | Path | Body | Notes |
| --- | --- | --- | --- |
| GET | `/auth/csrf/` | — | **Public.** Sets `csrftoken` cookie; returns `{token}` |
| POST | `/auth/register/` | multipart: `username, email, full_name, phone?, password, password_confirm, avatar?, accept_terms` | **Public.** 201 + user; sends verification email |
| POST | `/auth/login/` | `identifier` (username **or** email), `password`, `remember_me` | **Public.** Starts session; records a `UserSession` |
| POST | `/auth/logout/` | — | Ends current session |
| GET | `/auth/me/` | — | Identity + profile + privacy summary |
| POST | `/auth/verify-email/` | `token` | **Public.** Signed token, 48h validity |
| POST | `/auth/resend-verification/` | `email` | **Public.** Generic response (no enumeration) |
| POST | `/auth/password/forgot/` | `email` | **Public.** Generic response |
| POST | `/auth/password/reset/` | `uid, token, password, password_confirm` | **Public.** 1-use token |
| POST | `/auth/password/change/` | `current_password, new_password, new_password_confirm` | Signs out all other sessions |
| GET | `/auth/sessions/` | — | Active sessions (`is_current` flagged) |
| DELETE | `/auth/sessions/<session_key>/` | — | Revoke one session |
| POST | `/auth/sessions/logout-all/` | — | Revoke all **other** devices |
| POST | `/auth/account/delete/` | `password` | Anonymizes + deactivates the account |
| POST | `/auth/token/` | `identifier, password` | **Public.** JWT for native clients |
| POST | `/auth/token/refresh/` | `refresh` | **Public.** New access token |

## 2. Profile — `/api/profile/`

| Method | Path | Notes |
| --- | --- | --- |
| GET/PATCH | `/profile/me/` | PATCH multipart: `username, full_name, phone, bio, avatar?` |
| GET | `/profile/users/<username>/` | Public profile; privacy-filtered (`is_online`, `last_seen` may be null); 404 when blocked |

## 3. Privacy — `/api/privacy/`

| Method | Path | Notes |
| --- | --- | --- |

## 4. Contacts — `/api/contacts/`

| Method | Path | Body/Query | Notes |
| --- | --- | --- | --- |
| GET | `/contacts/` | — | Contact list |
| DELETE | `/contacts/<id>/` | — | Remove a contact |
| GET | `/contacts/requests/` | — | `{incoming, outgoing, accepted}` |
| POST | `/contacts/requests/send/` | `username, message?` | Creates request; auto-accepts if mutual |
| POST | `/contacts/requests/<id>/respond/` | `action: accept\|reject` | Only the recipient may respond |
| GET | `/contacts/search/?q=` | `q ≥ 2 chars` | Username icontains or exact email/phone; hides users who blocked you |
| POST | `/contacts/block/` | `username` | Removes contact + pending requests |
| DELETE | `/contacts/block/` | `username` | Unblock |
| GET | `/contacts/blocked/` | — | Your block list |

## 5. Conversations — `/api/conversations/`

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/conversations/` | Your conversations, newest activity first; includes `last_message`, `unread_count`, `my_role`, `title`, `other_user` |
| POST | `/conversations/direct/` | `{username}` → get-or-create (403 if blocked) |
| GET | `/conversations/<id>/` | Detail (member only) |
| PATCH | `/conversations/<id>/` | `muted: bool`, `disappearing_duration: seconds\|null` (≤7 days) |
| GET | `/conversations/<id>/members/` | Group members with roles + presence |
| POST | `/conversations/<id>/read/` | Marks read + seen receipts; returns `{seen_count}` |
| GET | `/conversations/<id>/messages/?before=<iso>\|since=<iso>` | Paginated history (newest first, 30/page) |
| POST | `/conversations/<id>/messages/send/` | REST fallback: `{type, content, attachment_ids?, reply_to_id?, client_id?}` → 201 message |
| GET | `/conversations/unread-total/` | `{unread_total}` |
| GET | `/conversations/search-messages/?q=&conversation?` | Text search scoped to your memberships |

## 6. Messages — `/api/messages/`

| Method | Path | Notes |
| --- | --- | --- |
| POST | `/messages/<id>/react/` | `{emoji}` — one reaction per user per message (replace) |
| DELETE | `/messages/<id>/react/` | Remove your reaction |
| PATCH | `/messages/<id>/edit/` | `{content}` — own text messages only |
| DELETE | `/messages/<id>/delete/` | Own messages (group admins: any) — soft delete, media removed |
| POST | `/messages/<id>/pin/` · DELETE | Pin/unpin (sender or group admins) |
| POST | `/messages/forward/` | `{message_id, conversation_ids[]}` |
| GET | `/messages/search/?q=` | Global text search |

## 7. Attachments — `/api/attachments/`

| Method | Path | Notes |
| --- | --- | --- |
| POST | `/attachments/` | multipart `file` (+`duration` for voice) → `{id,url,kind,size,mime,duration}`. Whitelist: images, video, audio, PDF/Office/TXT/ZIP; size ≤ `MAX_UPLOAD_MB` (25) |
| GET/DELETE | `/attachments/<id>/` | Delete only before the file is attached to a message |

## 8. Groups — `/api/groups/`

| Method | Path | Notes |
| --- | --- | --- |
| GET/POST | `/groups/` | POST multipart: `name, description?, member_usernames[], avatar?` |
| GET/PATCH/DELETE | `/groups/<conversation_id>/` | PATCH: admins (`name, description, avatar`); DELETE: owner |
| POST | `/groups/<id>/members/` | `{usernames[]}` — admins |
| DELETE | `/groups/<id>/members/<user_id>/` | Remove member (admins) or self-leave |
| POST | `/groups/<id>/members/<user_id>/role/` | `{role: admin\|member}` — owner only |
| POST | `/groups/<id>/invite/` | Regenerates invite code (admins) |
| POST | `/groups/join/<code>/` | Join by invite code |


| Method | Path | Notes |
| --- | --- | --- |

status (`ringing → ongoing → ended/rejected/missed`) and duration.

## 10. Stories — `/api/stories/`

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/stories/feed/` | Grouped by user, non-expired, visibility-filtered, `all_viewed` flag |
| POST | `/stories/` | multipart: `type(text|image|video), media?, text?, caption?, background?, visibility, expiry_hours?≤48` |
| DELETE | `/stories/<id>/` | Owner only |
| POST | `/stories/<id>/view/` | Marks viewed (enforces visibility + blocks) |
| GET | `/stories/<id>/viewers/` | Owner only: who viewed, when |
| POST | `/stories/<id>/react/` | `{emoji}` — one per viewer |
| POST | `/stories/<id>/reply/` | `{content}` → sends a `story_reply` direct message |

## 11. Notifications — `/api/notifications/`

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/notifications/` | Paginated list (`?unread=true`) |
| GET | `/notifications/unread-count/` | `{unread}` |
| POST | `/notifications/mark-read/` | `{ids[]}` |
| POST | `/notifications/mark-all-read/` | — |
| POST | `/notifications/clear/` | Deletes all your notifications |

## 12. Runtime config — `/api/config/public/`

**Public.** Returns what the client needs without secrets:

```json
{
  "ice_servers": [{"urls": "stun:stun.l.google.com:19302"}],
  "features": {"gif": false},
  "limits": {"max_upload_mb": 25, "max_avatar_mb": 5},
  "stories": {"default_expiry_hours": 24, "max_expiry_hours": 48}
}
```

`ice_servers` includes TURN entries when `TURN_URLS` (+ credentials) are set.

---

## 13. WebSocket events

### `ws/chat/<conversation_id>/` (member-only; auth: session cookie or `?token=`)

**Client → server**

| Event | Payload | Effect |
| --- | --- | --- |
| `message:send` | `{message_type: text\|image\|…, content, attachment_ids?, reply_to_id?, client_id}` | Creates message (validated); ack + broadcast |
| `typing` | `{is_typing}` | Broadcast to others |
| `receipt:delivered` | `{message_ids}` | Marks delivered |
| `receipt:seen` | `{message_ids}` | Marks seen (respects privacy setting) + marks conversation read |
| `reaction:add` / `reaction:remove` | `{message_id, emoji?}` | Updates reactions |
| `message:edit` | `{message_id, content}` | Own text only |
| `message:delete` | `{message_id}` | Own (or group admin) |
| `message:pin` | `{message_id, pinned}` | Sender/group admin |

**Server → client**

| Event | Payload |
| --- | --- |
| `ready` | `{server_time}` (send catch-up `?since=` after this) |
| `message:ack` | `{client_id, message}` — replaces the optimistic copy |
| `message:new` | `{message}` — all members (sender dedupes by id) |
| `message:updated` | `{message}` — edits/reactions |
| `message:deleted` | `{message_id, conversation_id}` |
| `message:pinned` | `{message_id, is_pinned, conversation_id}` |
| `receipt:update` | `{message_ids, user_id, status}` |
| `typing` | `{user_id, name, is_typing}` (never echoed to sender) |
| `error` | `{code, detail, client_id?}` |

Close codes: **4401** unauthenticated, **4403** not a member.

### `ws/user/` (per-user)


**Server → client:** `pong`, `notification:new {notification}`,
`presence:update {user_id, is_online, last_seen}` (privacy-filtered),

Ringing timeout: unanswered invites are marked **missed** after 45s with a

## 14. Throttling

| Scope | Rate |
| --- | --- |
| auth (login/register/reset/token/requests) | 15/min |
| uploads (attachments, stories, avatars) | 60/min |
| search | 120/min |
| default anon / user | 120/min · 600/min |
