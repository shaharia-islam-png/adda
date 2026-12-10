"""
Public runtime configuration for the frontend (GET /api/config/public/).

Lets the client discover service capabilities without secrets:
GIF availability, upload limits, story rules. (Calling was removed in v2 —
no ICE/LiveKit configuration is exposed any more.)
"""
from django.conf import settings
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView


class PublicConfigView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        return Response(
            {
                "features": {
                    "gif": bool(settings.TENOR_API_KEY),
                },
                "limits": {
                    "max_upload_mb": settings.MAX_UPLOAD_MB,
                    "max_avatar_mb": settings.MAX_AVATAR_BYTES // (1024 * 1024),
                },
                "stories": {
                    "default_expiry_hours": settings.STORY_DEFAULT_EXPIRY_HOURS,
                    "max_expiry_hours": settings.STORY_MAX_EXPIRY_HOURS,
                },
            },
            status=status.HTTP_200_OK,
        )
