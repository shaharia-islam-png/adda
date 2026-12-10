import json
from rest_framework import serializers

from apps.accounts.serializers import UserMiniSerializer
from apps.stories.models import Story
from common.utils import validate_upload


def _normalize_songs(raw_songs):
    if not raw_songs:
        return []
    if isinstance(raw_songs, str):
        try:
            raw_songs = json.loads(raw_songs)
        except Exception:
            return []
    if not isinstance(raw_songs, list):
        return []

    cleaned = []
    for item in raw_songs:
        if not isinstance(item, dict):
            continue
        title = (item.get("title") or "").strip()[:120]
        artist = (item.get("artist") or "").strip()[:120]
        url = (item.get("url") or "").strip()[:500]
        cover = (item.get("cover") or "").strip()[:500]
        if not title and not url:
            continue
        cleaned.append(
            {
                "id": str(item.get("id") or len(cleaned) + 1),
                "title": title or "Untitled Track",
                "artist": artist or "Unknown Artist",
                "cover": cover,
                "url": url,
            }
        )
    return cleaned


class StorySerializer(serializers.ModelSerializer):
    id = serializers.CharField()
    user = UserMiniSerializer(read_only=True)
    media_url = serializers.SerializerMethodField()
    media_duration = serializers.FloatField(source="media.duration", read_only=True, allow_null=True)
    songs = serializers.SerializerMethodField()
    viewers = serializers.SerializerMethodField()
    reactions = serializers.SerializerMethodField()
    reaction_count = serializers.SerializerMethodField()
    reaction_counts = serializers.SerializerMethodField()
    my_reaction = serializers.SerializerMethodField()
    my_reactions = serializers.SerializerMethodField()
    view_count = serializers.SerializerMethodField()
    has_viewed = serializers.SerializerMethodField()

    class Meta:
        model = Story
        fields = [
            "id",
            "user",
            "type",
            "text",
            "caption",
            "songs",
            "background",
            "media_url",
            "media_duration",
            "visibility",
            "allowed_users",
            "created_at",
            "expires_at",
            "viewers",
            "reactions",
            "reaction_count",
            "reaction_counts",
            "my_reaction",
            "my_reactions",
            "view_count",
            "has_viewed",
        ]

    def get_songs(self, obj):
        return _normalize_songs(getattr(obj, "songs", []))

    def get_media_url(self, obj):
        if obj.media is None:
            return None
        request = self.context.get("request")
        url = obj.media.file_url
        return request.build_absolute_uri(url) if request else url

    def get_is_owner(self, obj):
        return obj.user_id == self.context["request"].user.pk

    def get_view_count(self, obj):
        if obj.user_id != self.context["request"].user.pk:
            return None
        return obj.views.count()

    def get_viewers(self, obj):
        if obj.user_id != self.context["request"].user.pk:
            return None
        from apps.stories.views import build_viewer_rows_with_reactions

        return build_viewer_rows_with_reactions(obj, self.context)

    def get_reactions(self, obj):
        if obj.user_id != self.context["request"].user.pk:
            return []
        qs = obj.reactions.select_related("user__profile").order_by("-created_at")[:300]
        return [
            {
                "id": r.pk,
                "emoji": r.emoji,
                "user": UserMiniSerializer(r.user, context=self.context).data,
                "created_at": r.created_at,
            }
            for r in qs
        ]

    def get_reaction_count(self, obj):
        return obj.reactions.count()

    def get_reaction_counts(self, obj):
        grouped = {}
        for reaction in obj.reactions.all():
            grouped[reaction.emoji] = grouped.get(reaction.emoji, 0) + 1
        return grouped

    def get_my_reaction(self, obj):
        viewer = self.context["request"].user
        reaction = obj.reactions.filter(user=viewer).order_by("-created_at").first()
        return reaction.emoji if reaction else None

    def get_my_reactions(self, obj):
        viewer = self.context["request"].user
        return list(
            obj.reactions.filter(user=viewer).order_by("created_at").values_list("emoji", flat=True)
        )

    def get_has_viewed(self, obj):
        viewer = self.context["request"].user
        return obj.views.filter(viewer=viewer).exists()


class StoryCreateSerializer(serializers.Serializer):
    type = serializers.ChoiceField(choices=["image", "video", "text"])
    media = serializers.FileField(required=False, allow_null=True)
    text = serializers.CharField(max_length=300, required=False, allow_blank=True, default="")
    caption = serializers.CharField(max_length=300, required=False, allow_blank=True, default="")
    songs = serializers.ListField(required=False, default=list)
    background = serializers.CharField(max_length=20, required=False, allow_blank=True, default="#57560f")
    visibility = serializers.ChoiceField(
        choices=["contacts", "public", "selected"], required=False, default="contacts"
    )
    allowed_usernames = serializers.ListField(
        child=serializers.CharField(max_length=32), required=False, default=list
    )
    expiry_hours = serializers.IntegerField(required=False, min_value=1, max_value=48, default=None)

    def to_internal_value(self, data):
        mutable = {}
        for key in data:
            if hasattr(data, "getlist") and key in ("allowed_usernames", "allowed_usernames[]"):
                mutable["allowed_usernames"] = data.getlist(key)
            else:
                mutable[key] = data.get(key) if hasattr(data, "get") else data[key]

        raw_songs = mutable.get("songs", [])
        if isinstance(raw_songs, str):
            raw_songs = raw_songs.strip()
            if not raw_songs:
                mutable["songs"] = []
            else:
                try:
                    parsed = json.loads(raw_songs)
                    mutable["songs"] = parsed if isinstance(parsed, list) else []
                except Exception:
                    mutable["songs"] = []
        elif not isinstance(raw_songs, list):
            mutable["songs"] = []

        return super().to_internal_value(mutable)

    def validate_songs(self, value):
        return _normalize_songs(value)

    def validate(self, attrs):
        if attrs["type"] in ("image", "video") and not attrs.get("media"):
            raise serializers.ValidationError({"media": "Image and video stories require a file."})
        if attrs["type"] == "text" and not (attrs.get("text") or "").strip():
            raise serializers.ValidationError({"text": "Text stories require text."})
        return attrs

    def validate_media(self, value):
        if value:
            validate_upload(value)
        return value


class StoryReactionSerializer(serializers.Serializer):
    emoji = serializers.CharField(max_length=16)


class StoryReplySerializer(serializers.Serializer):
    content = serializers.CharField(max_length=2000, min_length=1)