from django.urls import path

from apps.privacy.views import PrivacySettingsView

urlpatterns = [
    path("settings/", PrivacySettingsView.as_view(), name="privacy-settings"),
]
