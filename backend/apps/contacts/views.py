"""Contacts: search/discovery, peer/contact requests, blocking."""
from __future__ import annotations

from django.contrib.auth import get_user_model
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.permissions import IsAuthenticated  # type: ignore[reportMissingImports]
from rest_framework.response import Response  # type: ignore[reportMissingImports]
from rest_framework.throttling import ScopedRateThrottle  # type: ignore[reportMissingImports]
from rest_framework.views import APIView  # type: ignore[reportMissingImports]

from apps.accounts.serializers import UserMiniSerializer
from apps.contacts.models import BlockedUser, Contact, ContactRequest
from apps.contacts.serializers import (
    BlockSerializer,
    ContactRequestSerializer,
    ContactSerializer,
    SendContactRequestSerializer,
    RespondContactRequestSerializer,
)
from apps.contacts.services import are_contacts, block_user, is_blocked_between, unblock_user
from apps.notifications.services import notify

User = get_user_model()


class ContactListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        contacts = Contact.objects.filter(user=request.user).select_related("contact__profile")
        return Response(ContactSerializer(contacts, many=True, context={"request": request}).data)


class ContactDeleteView(APIView):
    permission_classes = [IsAuthenticated]

    def delete(self, request, contact_id):
        contact = Contact.objects.filter(user=request.user, pk=contact_id).first()
        if contact is None:
            return Response({"detail": "Peer not found."}, status=404)
        Contact.objects.filter(user=request.user, contact=contact.contact).delete()
        Contact.objects.filter(user=contact.contact, contact=request.user).delete()
        return Response({"detail": "Peer removed."})


class ContactRequestListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        requests = ContactRequest.objects.filter(
            Q(to_user=request.user) | Q(from_user=request.user)
        ).exclude(status=ContactRequest.STATUS_REJECTED).select_related(
            "from_user__profile", "to_user__profile"
        )
        data = ContactRequestSerializer(requests, many=True, context={"request": request}).data
        incoming = [r for r in data if r["from_user"]["id"] != request.user.pk and r["status"] == ContactRequest.STATUS_PENDING]
        outgoing = [r for r in data if r["from_user"]["id"] == request.user.pk and r["status"] == ContactRequest.STATUS_PENDING]
        accepted = [r for r in data if r["status"] == ContactRequest.STATUS_ACCEPTED]
        return Response({"incoming": incoming, "outgoing": outgoing, "accepted": accepted})


class ContactRequestCreateView(APIView):
    permission_classes = [IsAuthenticated]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"

    def post(self, request):
        serializer = SendContactRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        username = serializer.validated_data["username"].strip().lower()
        target = User.objects.filter(username__iexact=username, is_active=True).first()
        if target is None:
            return Response({"detail": "No user found with that username."}, status=404)
        if target.pk == request.user.pk:
            return Response({"detail": "You cannot add yourself as a peer."}, status=400)
        if is_blocked_between(request.user, target):
            return Response({"detail": "You cannot send a peer request to this user."}, status=403)
        if are_contacts(request.user, target):
            return Response({"detail": "You are already peers."}, status=400)

        existing = ContactRequest.objects.filter(
            from_user__in=[request.user, target],
            to_user__in=[request.user, target],
            status=ContactRequest.STATUS_PENDING,
        ).first()
        if existing:
            if existing.to_user_id == request.user.pk:
                return ContactRequestRespondView._accept(request, existing)
            return Response({"detail": "Your peer request is already pending."}, status=400)

        contact_request = ContactRequest.objects.create(
            from_user=request.user,
            to_user=target,
            message=serializer.validated_data.get("message", ""),
        )
        notify(
            recipient=target,
            actor=request.user,
            type="contact_request",
            title=f"{request.user.display_name} sent a peer request",
            body=contact_request.message or f"{request.user.display_name} wants to be your peer.",
            data={"request_id": contact_request.pk, "username": request.user.username, "target_url": "/app/contacts"},
        )
        return Response(ContactRequestSerializer(contact_request, context={"request": request}).data, status=201)


class ContactRequestRespondView(APIView):
    permission_classes = [IsAuthenticated]

    @staticmethod
    def _accept(request, contact_request):
        from django.db import transaction

        with transaction.atomic():
            contact_request.status = ContactRequest.STATUS_ACCEPTED
            contact_request.responded_at = timezone.now()
            contact_request.save(update_fields=["status", "responded_at"])
            Contact.objects.get_or_create(user=request.user, contact=contact_request.from_user)
            Contact.objects.get_or_create(user=contact_request.from_user, contact=request.user)
        notify(
            recipient=contact_request.from_user,
            actor=request.user,
            type="contact_request",
            title=f"{request.user.display_name} accepted your peer request",
            body=f"You and {request.user.display_name} are now peers.",
            data={"username": request.user.username, "target_url": "/app/contacts"},
        )
        return Response(ContactRequestSerializer(contact_request, context={"request": request}).data)

    def post(self, request, request_id):
        contact_request = get_object_or_404(
            ContactRequest, pk=request_id, to_user=request.user, status=ContactRequest.STATUS_PENDING
        )
        serializer = RespondContactRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        if serializer.validated_data["action"] == RespondContactRequestSerializer.ACTION_ACCEPT:
            return self._accept(request, contact_request)
        contact_request.status = ContactRequest.STATUS_REJECTED
        contact_request.responded_at = timezone.now()
        contact_request.save(update_fields=["status", "responded_at"])
        return Response({"detail": "Peer request rejected."})


class SearchUsersView(APIView):
    """Search by username (partial) or exact email/phone identifier."""
    permission_classes = [IsAuthenticated]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "search"

    def get(self, request):
        query = (request.query_params.get("q") or "").strip()
        if len(query) < 2:
            return Response({"results": []})
        if "@" in query:
            queryset = User.objects.filter(email__iexact=query, is_active=True)
        elif query.replace("+", "").isdigit():
            queryset = User.objects.filter(phone=query, is_active=True)
        else:
            queryset = User.objects.filter(
                Q(username__icontains=query.lstrip("@")) | Q(full_name__icontains=query), is_active=True
            )

        viewer = request.user
        blocked_by_me = set(BlockedUser.objects.filter(blocker=viewer).values_list("blocked_id", flat=True))
        blocked_me = set(BlockedUser.objects.filter(blocked=viewer).values_list("blocker_id", flat=True))
        contact_ids = set(Contact.objects.filter(user=viewer).values_list("contact_id", flat=True))
        sent_request_ids = set(ContactRequest.objects.filter(from_user=viewer, status=ContactRequest.STATUS_PENDING).values_list("to_user_id", flat=True))
        received_request_ids = set(ContactRequest.objects.filter(to_user=viewer, status=ContactRequest.STATUS_PENDING).values_list("from_user_id", flat=True))

        results = []
        for candidate in queryset.exclude(pk=viewer.pk)[:20]:
            if candidate.pk in blocked_me:
                continue
            results.append(
                {
                    "user": candidate,
                    "id": candidate.pk,
                    "username": candidate.username,
                    "full_name": candidate.display_name,
                    "is_verified": candidate.is_verified,
                    "is_contact": candidate.pk in contact_ids,
                    "request_sent": candidate.pk in sent_request_ids,
                    "request_received": candidate.pk in received_request_ids,
                    "is_blocked": candidate.pk in blocked_by_me,
                }
            )
        from apps.contacts.serializers import UserSearchResultSerializer

        return Response({"results": UserSearchResultSerializer(results, many=True, context={"request": request}).data})


class BlockView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = BlockSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        target = User.objects.filter(username__iexact=serializer.validated_data["username"].lower()).first()
        if target is None:
            return Response({"detail": "User not found."}, status=404)
        if target.pk == request.user.pk:
            return Response({"detail": "You cannot block yourself."}, status=400)
        block_user(request.user, target)
        return Response({"detail": f"{target.display_name} has been blocked."})

    def delete(self, request):
        serializer = BlockSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        target = User.objects.filter(username__iexact=serializer.validated_data["username"].lower()).first()
        if target is None:
            return Response({"detail": "User not found."}, status=404)
        unblock_user(request.user, target)
        return Response({"detail": f"{target.display_name} has been unblocked."})


class BlockedListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        blocked = BlockedUser.objects.filter(blocker=request.user).select_related("blocked__profile")
        return Response(
            {
                "results": [
                    {"id": b.pk, "user": UserMiniSerializer(b.blocked, context={"request": request}).data, "created_at": b.created_at}
                    for b in blocked
                ]
            }
        )