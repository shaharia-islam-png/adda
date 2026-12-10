"""Message REST endpoints (list/search + fallback actions for WS events)."""
from __future__ import annotations

from django.contrib.auth import get_user_model
from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.generics import ListAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.accounts.serializers import UserMiniSerializer
from apps.conversations.models import Conversation, ConversationMember
from apps.conversations.permissions import get_membership
from apps.messages.models import Message
from apps.messages.serializers import MessageSerializer
from apps.messages.services import (
    MessageError,
    add_reaction,
    delete_message,
    edit_message,
    forward_message,
    remove_reaction,
    set_pinned,
)

User = get_user_model()


class ConversationMessageCreateView(APIView):
    """
    REST fallback for sending a message (used when a WebSocket is unavailable,
    and by future native clients). Mirrors the WS `message:send` contract.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request, conversation_id):
        from apps.conversations.models import Conversation
        from apps.messages.services import create_message

        conversation = get_object_or_404(Conversation, pk=conversation_id)
        payload = request.data
        try:
            message = create_message(
                request.user,
                conversation,
                type=payload.get("type", "text"),
                content=payload.get("content", ""),
                attachment_ids=payload.get("attachment_ids") or [],
                reply_to_id=payload.get("reply_to_id"),
                forwarded_from_name=payload.get("forwarded_from_name", ""),
                client_id=payload.get("client_id"),
            )
        except MessageError as exc:
            return Response({"detail": str(exc)}, status=400)
        return Response(MessageSerializer(message, context={"request": request}).data, status=201)


class ConversationMessageListView(ListAPIView):
    """
    Paginated message history for one conversation.

    Query params:
      before=<iso datetime>  older-than page (scroll up)
      since=<iso datetime>   reconnect catch-up
    """
    serializer_class = MessageSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        conversation_id = self.kwargs["conversation_id"]
        if get_membership(self.request.user, conversation_id) is None:
            from rest_framework.exceptions import PermissionDenied

            raise PermissionDenied("You are not a member of this conversation.")
        queryset = (
            Message.objects.filter(conversation_id=conversation_id)
            .select_related("sender__profile", "reply_to", "reply_to__sender", "story", "conversation")
            .prefetch_related("attachment_links__attachment", "reactions", "receipts")
        )
        before = self.request.query_params.get("before")
        since = self.request.query_params.get("since")
        try:
            from django.utils.dateparse import parse_datetime

            if before:
                parsed = parse_datetime(before)
                if parsed:
                    queryset = queryset.filter(created_at__lt=parsed)
            if since:
                parsed = parse_datetime(since)
                if parsed:
                    queryset = queryset.filter(created_at__gt=parsed)
        except (ValueError, TypeError):
            pass
        return queryset.order_by("-created_at")


class GlobalMessageSearchView(APIView):
    """Search your messages by text (optionally scoped to one conversation)."""
    permission_classes = [IsAuthenticated]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "search"

    def get(self, request):
        query = (request.query_params.get("q") or "").strip()
        conversation_id = request.query_params.get("conversation")
        if len(query) < 2:
            return Response({"results": []})

        conversation_filter = Q()
        if conversation_id:
            if get_membership(request.user, conversation_id) is None:
                return Response({"detail": "You are not a member of this conversation."}, status=403)
            conversation_filter = Q(conversation_id=conversation_id)
        else:
            my_conversations = ConversationMember.objects.filter(
                user=request.user, is_active=True
            ).values_list("conversation_id", flat=True)
            conversation_filter = Q(conversation_id__in=list(my_conversations))

        matches = (
            Message.objects.filter(conversation_filter, is_deleted=False, content__icontains=query)
            .exclude(type__in=[Message.TYPE_STICKER, Message.TYPE_GIF])
            .select_related("sender__profile", "conversation")
            .order_by("-created_at")[:50]
        )
        return Response(
            {
                "results": [
                    {
                        "id": str(m.pk),
                        "conversation_id": str(m.conversation_id),
                        "conversation_title": (
                            m.conversation.group.name
                            if m.conversation.conversation_type == Conversation.TYPE_GROUP and hasattr(m.conversation, "group")
                            else m.sender.display_name if m.sender_id == request.user.pk else None
                        ),
                        "sender": UserMiniSerializer(m.sender, context={"request": request}).data,
                        "type": m.type,
                        "snippet": m.preview_text(),
                        "created_at": m.created_at,
                    }
                    for m in matches
                ]
            }
        )


def _get_message_for_user(request, message_id) -> Message:
    message = get_object_or_404(
        Message.objects.select_related("conversation", "sender"), pk=message_id
    )
    if get_membership(request.user, message.conversation_id) is None:
        from rest_framework.exceptions import PermissionDenied

        raise PermissionDenied("You are not a member of this conversation.")
    return message


class MessageReactView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, message_id):
        message = _get_message_for_user(request, message_id)
        emoji = (request.data.get("emoji") or "").strip()
        if not emoji or len(emoji) > 16:
            return Response({"detail": "A reaction emoji is required."}, status=400)
        reaction = add_reaction(request.user, message, emoji)
        return Response({"detail": "Reaction added.", "emoji": reaction.emoji}, status=201)

    def delete(self, request, message_id):
        message = _get_message_for_user(request, message_id)
        remove_reaction(request.user, message)
        return Response({"detail": "Reaction removed."})


class MessageEditView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request, message_id):
        message = _get_message_for_user(request, message_id)
        try:
            edit_message(request.user, message, request.data.get("content"))
        except MessageError as exc:
            return Response({"detail": str(exc)}, status=400)
        return Response(MessageSerializer(message, context={"request": request}).data)


class MessageDeleteView(APIView):
    permission_classes = [IsAuthenticated]

    def delete(self, request, message_id):
        message = _get_message_for_user(request, message_id)
        try:
            delete_message(request.user, message)
        except MessageError as exc:
            return Response({"detail": str(exc)}, status=400)
        return Response({"detail": "Message deleted."})


class MessagePinView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, message_id):
        message = _get_message_for_user(request, message_id)
        try:
            set_pinned(request.user, message, True)
        except MessageError as exc:
            return Response({"detail": str(exc)}, status=403)
        return Response({"detail": "Message pinned."})

    def delete(self, request, message_id):
        message = _get_message_for_user(request, message_id)
        try:
            set_pinned(request.user, message, False)
        except MessageError as exc:
            return Response({"detail": str(exc)}, status=403)
        return Response({"detail": "Message unpinned."})


class ForwardMessageView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        message_id = request.data.get("message_id")
        conversation_ids = request.data.get("conversation_ids") or []
        if not message_id or not isinstance(conversation_ids, list) or not conversation_ids:
            return Response({"detail": "`message_id` and `conversation_ids` are required."}, status=400)
        message = get_object_or_404(Message, pk=message_id)
        try:
            forwarded = forward_message(request.user, message, conversation_ids)
        except MessageError as exc:
            return Response({"detail": str(exc)}, status=400)
        return Response({"detail": f"Forwarded to {len(forwarded)} conversation(s).", "conversation_ids": forwarded})
