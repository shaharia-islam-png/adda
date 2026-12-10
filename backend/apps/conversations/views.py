"""Conversation REST endpoints (list/detail/read-state/settings)."""
from __future__ import annotations

from django.contrib.auth import get_user_model
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.conversations.models import Conversation, ConversationMember
from apps.conversations.permissions import get_membership
from apps.conversations.serializers import (
    ConversationMemberSerializer,
    ConversationSerializer,
)
from apps.conversations.services import (
    ConversationError,
    annotate_conversations,
    get_or_create_direct_conversation,
)

User = get_user_model()


class ConversationListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        membership_ids = ConversationMember.objects.filter(
            user=request.user, is_active=True
        ).values_list("conversation_id", flat=True)
        conversations = list(
            Conversation.objects.filter(pk__in=membership_ids).select_related("group__avatar")
        )
        annotate_conversations(conversations, request.user)
        conversations.sort(
            key=lambda c: c._last_message.created_at if c._last_message else c.created_at,
            reverse=True,
        )
        serializer = ConversationSerializer(conversations, many=True, context={"request": request})
        return Response({"results": serializer.data})


class DirectConversationCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        username = (request.data.get("username") or "").strip().lower()
        if not username:
            return Response({"detail": "`username` is required."}, status=400)
        target = User.objects.filter(username__iexact=username, is_active=True).first()
        if target is None:
            return Response({"detail": "User not found."}, status=404)
        try:
            conversation = get_or_create_direct_conversation(request.user, target)
        except ConversationError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_403_FORBIDDEN)
        annotate_conversations([conversation], request.user)
        serializer = ConversationSerializer(conversation, context={"request": request})
        return Response(serializer.data, status=201)


class ConversationDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, conversation_id):
        membership = get_membership(request.user, conversation_id)
        if membership is None:
            return Response({"detail": "You are not a member of this conversation."}, status=403)
        conversation = get_object_or_404(Conversation.objects.select_related("group__avatar"), pk=conversation_id)
        annotate_conversations([conversation], request.user)
        return Response(ConversationSerializer(conversation, context={"request": request}).data)

    def patch(self, request, conversation_id):
        membership = get_membership(request.user, conversation_id)
        if membership is None:
            return Response({"detail": "You are not a member of this conversation."}, status=403)
        conversation = membership.conversation

        if "muted" in request.data:
            membership.is_muted = bool(request.data["muted"])
            membership.save(update_fields=["is_muted"])
        if "disappearing_duration" in request.data:
            value = request.data["disappearing_duration"]
            if value in (None, "", 0):
                conversation.disappearing_duration = None
            else:
                try:
                    value = int(value)
                except (TypeError, ValueError):
                    return Response({"detail": "Invalid disappearing duration."}, status=400)
                max_seconds = 7 * 24 * 3600
                if value < 0 or value > max_seconds:
                    return Response({"detail": "Duration must be between 1 second and 7 days."}, status=400)
                conversation.disappearing_duration = value
            conversation.save(update_fields=["disappearing_duration"])
            from apps.messages.services import create_system_message

            if conversation.disappearing_duration:
                hours = conversation.disappearing_duration / 3600
                label = (
                    f"{hours:g} hours"
                    if conversation.disappearing_duration >= 3600
                    else f"{conversation.disappearing_duration} seconds"
                )
                create_system_message(
                    conversation, f"{request.user.display_name} set disappearing messages to {label}."
                )
            else:
                create_system_message(
                    conversation, f"{request.user.display_name} turned off disappearing messages."
                )
        annotate_conversations([conversation], request.user)
        return Response(ConversationSerializer(conversation, context={"request": request}).data)


class ConversationMembersView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, conversation_id):
        if get_membership(request.user, conversation_id) is None:
            return Response({"detail": "You are not a member of this conversation."}, status=403)
        conversation = get_object_or_404(Conversation, pk=conversation_id)
        members = conversation.members.filter(is_active=True).select_related("user__profile").order_by("joined_at")
        return Response(ConversationMemberSerializer(members, many=True, context={"request": request}).data)


class ConversationReadView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, conversation_id):
        membership = get_membership(request.user, conversation_id)
        if membership is None:
            return Response({"detail": "You are not a member of this conversation."}, status=403)
        membership.mark_read()
        from apps.messages.services import mark_conversation_seen

        marked = mark_conversation_seen(request.user, membership.conversation)
        return Response({"detail": "Conversation marked as read.", "seen_count": marked})


class UnreadTotalView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        from apps.conversations.services import unread_total

        return Response({"unread_total": unread_total(request.user)})