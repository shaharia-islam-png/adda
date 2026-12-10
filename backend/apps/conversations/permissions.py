"""Object-level permissions for conversation access."""
from __future__ import annotations

from rest_framework.permissions import BasePermission


def get_membership(user, conversation_id):
    from apps.conversations.models import ConversationMember

    if user is None or not user.is_authenticated:
        return None
    return ConversationMember.objects.filter(
        conversation_id=conversation_id, user=user, is_active=True
    ).first()


class IsConversationMember(BasePermission):
    message = "You are not a member of this conversation."

    def has_permission(self, request, view):
        conversation_id = view.kwargs.get("conversation_id") or view.kwargs.get("pk")
        if conversation_id is None:
            return False
        return get_membership(request.user, conversation_id) is not None


class IsGroupAdmin(BasePermission):
    message = "Only group admins can perform this action."

    def has_permission(self, request, view):
        conversation_id = view.kwargs.get("conversation_id") or view.kwargs.get("pk")
        membership = get_membership(request.user, conversation_id)
        return membership is not None and membership.is_admin_or_owner()


class IsGroupOwner(BasePermission):
    message = "Only the group owner can perform this action."

    def has_permission(self, request, view):
        conversation_id = view.kwargs.get("conversation_id") or view.kwargs.get("pk")
        membership = get_membership(request.user, conversation_id)
        return membership is not None and membership.role == "owner"
