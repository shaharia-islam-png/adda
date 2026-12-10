# ADDA — Database Schema

Engine: **PostgreSQL** in production (SQLite supported for local dev).
Custom user model from day one (`AUTH_USER_MODEL = accounts.User`) — before
any migration existed — so there is exactly one account record per person
across web/Android/Windows.

Conventions: UUID primary keys for shareable entities (Conversation, Message,
Story); auto BigAutoField elsewhere; `created_at`/`updated_at`
timestamps; FK delete behavior chosen deliberately (see notes).

---

## 1. Entity relationship map

```
User (accounts) ──┬──1:1── UserProfile            (avatar, bio)
                  ├──1:1── UserPrivacySettings    (visibility choices)
                  ├──1:1── UserNotificationSettings (per-type toggles)
                  ├──1:N── UserSession            (device sessions)
                  ├──1:N── Attachment             (uploads)
                  │
                  ├──N:M── Contact (directional)  user → contact
                  ├──N:M── ContactRequest         from_user → to_user (status)
                  ├──N:M── BlockedUser            blocker ✕ blocked
                  │
                  ├──1:N── Conversation ──┬──1:N── ConversationMember (role, read ptr, mute)
                  │                       │          uniq(conversation, user)
                  │                       ├──1:1── Group (name, avatar, description, invite_code)
                  │                       ├──1:N── Message ──┬── N:M MessageAttachment → Attachment
                  │                       │                  ├── 1:N MessageReaction (uniq per user)
                  │                       │                  ├── 1:N MessageReceipt (uniq per user, status)
                  │                       │                  ├── FK reply_to → Message (SET_NULL)
                  │                       │                  └── FK story → Story (SET_NULL)
                  │                       └── disappearing_duration (seconds|null)
                  │
                  ├──1:N── Story ──┬──1:N── StoryView  (uniq story+viewer)
                  │                ├──1:N── StoryReaction (uniq story+user)
                  │                └── M2M allowed_users (visibility=selected)
                  │
                  └──1:N── Notification (recipient, actor?, type, data JSON)
```

---

## 2. Tables and key fields

### accounts_user
| Column | Type | Notes |
| --- | --- | --- |
| id | BigAutoField PK | |
| username | varchar(32) UNIQUE | regex `^[a-zA-Z0-9_.]{3,32}$` |
| email | varchar(254) UNIQUE | login identifier; indexed |
| phone | varchar(20) UNIQUE NULL | optional discovery identifier |
| full_name | varchar(80) | display name |
| password | varchar(128) | hashed (never plaintext) |
| is_verified / verified_at | bool / datetime NULL | email verification |
| last_seen_at | datetime NULL, indexed | presence fallback |
| is_active, is_staff, is_superuser | bool | `is_active=False` after deletion |

**Account deletion** = anonymize (`deleted_<hex>` username, `@deleted.adda.local`
email, unusable password, avatar cleared) rather than row deletion — keeps
message/thread FKs valid without exposing identity.

### accounts_usersession
`(user FK CASCADE, session_key char64, ip, user_agent, device, created_at,
last_activity)` — UNIQUE(user, session_key). Feeds the "Active sessions" UI.
The `common.UserActivityMiddleware` refreshes `last_activity` at most once
per minute per request.

### profiles_userprofile
`(user 1:1 CASCADE, avatar image NULL, bio varchar280, updated_at)`.

### privacy_userprivacysettings
`(user 1:1 CASCADE)` + `online_status_visibility, last_seen_visibility,
(each `everyone|contacts|nobody`) + `read_receipts_enabled bool`.
Created automatically via post_save signal — every user always has one.

### contacts_*
- `contacts_contact(user FK, contact FK, nickname, created_at)`
  UNIQUE(user, contact) — directional; symmetric friendship = two rows.
- `contacts_contactrequest(from_user FK, to_user FK, message, status
  pending|accepted|rejected, responded_at)` UNIQUE(from,to) +
  CHECK(from != to).
- `contacts_blockeduser(blocker FK, blocked FK)` UNIQUE pair + CHECK.

### conversations_conversation
| Column | Type | Notes |
| --- | --- | --- |
| id | UUID PK | public-safe identifier |
| conversation_type | direct \| group | indexed |
| created_by | FK User SET_NULL | |
| direct_key | char64 UNIQUE NULL | SHA-256 of sorted user ids → guarantees one 1:1 row per pair |
| disappearing_duration | int NULL | seconds; drives per-message `expires_at` |

### conversations_conversationmember
`(conversation FK CASCADE, user FK CASCADE, role member|admin|owner,
joined_at, last_read_at, is_muted, is_active, left_at)`
UNIQUE(conversation, user); indexed (user, is_active).
`is_active=False` = left/removed (history preserved). Group roles are stored
here rather than a separate GroupMember table — one membership row per
conversation avoids duplicated state; roles are only meaningful for groups.

### groups_group
`(conversation 1:1 CASCADE, name, avatar FK Attachment SET_NULL,
description, invite_code char12 UNIQUE NULL, created_at, updated_at)`.

### chat_message (app label `chat`; django.contrib.messages owns "messages")
| Column | Type | Notes |
| --- | --- | --- |
| id | UUID PK | |
| conversation | FK CASCADE | indexed (conversation, created_at) and (conversation, is_deleted) |
| sender | FK User CASCADE | |
| type | text\|image\|video\|voice\|file\|sticker\|gif\|story_reply\|system | |
| content | text | text body / sticker char / gif url / caption |
| reply_to | FK self SET_NULL | |
| story | FK stories.Story SET_NULL | story_reply provenance |
| forwarded_from_name | char80 | denormalized display name |
| client_id | UUID NULL | **UNIQUE(conversation, sender, client_id)** → idempotent sends |
| expires_at | datetime NULL, indexed | disappearing timer |
| is_edited/edited_at, is_deleted/deleted_at, is_pinned/pinned_at | | lifecycle |

Soft delete (`is_deleted=True`, content cleared, media files removed) keeps
reply/thread integrity; background purge fully deletes expired disappearing
messages.

### chat_messageattachment / chat_messagereaction / chat_messagereceipt
- link `(message, attachment)` UNIQUE — attachments are uploaded first, then
  bound exactly once.
- reaction `(message, user)` UNIQUE with `emoji` — one reaction per user,
  updated in place.
- receipt `(message, user)` UNIQUE with `status sent|delivered|seen` +
  indexed (message, status). Sender's row starts `seen`; others start `sent`.

### attachments_attachment
`(file FileField uploads/%Y/%m/, uploader FK CASCADE, name, mime, size,
kind image|video|voice|file|story, duration float NULL, created_at)`.
Validated in `common.utils.validate_upload` (size + MIME whitelist + Pillow
verification for images) before the row exists.

### stories_story
`(id UUID PK, user FK CASCADE, type image|video|text, media FK Attachment
SET_NULL, text, caption, background, visibility contacts|public|selected,
allowed_users M2M, created_at indexed, expires_at indexed)`.
Expired stories are excluded by every query (`expires_at > now`) and
hard-deleted by `expire_stories`.

### stories_storyview / stories_storyreaction
`(story, viewer/user)` UNIQUE pairs + timestamps.

### notifications_notification
`(recipient FK CASCADE indexed, actor FK SET_NULL, type group_invite|
contact_request|story_reaction|story_reply|mention,
title char140, body char280, data JSONField, is_read indexed, read_at,
created_at indexed)` — composite index (recipient, is_read).
Delivery: row insert + push over `ws/user/` for online users; offline users
fetch the list on next load. Per-type preferences gate both.

### notifications_usernotificationsettings
One boolean per notification family + `allows(type)` helper.

---

## 3. Indexes & constraints summary

| Purpose | Where |
| --- | --- |
| Login lookups | `accounts_user.email`, `.username` (UNIQUE = index) |
| 1:1 conversation reuse | `conversations_conversation.direct_key` UNIQUE |
| Membership checks | `(conversation, user)` UNIQUE; `(user, is_active)` index |
| Message pagination | `(conversation, created_at)` index |
| Unread queries | `(conversation, is_deleted)` index + `last_read_at` pointer |
| Dedupe/idempotency | `(conversation, sender, client_id)` UNIQUE |
| Receipt aggregation | `(message, status)` index |
| Story expiry sweeps | `(user, expires_at)` + `expires_at` indexes |
| Feed privacy | story `visibility` + `allowed_users` M2M |

All cross-user tables use `ON DELETE CASCADE` from the user side except where
SET_NULL preserves thread history (`Message.reply_to`, `Message.story`,
`Group.avatar`, `Notification.actor`, `Conversation.created_by`).

---

## 4. Migration layout

One initial migration per app (generated with `makemigrations`), plus
`stories.0002_alter_story_id` (integer → UUID pk). To recreate:

```bash
python manage.py migrate            # apply
python manage.py showmigrations     # verify
```

Schema changes must always go through migrations — no manual SQL.
