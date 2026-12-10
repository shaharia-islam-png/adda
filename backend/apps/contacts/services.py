"""Contact/block enforcement shared by REST views, consumers, and services."""
from __future__ import annotations

from apps.accounts.models import User
from apps.contacts.models import BlockedUser, Contact, ContactRequest


def is_blocked_between(a: User, b: User) -> bool:
    """True when either user has blocked the other."""
    if a.pk == b.pk:
        return False
    return BlockedUser.objects.filter(
        models_q_or(a, b)
    ).exists()


def models_q_or(a, b):
    from django.db.models import Q

    return Q(blocker=a, blocked=b) | Q(blocker=b, blocked=a)


def are_contacts(a: User, b: User) -> bool:
    return Contact.objects.filter(user=a, contact=b).exists()


def block_user(blocker: User, target: User) -> BlockedUser:
    blocked_obj, _ = BlockedUser.objects.get_or_create(blocker=blocker, blocked=target)
    # Blocking severs the contact relationship and any pending requests.
    Contact.objects.filter(user=blocker, contact=target).delete()
    Contact.objects.filter(user=target, contact=blocker).delete()
    ContactRequest.objects.filter(
        from_user__in=[blocker, target], to_user__in=[blocker, target], status=ContactRequest.STATUS_PENDING
    ).update(status=ContactRequest.STATUS_REJECTED)
    return blocked_obj


def unblock_user(blocker: User, target: User) -> None:
    BlockedUser.objects.filter(blocker=blocker, blocked=target).delete()


def contact_user_ids(user: User) -> list[int]:
    return list(Contact.objects.filter(user=user).values_list("contact_id", flat=True))
