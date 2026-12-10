"""Group management endpoints (create, edit, members, roles, invite links)."""
from __future__ import annotations

from django.contrib.auth import get_user_model
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.attachments.models import Attachment
from apps.conversations.models import Conversation, ConversationMember
from apps.conversations.permissions import get_membership
from apps.conversations.services import (
    add_group_members,
    create_group_conversation,
    leave_group,
    remove_group_member,
)
from apps.groups.models import Group
from apps.groups.serializers import (
    AddMembersSerializer,
    CreateGroupSerializer,
    GroupDetailSerializer,
    RoleSerializer,
    UpdateGroupSerializer,
)

User = get_user_model()


def _group_conversation(group: Group) -> Conversation:
    return group.conversation


class GroupListView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]

    def get(self, request):
        from apps.conversations.services import annotate_conversations

        memberships = ConversationMember.objects.filter(
            user=request.user,
            is_active=True,
            conversation__conversation_type=Conversation.TYPE_GROUP,
        )
        conversations = list(
            Conversation.objects.filter(pk__in=memberships.values_list("conversation_id", flat=True)).select_related("group")
        )
        annotate_conversations(conversations, request.user)
        serializer = GroupDetailSerializer(conversations, many=True, context={"request": request})
        return Response({"results": serializer.data})

    def post(self, request):
        serializer = CreateGroupSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        usernames = [u.lower() for u in data.get("member_usernames", [])]
        member_users = list(User.objects.filter(username__in=usernames, is_active=True))
        from apps.contacts.services import is_blocked_between

        member_users = [u for u in member_users if not is_blocked_between(request.user, u)]

        avatar = data.get("avatar")
        avatar_attachment = None
        if avatar:
            avatar_attachment = Attachment.objects.create(
                file=None,
                uploader=request.user,
                name=(avatar.name or "group-avatar")[:160],
                mime=(avatar.content_type or "").split(";")[0],
                size=avatar.size,
                kind="image",
            )
            avatar_attachment.file.save((avatar.name or "group-avatar")[:160], avatar, save=True)

        conversation = create_group_conversation(
            request.user,
            name=data["name"],
            member_users=member_users,
            avatar=avatar_attachment,
        )
        group = conversation.group
        group.description = data.get("description", "")
        group.save(update_fields=["description"])

        from apps.messages.services import create_system_message

        create_system_message(conversation, f"{request.user.display_name} created the group “{group.name}”.")
        from apps.conversations.services import annotate_conversations

        annotate_conversations([conversation], request.user)
        return Response(GroupDetailSerializer(conversation, context={"request": request}).data, status=201)


class GroupDetailView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]

    def get(self, request, conversation_id):
        from apps.conversations.services import annotate_conversations

        membership = get_membership(request.user, conversation_id)
        if membership is None:
            return Response({"detail": "You are not a member of this group."}, status=403)
        conversation = get_object_or_404(Conversation, pk=conversation_id)
        annotate_conversations([conversation], request.user)
        return Response(GroupDetailSerializer(conversation, context={"request": request}).data)

    def patch(self, request, conversation_id):
        membership = get_membership(request.user, conversation_id)
        if membership is None or not membership.is_admin_or_owner():
            return Response({"detail": "Only group admins can edit group info."}, status=403)
        conversation = get_object_or_404(Conversation, pk=conversation_id)
        group = conversation.group
        serializer = UpdateGroupSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        try:
            from apps.messages.services import create_system_message

            if "name" in data and data["name"] != group.name:
                old = group.name
                group.name = data["name"]
                create_system_message(
                    conversation,
                    f"{request.user.display_name} renamed the group from “{old}” to “{group.name}”.",
                )
            if "description" in data:
                group.description = data["description"]
            if "avatar" in data:
                avatar = data["avatar"]
                if avatar is None:
                    group.avatar = None
                else:
                    attachment = Attachment.objects.create(
                        file=None,
                        uploader=request.user,
                        name=(avatar.name or "group-avatar")[:160],
                        mime=(avatar.content_type or "").split(";")[0],
                        size=avatar.size,
                        kind="image",
                    )
                    attachment.file.save((avatar.name or "group-avatar")[:160], avatar, save=True)
                    group.avatar = attachment
            group.save()
            from apps.conversations.services import annotate_conversations

            annotate_conversations([conversation], request.user)
            return Response(GroupDetailSerializer(conversation, context={"request": request}).data)
        except Exception as exc:
            import traceback

            traceback.print_exc()
            return Response({"detail": f"{type(exc).__name__}: {exc}"}, status=500)

    def delete(self, request, conversation_id):
        membership = get_membership(request.user, conversation_id)
        if membership is None or membership.role != ConversationMember.ROLE_OWNER:
            return Response({"detail": "Only the group owner can delete the group."}, status=403)
        conversation = get_object_or_404(Conversation, pk=conversation_id)
        conversation.delete()
        return Response({"detail": "Group deleted."}, status=204)


class GroupMembersView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, conversation_id):
        membership = get_membership(request.user, conversation_id)
        if membership is None or not membership.is_admin_or_owner():
            return Response({"detail": "Only group admins can add members."}, status=403)
        conversation = get_object_or_404(Conversation, pk=conversation_id)
        serializer = AddMembersSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        usernames = [u.lower() for u in serializer.validated_data["usernames"]]
        users = list(User.objects.filter(username__in=usernames, is_active=True))
        missing = set(usernames) - {u.username for u in users}
        added = add_group_members(conversation, membership, users)
        return Response(
            {
                "detail": f"{len(added)} member(s) added.",
                "added": [u.username for u in added],
                "missing": sorted(missing),
            },
            status=201,
        )


class GroupMemberDeleteView(APIView):
    permission_classes = [IsAuthenticated]

    def delete(self, request, conversation_id, user_id):
        membership = get_membership(request.user, conversation_id)
        conversation = get_object_or_404(Conversation, pk=conversation_id)
        target = conversation.members.filter(user_id=user_id).first()
        if membership is None or target is None:
            return Response({"detail": "Not found."}, status=404)
        is_self = membership.user_id == target.user_id
        if not is_self and (membership.role != ConversationMember.ROLE_ADMIN and membership.role != ConversationMember.ROLE_OWNER):
            return Response({"detail": "Only group admins can remove members."}, status=403)
        if target.role == ConversationMember.ROLE_OWNER and not is_self:
            return Response({"detail": "The group owner cannot be removed."}, status=403)
        if is_self:
            successor = leave_group(conversation, membership)
            message = "You left the group." if successor is None else "You left the group. Ownership was transferred."
            return Response({"detail": message})
        remove_group_member(conversation, membership, target)
        return Response({"detail": "Member removed."})


class GroupMemberRoleView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, conversation_id, user_id):
        membership = get_membership(request.user, conversation_id)
        if membership is None or membership.role != ConversationMember.ROLE_OWNER:
            return Response({"detail": "Only the group owner can change roles."}, status=403)
        conversation = get_object_or_404(Conversation, pk=conversation_id)
        target = conversation.members.filter(user_id=user_id, is_active=True).first()
        if target is None:
            return Response({"detail": "Member not found."}, status=404)
        if target.role == ConversationMember.ROLE_OWNER:
            return Response({"detail": "The owner's role cannot be changed here."}, status=400)
        serializer = RoleSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        target.role = serializer.validated_data["role"]
        target.save(update_fields=["role"])
        return Response({"detail": f"{target.user.username} is now a {target.role}."})


class GroupInviteView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, conversation_id):
        membership = get_membership(request.user, conversation_id)
        if membership is None or not membership.is_admin_or_owner():
            return Response({"detail": "Only group admins can manage invite links."}, status=403)
        group = get_object_or_404(Group, conversation_id=conversation_id)
        code = group.regenerate_invite_code()
        return Response({"invite_code": code, "invite_url": f"{request.build_absolute_uri('/').rstrip('/')}/join/{code}"})


class GroupJoinView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, code):
        group = get_object_or_404(Group, invite_code=code)
        conversation = group.conversation
        existing = conversation.members.filter(user=request.user).first()
        if existing and existing.is_active:
            return Response({"detail": "You are already a member of this group."})
        from apps.conversations.services import add_group_members

        membership = ConversationMember.objects.filter(conversation=conversation, user=request.user).first()
        if existing:
            existing.is_active = True
            existing.save(update_fields=["is_active"])
        elif membership is None:
            ConversationMember.objects.create(conversation=conversation, user=request.user, role=ConversationMember.ROLE_MEMBER)
        from apps.messages.services import create_system_message

        create_system_message(conversation, f"{request.user.display_name} joined via invite link.")
        from apps.conversations.services import annotate_conversations

        annotate_conversations([conversation], request.user)
        return Response(GroupDetailSerializer(conversation, context={"request": request}).data)