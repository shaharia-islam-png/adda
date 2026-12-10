from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.privacy.models import UserPrivacySettings
from apps.privacy.serializers import PrivacySettingsSerializer


class PrivacySettingsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        settings_obj, _ = UserPrivacySettings.objects.get_or_create(user=request.user)
        return Response(PrivacySettingsSerializer(settings_obj).data)

    def patch(self, request):
        settings_obj, _ = UserPrivacySettings.objects.get_or_create(user=request.user)
        serializer = PrivacySettingsSerializer(settings_obj, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)
