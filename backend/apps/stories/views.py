"""Story endpoints: feed, create, view/reply/reaction, viewers, delete."""
from __future__ import annotations

from collections import Counter
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.accounts.models import User
from apps.accounts.serializers import UserMiniSerializer
from apps.attachments.models import Attachment
from apps.contacts.models import Contact
from apps.contacts.services import are_contacts, is_blocked_between
from apps.notifications.models import Notification
from apps.notifications.services import notify, push_to_user
from apps.stories.models import Story, StoryReaction, StoryView
from apps.stories.serializers import (
    StoryCreateSerializer,
    StoryReactionSerializer,
    StoryReplySerializer,
    StorySerializer,
    _normalize_songs,
)

User = get_user_model()


def _visible_stories(viewer):
    """Stories the viewer is allowed to see (contacts/public/selected), non-expired."""
    contact_ids = list(are_contacts_qs(viewer))
    base = (
        Story.objects.filter(expires_at__gt=timezone.now())
        .select_related("user__profile", "media")
        .prefetch_related("reactions__user__profile", "views__viewer__profile")
    )
    own = base.filter(user=viewer)
    from_contacts = base.filter(
        user_id__in=contact_ids,
        visibility__in=[Story.VISIBILITY_CONTACTS, Story.VISIBILITY_PUBLIC],
    )
    public = base.filter(visibility=Story.VISIBILITY_PUBLIC).exclude(user=viewer)
    shared = base.filter(visibility=Story.VISIBILITY_SELECTED, allowed_users=viewer)
    return (own | from_contacts | public | shared).distinct()


def are_contacts_qs(viewer):
    return Contact.objects.filter(user=viewer).values_list("contact_id", flat=True)


def build_viewer_rows_with_reactions(story, context):
    """Facebook-style: each viewer row carries all reactions they left on this story."""
    views = list(story.views.select_related("viewer__profile").order_by("-viewed_at")[:200])
    reactions = list(story.reactions.select_related("user__profile").order_by("created_at")[:500])

    reactions_by_user: dict = {}
    for r in reactions:
        reactions_by_user.setdefault(r.user_id, []).append(r.emoji)

    seen_user_ids = set()
    rows = []

    for v in views:
        seen_user_ids.add(v.viewer_id)
        emojis = reactions_by_user.get(v.viewer_id, [])
        counts = Counter(emojis)
        rows.append(
            {
                "user": UserMiniSerializer(v.viewer, context=context).data,
                "viewed_at": v.viewed_at,
                "reactions": emojis,
                "reaction_summary": [{"emoji": e, "count": c} for e, c in counts.items()],
                "reaction_count": len(emojis),
            }
        )

    # Include any user who reacted even if StoryView wasn't recorded yet
    for r in reactions:
        if r.user_id not in seen_user_ids:
            seen_user_ids.add(r.user_id)
            emojis = reactions_by_user.get(r.user_id, [])
            counts = Counter(emojis)
            rows.append(
                {
                    "user": UserMiniSerializer(r.user, context=context).data,
                    "viewed_at": r.created_at,
                    "reactions": emojis,
                    "reaction_summary": [{"emoji": e, "count": c} for e, c in counts.items()],
                    "reaction_count": len(emojis),
                }
            )

    return rows


class StoryFeedView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        stories = list(_visible_stories(request.user).order_by("created_at")[:200])
        grouped: dict = {}
        viewed_ids = set(
            StoryView.objects.filter(viewer=request.user).values_list("story_id", flat=True)
        )
        for story in stories:
            entry = grouped.setdefault(
                story.user_id,
                {"user": story.user, "raw_stories": [], "all_viewed": True},
            )
            entry["raw_stories"].append(story)
            if story.user_id != request.user.pk and story.pk not in viewed_ids:
                entry["all_viewed"] = False
        ordered = sorted(
            grouped.values(),
            key=lambda e: (
                0 if e["user"].pk == request.user.pk else 1,
                -max(s.created_at for s in e["raw_stories"]).timestamp(),
            ),
        )

        return Response(
            {
                "results": [
                    {
                        "user": UserMiniSerializer(e["user"], context={"request": request}).data,
                        "stories": [
                            StorySerializer(s, context={"request": request}).data
                            for s in e["raw_stories"]
                        ],
                        "all_viewed": e["all_viewed"],
                    }
                    for e in ordered
                ]
            }
        )


class StoryCreateView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "uploads"

    def post(self, request):
        serializer = StoryCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        media_attachment = None
        if data.get("media"):
            kind = "image" if data["type"] == "image" else "video"
            media_attachment = Attachment.objects.create(
                file=None,
                uploader=request.user,
                name=(data["media"].name or "story")[:160],
                mime=(data["media"].content_type or "").split(";")[0],
                size=data["media"].size,
                kind=kind,
            )
            media_attachment.file.save((data["media"].name or "story")[:160], data["media"], save=True)

        expiry_hours = data.get("expiry_hours") or _default_hours()
        visibility = data.get("visibility", Story.VISIBILITY_CONTACTS)
        story = Story.objects.create(
            user=request.user,
            type=data["type"],
            media=media_attachment,
            text=(data.get("text") or "").strip(),
            caption=(data.get("caption") or "").strip(),
            songs=_normalize_songs(data.get("songs")),
            background=data.get("background") or "#57560f",
            visibility=visibility,
            expires_at=timezone.now() + timedelta(hours=expiry_hours),
        )

        allowed_recipients = User.objects.none()
        if visibility == Story.VISIBILITY_SELECTED:
            usernames = [u.lower() for u in data.get("allowed_usernames", [])]
            allowed_recipients = (
                User.objects.filter(username__in=usernames, is_active=True)
                .exclude(pk=request.user.pk)
            )
            story.allowed_users.set(allowed_recipients)
        elif visibility in [Story.VISIBILITY_CONTACTS, Story.VISIBILITY_PUBLIC]:
            peer_ids = Contact.objects.filter(contact=request.user).values_list("user_id", flat=True)
            allowed_recipients = (
                User.objects.filter(pk__in=peer_ids, is_active=True)
                .exclude(pk=request.user.pk)
            )

        for recipient in allowed_recipients:
            if not is_blocked_between(request.user, recipient):
                try:
                    notify(
                        recipient=recipient,
                        actor=request.user,
                        type="story",
                        title=f"{request.user.display_name} shared a new story",
                        body=story.caption or story.text or f"Shared a {story.type} story.",
                        data={
                            "story_id": str(story.pk),
                            "username": request.user.username,
                            "target_url": "/app/stories",
                        },
                    )
                except Exception:
                    pass

        return Response(StorySerializer(story, context={"request": request}).data, status=201)


def _default_hours():
    from django.conf import settings

    return getattr(settings, "STORY_DEFAULT_EXPIRY_HOURS", 24)


class StoryDeleteView(APIView):
    permission_classes = [IsAuthenticated]

    def delete(self, request, story_id):
        story = get_object_or_404(Story, pk=story_id, user=request.user)
        story.delete()
        return Response({"detail": "Story deleted."}, status=204)


class StoryViewersView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, story_id):
        story = get_object_or_404(Story, pk=story_id)
        if story.user_id != request.user.pk:
            return Response({"detail": "Only the story owner can see viewers."}, status=403)

        viewer_rows = build_viewer_rows_with_reactions(story, {"request": request})
        reactions = story.reactions.select_related("user__profile").order_by("-created_at")

        return Response(
            {
                "count": len(viewer_rows),
                "reaction_count": reactions.count(),
                "viewers": viewer_rows,
                "reactions": [
                    {
                        "id": r.pk,
                        "emoji": r.emoji,
                        "user": UserMiniSerializer(r.user, context={"request": request}).data,
                        "created_at": r.created_at,
                    }
                    for r in reactions[:300]
                ],
            }
        )


class StoryMarkViewedView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, story_id):
        story = get_object_or_404(Story.objects.select_related("user"), pk=story_id)
        if not _can_view(request.user, story):
            return Response({"detail": "You cannot view this story."}, status=403)
        StoryView.objects.get_or_create(story=story, viewer=request.user)
        return Response({"detail": "Viewed."})


class StoryReactView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, story_id):
        story = get_object_or_404(Story, pk=story_id)
        if not _can_view(request.user, story):
            return Response({"detail": "You cannot react to this story."}, status=403)
        serializer = StoryReactionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        emoji = serializer.validated_data["emoji"]

        with transaction.atomic():
            reaction = StoryReaction.objects.create(
                story=story,
                user=request.user,
                emoji=emoji,
            )

        # Facebook-style single grouped notification per actor on this story
        if story.user_id != request.user.pk:
            try:
                user_emojis = list(
                    StoryReaction.objects.filter(story=story, user=request.user)
                    .order_by("created_at")
                    .values_list("emoji", flat=True)
                )
                total_by_user = len(user_emojis)
                emoji_trail = "".join(user_emojis[-6:])
                actor_name = getattr(request.user, "display_name", None) or request.user.username

                if total_by_user == 1:
                    title = f"{actor_name} reacted {emoji_trail} to your story"
                    body = f"Reacted with {emoji_trail}"
                else:
                    title = f"{actor_name} reacted {emoji_trail} ({total_by_user} times) to your story"
                    body = f"Sent {total_by_user} reactions: {emoji_trail}"

                existing_notif = (
                    Notification.objects.filter(
                        recipient=story.user,
                        actor=request.user,
                        type="story_reaction",
                        data__story_id=str(story.pk),
                    )
                    .order_by("-created_at")
                    .first()
                )

                if existing_notif is not None:
                    existing_notif.title = title[:140]
                    existing_notif.body = body[:280]
                    existing_notif.is_read = False
                    existing_notif.created_at = timezone.now()
                    existing_notif.data = {
                        **(existing_notif.data or {}),
                        "story_id": str(story.pk),
                        "reactions": user_emojis,
                        "count": total_by_user,
                        "target_url": "/app/stories",
                    }
                    existing_notif.save(update_fields=["title", "body", "is_read", "created_at", "data"])
                    push_to_user(
                        story.user.pk,
                        {
                            "type": "notification.new",
                            "notification": {
                                "id": existing_notif.pk,
                                "type": existing_notif.type,
                                "title": existing_notif.title,
                                "body": existing_notif.body,
                                "data": existing_notif.data,
                                "created_at": existing_notif.created_at.isoformat(),
                            },
                        },
                    )
                else:
                    notify(
                        recipient=story.user,
                        actor=request.user,
                        type="story_reaction",
                        title=title,
                        body=body,
                        data={
                            "story_id": str(story.pk),
                            "reactions": user_emojis,
                            "count": total_by_user,
                            "target_url": "/app/stories",
                        },
                    )
            except Exception:
                pass

        total_reactions = story.reactions.count()
        my_reactions = list(
            story.reactions.filter(user=request.user).order_by("created_at").values_list("emoji", flat=True)
        )
        return Response(
            {
                "detail": "Reaction saved.",
                "id": reaction.pk,
                "emoji": emoji,
                "my_reaction": emoji,
                "my_reactions": my_reactions,
                "reaction_count": total_reactions,
            },
            status=200,
        )


class StoryReplyView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, story_id):
        story = get_object_or_404(Story.objects.select_related("user"), pk=story_id)
        if not _can_view(request.user, story):
            return Response({"detail": "You cannot reply to this story."}, status=403)
        if story.user_id == request.user.pk:
            return Response({"detail": "You cannot reply to your own story."}, status=400)
        serializer = StoryReplySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        content = serializer.validated_data["content"]

        from apps.conversations.services import ConversationError, get_or_create_direct_conversation
        from apps.messages.services import create_message

        try:
            conversation = get_or_create_direct_conversation(request.user, story.user)
            message = create_message(
                request.user,
                conversation,
                type="story_reply",
                content=content,
                story=story,
            )
        except ConversationError as exc:
            return Response({"detail": str(exc)}, status=403)
        from apps.messages.serializers import MessageSerializer

        return Response(MessageSerializer(message, context={"request": request}).data, status=201)


def _can_view(viewer, story) -> bool:
    if story.user_id == viewer.pk:
        return True
    if story.expires_at <= timezone.now():
        return False
    if is_blocked_between(viewer, story.user):
        return False
    if story.visibility == Story.VISIBILITY_PUBLIC:
        return True
    if story.visibility == Story.VISIBILITY_CONTACTS:
        return are_contacts(viewer, story.user)
    return story.allowed_users.filter(pk=viewer.pk).exists()