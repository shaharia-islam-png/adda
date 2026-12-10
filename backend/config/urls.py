"""Root URL configuration."""
from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path

from common.public_config import PublicConfigView

admin.site.site_header = "ADDA Administration"
admin.site.site_title = "ADDA admin"
admin.site.index_title = "Platform management"

api_patterns = [
    path("auth/", include("apps.accounts.urls")),
    path("profile/", include("apps.profiles.urls")),
    path("privacy/", include("apps.privacy.urls")),
    path("contacts/", include("apps.contacts.urls")),
    path("conversations/", include("apps.conversations.urls")),
    path("messages/", include("apps.messages.urls")),
    path("attachments/", include("apps.attachments.urls")),
    path("groups/", include("apps.groups.urls")),
    path("stories/", include("apps.stories.urls")),
    path("notifications/", include("apps.notifications.urls")),
    path("config/public/", PublicConfigView.as_view(), name="public-config"),
]

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/", include(api_patterns)),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
    urlpatterns += static(settings.STATIC_URL, document_root=settings.STATIC_ROOT)
