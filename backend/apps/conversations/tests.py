"""Conversations: creation, access control, unread counts, settings."""
from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

User = get_user_model()
PASSWORD = "Sup3r-Secret-Pass!"


def make_user(client, username):
    client.post(
        "/api/auth/register/",
        {
            "username": username,
            "email": f"{username}@example.com",
            "full_name": username.title(),
            "password": PASSWORD,
            "password_confirm": PASSWORD,
            "accept_terms": True,
        },
        format="multipart",
    )
    return User.objects.get(username=username)


def login(client, username):
    client.post("/api/auth/login/", {"identifier": username, "password": PASSWORD})


class DirectConversationTests(TestCase):
    def setUp(self):
        self.aya = APIClient()
        self.omar = APIClient()
        self.sara = APIClient()
        make_user(self.aya, "aya")
        make_user(self.omar, "omar")
        make_user(self.sara, "sara")
        login(self.aya, "aya")
        login(self.omar, "omar")
        login(self.sara, "sara")

    def test_create_direct_conversation(self):
        response = self.aya.post("/api/conversations/direct/", {"username": "omar"}, format="json")
        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(response.data["conversation_type"], "direct")
        self.assertEqual(response.data["other_user"]["username"], "omar")

    def test_direct_conversation_is_reused(self):
        first = self.aya.post("/api/conversations/direct/", {"username": "omar"}, format="json")
        second = self.omar.post("/api/conversations/direct/", {"username": "aya"}, format="json")
        self.assertEqual(first.data["id"], second.data["id"])

    def test_non_member_cannot_read_conversation(self):
        conversation = self.aya.post("/api/conversations/direct/", {"username": "omar"}, format="json")
        conversation_id = conversation.data["id"]
        response = self.sara.get(f"/api/conversations/{conversation_id}/")
        self.assertEqual(response.status_code, 403)

    def test_conversation_list_contains_unread_counts(self):
        conversation = self.aya.post("/api/conversations/direct/", {"username": "omar"}, format="json")
        conversation_id = conversation.data["id"]
        # Omar "sends" two messages via the REST fallback endpoint.
        from apps.messages.services import create_message

        omar = User.objects.get(username="omar")
        from apps.conversations.models import Conversation

        conv = Conversation.objects.get(pk=conversation_id)
        create_message(omar, conv, type="text", content="hello")
        create_message(omar, conv, type="text", content="hi again")

        listing = self.aya.get("/api/conversations/")
        self.assertEqual(listing.data["results"][0]["unread_count"], 2)

        read = self.aya.post(f"/api/conversations/{conversation_id}/read/")
        self.assertEqual(read.status_code, 200)
        listing = self.aya.get("/api/conversations/")
        self.assertEqual(listing.data["results"][0]["unread_count"], 0)

    def test_blocked_users_cannot_start_conversation(self):
        self.aya.post("/api/contacts/block/", {"username": "omar"}, format="json")
        response = self.omar.post("/api/conversations/direct/", {"username": "aya"}, format="json")
        self.assertEqual(response.status_code, 403)
