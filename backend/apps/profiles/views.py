from rest_framework import status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.serializers import MeSerializer
from apps.contacts.services import is_blocked_between
from apps.profiles.serializers import OwnProfileSerializer, PublicProfileSerializer
from django.shortcuts import get_object_or_404

from apps.profiles.models import UserProfile


class OwnProfileView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get(self, request):
        profile, _ = UserProfile.objects.get_or_create(user=request.user)
        return Response(MeSerializer(request.user, context={"request": request}).data)

    def patch(self, request):
        profile, _ = UserProfile.objects.get_or_create(user=request.user)
        serializer = OwnProfileSerializer(data=request.data, context={"request": request}, partial=True)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        user = request.user
        if "username" in data:
            user.username = data["username"]
        if "full_name" in data:
            user.full_name = data["full_name"].strip()
        if "phone" in data:
            user.phone = data["phone"] or None
        if "bio" in data:
            profile.bio = data["bio"]
        if "avatar" in data:
            if data["avatar"] is None:
                if profile.avatar:
                    profile.avatar.delete(save=False)
                profile.avatar = None
            else:
                profile.avatar.save(data["avatar"].name, data["avatar"], save=False)
        user.save()
        profile.save()
        return Response(MeSerializer(user, context={"request": request}).data)


class PublicProfileView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, username):
        from apps.accounts.models import User

        target = get_object_or_404(User, username__iexact=username, is_active=True)
        if target.pk != request.user.pk and is_blocked_between(request.user, target):
            # Blocked users (either direction) cannot view the profile.
            return Response({"detail": "Profile not available."}, status=status.HTTP_404_NOT_FOUND)
        profile, _ = UserProfile.objects.get_or_create(user=target)
        return Response(PublicProfileSerializer(profile, context={"viewer": request.user}).data)
