from django.contrib import admin

from apps.notifications.models import Notification, UserNotificationSettings


@admin.register(Notification)
class NotificationAdmin(admin.ModelAdmin):
    list_display = ("recipient", "type", "title", "is_read", "created_at")
    list_filter = ("type", "is_read")
    search_fields = ("recipient__username", "title", "body")
    readonly_fields = ("recipient", "actor", "type", "title", "body", "data", "is_read", "read_at", "created_at")


@admin.register(UserNotificationSettings)
class NotificationSettingsAdmin(admin.ModelAdmin):
    list_display = ("user", "message_notifications", "call_notifications", "request_notifications", "story_notifications")
    search_fields = ("user__username",)
    readonly_fields = ("user", "updated_at")
