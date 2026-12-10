"""Conversation services: creation, annotation for list responses, group membership."""
from __future__ import annotations

from django.db import transaction
from django.db.models import Max
from django.utils import timezone

from apps.accounts.models import User
from apps.contacts.services import is_blocked_between
from apps.conversations.models import Conversation, ConversationMember


class ConversationError(Exception):
    """User-facing conversation failure (blocked, invalid member, etc.)."""


def annotate_conversations(conversations, viewer):
    """Attach _unread_count / _last_message / _my_membership for the serializer."""
    from collections import defaultdict

    from apps.messages.models import Message

    ids = [c.pk for c in conversations]
    members = {
        m.conversation_id: m
        for m in ConversationMember.objects.filter(conversation_id__in=ids, user=viewer)
    }

    # Unread = messages from others newer than the member's last_read_at.
    per_conv: dict = defaultdict(list)
    message_rows = (
        Message.objects.filter(conversation_id__in=ids, is_deleted=False)
        .exclude(sender=viewer)
        .values("conversation_id", "created_at")
    )
    for row in message_rows:
        per_conv[row["conversation_id"]].append(row["created_at"])

    unread_map = {}
    for conversation_id, member in members.items():
        cutoff = member.last_read_at
        rows = per_conv.get(conversation_id, [])
        unread_map[conversation_id] = len(rows) if cutoff is None else sum(1 for ts in rows if ts > cutoff)

    last_message_ids = {
        row["conversation_id"]: row["last_id"]
        for row in Message.objects.filter(conversation_id__in=ids)
        .values("conversation_id")
        .annotate(last_id=Max("pk"))
    }
    last_messages = (
        Message.objects.filter(pk__in=last_message_ids.values()).select_related("sender")
        if last_message_ids
        else Message.objects.none()
    )
    last_by_conversation = {m.conversation_id: m for m in last_messages}

    for conversation in conversations:
        member = members.get(conversation.pk)
        conversation._my_membership = member
        conversation._unread_count = unread_map.get(conversation.pk, 0)
        conversation._last_message = last_by_conversation.get(conversation.pk)
    return conversations


def get_member_conversation(user, conversation_id) -> Conversation:
    membership = ConversationMember.objects.filter(
        conversation_id=conversation_id, user=user, is_active=True
    ).select_related("conversation").first()
    if membership is None:
        raise PermissionError("You are not a member of this conversation.")
    return membership.conversation


@transaction.atomic
def get_or_create_direct_conversation(user_a: User, user_b: User) -> Conversation:
    from common.utils import direct_pair_key

    if user_a.pk == user_b.pk:
        raise ConversationError("You cannot start a conversation with yourself.")
    if is_blocked_between(user_a, user_b):
        raise ConversationError("You cannot message this user.")

    key = direct_pair_key(user_a.pk, user_b.pk)
    existing = Conversation.objects.filter(direct_key=key).first()
    if existing:
        ConversationMember.objects.filter(conversation=existing, user=user_a).update(is_active=True)
        ConversationMember.objects.filter(conversation=existing, user=user_b).update(is_active=True)
        return existing

    conversation = Conversation.objects.create(conversation_type=Conversation.TYPE_DIRECT, created_by=user_a, direct_key=key)
    ConversationMember.objects.create(conversation=conversation, user=user_a, role=ConversationMember.ROLE_MEMBER)
    ConversationMember.objects.create(conversation=conversation, user=user_b, role=ConversationMember.ROLE_MEMBER)
    return conversation


@transaction.atomic
def create_group_conversation(creator: User, name: str, member_users: list[User], avatar=None) -> Conversation:
    from apps.groups.models import Group

    conversation = Conversation.objects.create(conversation_type=Conversation.TYPE_GROUP, created_by=creator)
    ConversationMember.objects.create(conversation=conversation, user=creator, role=ConversationMember.ROLE_OWNER)
    Group.objects.create(conversation=conversation, name=name[:80] or "New group", avatar=avatar)
    for member_user in member_users:
        if member_user.pk != creator.pk:
            ConversationMember.objects.create(
                conversation=conversation, user=member_user, role=ConversationMember.ROLE_MEMBER
            )
    return conversation


@transaction.atomic
def add_group_members(conversation: Conversation, actor_membership: ConversationMember, users: list[User]):
    from apps.messages.services import create_system_message

    existing_ids = set(conversation.members.values_list("user_id", flat=True))
    added = []
    for user in users:
        if user.pk in existing_ids:
            member = conversation.members.filter(user=user).first()
            if member and not member.is_active:
                member.is_active = True
                member.left_at = None
                member.save(update_fields=["is_active", "left_at"])
                added.append(user)
            continue
        ConversationMember.objects.create(
            conversation=conversation, user=user, role=ConversationMember.ROLE_MEMBER
        )
        added.append(user)
    for user in added:
        create_system_message(conversation, f"{user.display_name} was added to the group.")
        from apps.notifications.services import notify

        notify(
            recipient=user,
            actor=actor_membership.user,
            type="group_invite",
            title="You were added to a group",
            body=f"{actor_membership.user.display_name} added you to {conversation.group.name}.",
            data={"conversation_id": str(conversation.pk)},
        )
    return added


@transaction.atomic
def remove_group_member(conversation: Conversation, actor_membership: ConversationMember, target_membership: ConversationMember):
    from apps.messages.services import create_system_message

    target_membership.is_active = False
    target_membership.left_at = timezone.now()
    target_membership.save(update_fields=["is_active", "left_at"])
    create_system_message(
        conversation,
        f"{target_membership.user.display_name} was removed by {actor_membership.user.display_name}.",
    )


@transaction.atomic
def leave_group(conversation: Conversation, membership: ConversationMember):
    from apps.messages.services import create_system_message

    membership.is_active = False
    membership.left_at = timezone.now()
    membership.save(update_fields=["is_active", "left_at"])
    create_system_message(conversation, f"{membership.user.display_name} left the group.")
    if membership.role == ConversationMember.ROLE_OWNER:
        # Transfer ownership to the earliest remaining active admin/member.
        successor = (
            conversation.members.filter(is_active=True)
            .exclude(user=membership.user)
            .order_by("joined_at")
            .first()
        )
        if successor:
            successor.role = ConversationMember.ROLE_OWNER
            successor.save(update_fields=["role"])
            return successor
        conversation.delete()
        return None
    return None


def unread_total(user) -> int:
    """Total unread messages across all active conversations (for app badge)."""
    from apps.messages.models import Message

    members = ConversationMember.objects.filter(user=user, is_active=True).only("conversation", "last_read_at")
    total = 0
    conversation_ids = [m.conversation_id for m in members]
    last_read = {m.conversation_id: m.last_read_at for m in members}
    counts = (
        Message.objects.filter(conversation_id__in=conversation_ids, is_deleted=False)
        .exclude(sender=user)
        .values("conversation_id", "created_at")
    )
    for row in counts:
        cutoff = last_read.get(row["conversation_id"])
        if cutoff is None or row["created_at"] > cutoff:
            total += 1
    return total
