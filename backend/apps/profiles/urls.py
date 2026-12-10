from django.urls import path

from apps.profiles.views import OwnProfileView, PublicProfileView

urlpatterns = [
    path("me/", OwnProfileView.as_view(), name="profile-me"),
    path("users/<str:username>/", PublicProfileView.as_view(), name="profile-public"),
]
