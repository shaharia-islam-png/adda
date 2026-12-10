from django.contrib import admin

from apps.privacy.models import UserPrivacySettings


@admin.register(UserPrivacySettings)
class PrivacySettingsAdmin(admin.ModelAdmin):
    list_display = ("user", "online_status_visibility", "last_seen_visibility", "profile_picture_visibility", "story_visibility", "updated_at")
    list_filter = ("online_status_visibility", "last_seen_visibility", "story_visibility")
    search_fields = ("user__username", "user__email")
    readonly_fields = ("user", "updated_at")
