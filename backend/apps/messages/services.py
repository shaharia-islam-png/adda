"""Message business logic shared by REST endpoints and WebSocket consumers."""
from __future__ import annotations

import re

from django.db import transaction
from django.utils import timezone

from apps.accounts.models import User
from apps.attachments.models import Attachment
from apps.contacts.services import is_blocked_between
from apps.conversations.models import Conversation, ConversationMember
from apps.messages.models import (
    Message,
    MessageAttachment,
    MessageReaction,
    MessageReceipt,
)
from apps.notifications.services import notify
from apps.privacy.services import read_receipts_enabled

MENTION_RE = re.compile(r"@([a-zA-Z0-9_.]{3,32})")


class MessageError(Exception):
    """User-facing message failure."""


# ---------------------------------------------------------------------------
# Creation
# ---------------------------------------------------------------------------
def _validate_payload(type: str, content: str, attachments) -> tuple[str, str]:
    content = (content or "").strip()
    if type == Message.TYPE_TEXT:
        if not content:
            raise MessageError("Message text cannot be empty.")
        if len(content) > 8000:
            raise MessageError("Message is too long (max 8000 characters).")
        return Message.TYPE_TEXT, content
    if type == Message.TYPE_STICKER:
        if not content:
            raise MessageError("Sticker payload missing.")
        return Message.TYPE_STICKER, content[:16]
    if type == Message.TYPE_GIF:
        if not content or not content.startswith(("http://", "https://")):
            raise MessageError("Invalid GIF url.")
        return Message.TYPE_GIF, content[:1000]
    if type == Message.TYPE_STORY_REPLY:
        if not content:
            raise MessageError("Story replies require text.")
        return Message.TYPE_STORY_REPLY, content[:2000]
    if type in (Message.TYPE_SYSTEM,):
        raise MessageError("System messages cannot be created directly.")
    # Media types require at least one attachment
    if not attachments:
        raise MessageError("This message type requires an attachment.")
    return type, content[:2800] if content else ""


@transaction.atomic
def create_message(
    sender: User,
    conversation: Conversation,
    *,
    type: str = Message.TYPE_TEXT,
    content: str = "",
    attachment_ids=None,
    reply_to_id=None,
    story=None,
    forwarded_from_name: str = "",
    client_id=None,
) -> Message:
    from apps.conversations.services import get_member_conversation

    # 1. membership check (fresh, not cached)
    membership = ConversationMember.objects.filter(
        conversation=conversation, user=sender, is_active=True
    ).first()
    if membership is None:
        raise MessageError("You are not a member of this conversation.")

    # 2. duplicate prevention via client_id (only valid UUIDs participate)
    parsed_client_id = None
    if client_id:
        try:
            import uuid as _uuid

            parsed_client_id = _uuid.UUID(str(client_id))
        except (ValueError, AttributeError, TypeError):
            parsed_client_id = None
    if parsed_client_id:
        existing = Message.objects.filter(conversation=conversation, sender=sender, client_id=parsed_client_id).first()
        if existing:
            return existing

    # 3. blocking rules (direct conversations)
    if conversation.conversation_type == Conversation.TYPE_DIRECT:
        others = conversation.members.filter(is_active=True).exclude(user=sender)
        for other_member in others:
            if is_blocked_between(sender, other_member.user):
                raise MessageError("You cannot message this user.")

    attachment_ids = attachment_ids or []
    if not isinstance(attachment_ids, (list, tuple)):
        raise MessageError("`attachment_ids` must be a list.")

    validated_type, validated_content = _validate_payload(type, content, attachment_ids)

    # 4. reply target must belong to the same conversation
    reply_to = None
    if reply_to_id:
        reply_to = Message.objects.filter(pk=reply_to_id, conversation=conversation).first()
        if reply_to is None:
            raise MessageError("The message you are replying to no longer exists.")

    # 5. disappearing messages (re-read from DB to avoid stale in-memory state)
    expires_at = None
    current_duration = (
        Conversation.objects.filter(pk=conversation.pk)
        .values_list("disappearing_duration", flat=True)
        .first()
    )
    if current_duration:
        from datetime import timedelta

        expires_at = timezone.now() + timedelta(seconds=current_duration)

    message = Message.objects.create(
        conversation=conversation,
        sender=sender,
        type=validated_type,
        content=validated_content,
        reply_to=reply_to,
        story=story,
        forwarded_from_name=(forwarded_from_name or "")[:80],
        client_id=parsed_client_id,
        expires_at=expires_at,
    )

    # 6. attachments must exist, belong to the sender and be unused
    attachments = list(Attachment.objects.filter(pk__in=attachment_ids, uploader=sender))
    if len(attachments) != len(set(attachment_ids)):
        raise MessageError("One or more attachments could not be found.")
    used = MessageAttachment.objects.filter(attachment__in=attachments).values_list("attachment_id", flat=True)
    for attachment in attachments:
        if attachment.pk in set(used):
            raise MessageError("One of the attachments is already used by another message.")
    MessageAttachment.objects.bulk_create([MessageAttachment(message=message, attachment=a) for a in attachments])

    # 7. receipts: sender has implicitly "seen" own message; others start at "sent"
    member_ids = list(conversation.members.filter(is_active=True).values_list("user_id", flat=True))
    MessageReceipt.objects.bulk_create(
        [
            MessageReceipt(message=message, user_id=uid, status=MessageReceipt.STATUS_SEEN if uid == sender.pk else MessageReceipt.STATUS_SENT)
            for uid in member_ids
        ]
    )

    # 8. conversation activity bump
    Conversation.objects.filter(pk=conversation.pk).update(updated_at=timezone.now())

    # 9. mention notifications
    if validated_type == Message.TYPE_TEXT:
        _notify_mentions(message)

    return message


def create_system_message(conversation: Conversation, text: str) -> Message | None:
    """System events (member added, settings changed...). No notifications."""
    sender = conversation.created_by or conversation.members.first().user
    message = Message.objects.create(
        conversation=conversation,
        sender=sender,
        type=Message.TYPE_SYSTEM,
        content=text[:500],
    )
    MessageReceipt.objects.bulk_create(
        [
            MessageReceipt(message=message, user_id=uid, status=MessageReceipt.STATUS_SEEN)
            for uid in conversation.members.filter(is_active=True).values_list("user_id", flat=True)
        ]
    )
    Conversation.objects.filter(pk=conversation.pk).update(updated_at=timezone.now())
    return message


def _notify_mentions(message: Message):
    usernames = set(MENTION_RE.findall(message.content or ""))
    if not usernames:
        return
    mentioned = message.conversation.members.filter(
        is_active=True, user__username__in={u.lower() for u in usernames}
    ).exclude(user=message.sender)
    for member in mentioned:
        notify(
            recipient=member.user,
            actor=message.sender,
            type="mention",
            title=f"{message.sender.display_name} mentioned you",
            body=message.preview_text(),
            data={"conversation_id": str(message.conversation_id), "message_id": str(message.pk)},
        )


# Receipts
# ---------------------------------------------------------------------------
@transaction.atomic
def mark_delivered(user: User, message_ids) -> int:
    messages = Message.objects.filter(pk__in=message_ids, is_deleted=False).exclude(sender=user)
    updated = 0
    for message in messages:
        receipt, created = MessageReceipt.objects.get_or_create(
            message=message, user=user, defaults={"status": MessageReceipt.STATUS_DELIVERED}
        )
        if not created and receipt.status == MessageReceipt.STATUS_SENT:
            receipt.status = MessageReceipt.STATUS_DELIVERED
            receipt.save(update_fields=["status", "updated_at"])
            updated += 1
    return updated


@transaction.atomic
def mark_conversation_seen(user: User, conversation: Conversation) -> int:
    if not read_receipts_enabled(user):
        return 0
    receipts = MessageReceipt.objects.filter(
        message__conversation=conversation, user=user
    ).exclude(status=MessageReceipt.STATUS_SEEN)
    count = 0
    for receipt in receipts.select_related("message"):
        receipt.status = MessageReceipt.STATUS_SEEN
        receipt.save(update_fields=["status", "updated_at"])
        count += 1
    return count


# ---------------------------------------------------------------------------
# Reactions / edit / delete / pin
# ---------------------------------------------------------------------------
@transaction.atomic
def add_reaction(user: User, message: Message, emoji: str) -> MessageReaction:
    reaction, _ = MessageReaction.objects.update_or_create(
        message=message, user=user, defaults={"emoji": emoji[:16]}
    )
    return reaction


@transaction.atomic
def remove_reaction(user: User, message: Message) -> None:
    MessageReaction.objects.filter(message=message, user=user).delete()


@transaction.atomic
def edit_message(user: User, message: Message, content: str) -> Message:
    if message.sender_id != user.pk:
        raise MessageError("You can only edit your own messages.")
    if message.type not in (Message.TYPE_TEXT, Message.TYPE_STORY_REPLY):
        raise MessageError("Only text messages can be edited.")
    content = (content or "").strip()
    if not content:
        raise MessageError("Message text cannot be empty.")
    if len(content) > 8000:
        raise MessageError("Message is too long (max 8000 characters).")
    message.content = content
    message.is_edited = True
    message.edited_at = timezone.now()
    message.save(update_fields=["content", "is_edited", "edited_at"])
    return message


@transaction.atomic
def delete_message(user: User, message: Message) -> None:
    membership = ConversationMember.objects.filter(
        conversation=message.conversation, user=user, is_active=True
    ).first()
    is_group_admin = (
        message.conversation.conversation_type == Conversation.TYPE_GROUP
        and membership is not None
        and membership.is_admin_or_owner()
    )
    if message.sender_id != user.pk and not is_group_admin:
        raise MessageError("You can only delete your own messages (or group admins can delete any).")
    message.soft_delete()


def can_pin(user: User, message: Message) -> bool:
    membership = ConversationMember.objects.filter(
        conversation=message.conversation, user=user, is_active=True
    ).first()
    if membership is None:
        return False
    if message.conversation.conversation_type == Conversation.TYPE_GROUP:
        return membership.is_admin_or_owner() or message.sender_id == user.pk
    return True


@transaction.atomic
def set_pinned(user: User, message: Message, pinned: bool) -> None:
    if not can_pin(user, message):
        raise MessageError("You do not have permission to pin messages here.")
    message.is_pinned = pinned
    message.pinned_at = timezone.now() if pinned else None
    message.save(update_fields=["is_pinned", "pinned_at"])


@transaction.atomic
def forward_message(user: User, message: Message, conversation_ids) -> list[str]:
    """Returns the ids of conversations the message was forwarded to."""
    forwarded = []
    for conversation_id in conversation_ids:
        membership = ConversationMember.objects.filter(
            conversation_id=conversation_id, user=user, is_active=True
        ).first()
        if membership is None:
            continue
        target = membership.conversation
        attachments = [link.attachment for link in message.attachment_links.all()]
        new_message = create_message(
            user,
            target,
            type=message.type,
            content=message.content if not message.is_deleted else "",
            attachment_ids=[a.pk for a in attachments],
            forwarded_from_name=message.sender.display_name if not message.sender_id == user.pk else "",
        )
        forwarded.append(str(target.pk))
    return forwarded
