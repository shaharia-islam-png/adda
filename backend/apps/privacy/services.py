"""Visibility enforcement helpers. Single source of truth for privacy checks."""
from __future__ import annotations

from apps.contacts.models import BlockedUser, Contact

RANK = {"everyone": 3, "contacts": 2, "nobody": 1}


def is_contact(viewer, target) -> bool:
    if viewer.pk == target.pk:
        return True
    return Contact.objects.filter(user=target, contact=viewer).exists()


def is_blocked_by(viewer, target) -> bool:
    """True if the target has blocked the viewer."""
    return BlockedUser.objects.filter(blocker=target, blocked=viewer).exists()


def _allowed(setting: str, viewer, target) -> bool:
    if viewer.pk == target.pk:
        return True
    if BlockedUser.objects.filter(blocker=viewer, blocked=target).exists():
        return False
    if is_blocked_by(viewer, target):
        return False
    level = RANK.get(setting, 2)
    if level >= 3:
        return True
    if level == 1:
        return False
    return is_contact(viewer, target)


def can_see_online(viewer, target) -> bool:
    privacy = getattr(target, "privacy_settings", None)
    setting = privacy.online_status_visibility if privacy else "contacts"
    return _allowed(setting, viewer, target)


def can_see_last_seen(viewer, target):
    """Returns the target's last_seen_at when visible, otherwise None."""
    privacy = getattr(target, "privacy_settings", None)
    setting = privacy.last_seen_visibility if privacy else "contacts"
    if not _allowed(setting, viewer, target):
        return None
    return target.last_seen_at


def can_see_profile_picture(viewer, target) -> bool:
    privacy = getattr(target, "privacy_settings", None)
    setting = privacy.profile_picture_visibility if privacy else "everyone"
    return _allowed(setting, viewer, target)



def read_receipts_enabled(user) -> bool:
    privacy = getattr(user, "privacy_settings", None)
    return privacy.read_receipts_enabled if privacy else True
