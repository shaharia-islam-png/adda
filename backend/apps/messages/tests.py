"""Messages: REST fallbacks, permissions, reactions, receipts, forward, dedup."""
from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.conversations.models import Conversation
from apps.conversations.services import get_or_create_direct_conversation, create_group_conversation
from apps.messages.services import create_message

User = get_user_model()
PASSWORD = "Sup3r-Secret-Pass!"


def make_users():
    clients = {name: APIClient() for name in ("aya", "omar", "sara")}
    users = {}
    for name, client in clients.items():
        client.post(
            "/api/auth/register/",
            {
                "username": name,
                "email": f"{name}@example.com",
                "full_name": name.title(),
                "password": PASSWORD,
                "password_confirm": PASSWORD,
                "accept_terms": True,
            },
            format="multipart",
        )
        client.post("/api/auth/login/", {"identifier": name, "password": PASSWORD})
        users[name] = User.objects.get(username=name)
    return clients, users


class MessageServiceTests(TestCase):
    def setUp(self):
        self.clients, self.users = make_users()
        self.direct = get_or_create_direct_conversation(self.users["aya"], self.users["omar"])

    def test_create_text_message(self):
        message = create_message(self.users["aya"], self.direct, type="text", content="Hello ADDA!")
        self.assertEqual(message.content, "Hello ADDA!")
        self.assertFalse(message.is_deleted)
        receipts = list(message.receipts.values_list("user_id", "status"))
        self.assertIn((self.users["aya"].pk, "seen"), receipts)
        self.assertIn((self.users["omar"].pk, "sent"), receipts)

    def test_client_id_dedup(self):
        first = create_message(self.users["aya"], self.direct, type="text", content="once", client_id="c1111111-1111-4111-8111-111111111111")
        second = create_message(self.users["aya"], self.direct, type="text", content="once", client_id="c1111111-1111-4111-8111-111111111111")
        self.assertEqual(first.pk, second.pk)
        self.assertEqual(self.direct.messages.count(), 1)

    def test_empty_text_rejected(self):
        from apps.messages.services import MessageError

        with self.assertRaises(MessageError):
            create_message(self.users["aya"], self.direct, type="text", content="   ")

    def test_non_member_cannot_send(self):
        from apps.messages.services import MessageError

        with self.assertRaises(MessageError):
            create_message(self.users["sara"], self.direct, type="text", content="intrusion")

    def test_block_prevents_message(self):
        from apps.messages.services import MessageError

        from apps.contacts.services import block_user

        block_user(self.users["aya"], self.users["omar"])
        with self.assertRaises(MessageError):
            create_message(self.users["omar"], self.direct, type="text", content="still blocked?")

    def test_edit_only_own(self):
        from apps.messages.services import MessageError, edit_message

        message = create_message(self.users["aya"], self.direct, type="text", content="typo")
        edited = edit_message(self.users["aya"], message, "fixed")
        self.assertTrue(edited.is_edited)
        with self.assertRaises(MessageError):
            edit_message(self.users["omar"], message, "hijack")

    def test_delete_own_and_soft_delete(self):
        message = create_message(self.users["aya"], self.direct, type="text", content="bye")
        from apps.messages.services import delete_message

        delete_message(self.users["aya"], message)
        message.refresh_from_db()
        self.assertTrue(message.is_deleted)
        self.assertEqual(message.content, "")

    def test_mentions_create_notifications(self):
        create_message(self.users["aya"], self.direct, type="text", content="ping @omar check this")
        from apps.notifications.models import Notification

        self.assertTrue(Notification.objects.filter(recipient=self.users["omar"], type="mention").exists())

    def test_direct_message_does_not_notify(self):
        """Messenger-style: plain messages never create notification records."""
        from apps.notifications.models import Notification

        create_message(self.users["aya"], self.direct, type="text", content="hello!")
        self.assertFalse(Notification.objects.filter(recipient=self.users["omar"], type="message").exists())


class MessageAPITests(TestCase):
    def setUp(self):
        self.clients, self.users = make_users()
        self.direct = get_or_create_direct_conversation(self.users["aya"], self.users["omar"])
        self.msg = create_message(self.users["aya"], self.direct, type="text", content="react to me")

    def test_message_history_requires_membership(self):
        response = self.clients["sara"].get(f"/api/conversations/{self.direct.pk}/messages/")
        self.assertEqual(response.status_code, 403)
        response = self.clients["omar"].get(f"/api/conversations/{self.direct.pk}/messages/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data["results"]), 1)

    def test_react_and_unreact(self):
        response = self.clients["omar"].post(f"/api/messages/{self.msg.pk}/react/", {"emoji": "❤️"}, format="json")
        self.assertEqual(response.status_code, 201)
        response = self.clients["omar"].delete(f"/api/messages/{self.msg.pk}/react/")
        self.assertEqual(response.status_code, 200)

    def test_edit_endpoint(self):
        response = self.clients["aya"].patch(f"/api/messages/{self.msg.pk}/edit/", {"content": "edited!"}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["content"], "edited!")
        self.assertTrue(response.data["is_edited"])

    def test_delete_endpoint_forbidden_for_stranger(self):
        response = self.clients["sara"].delete(f"/api/messages/{self.msg.pk}/delete/")
        self.assertEqual(response.status_code, 403)

    def test_pin_unpin(self):
        pin = self.clients["aya"].post(f"/api/messages/{self.msg.pk}/pin/")
        self.assertEqual(pin.status_code, 200)
        unpin = self.clients["aya"].delete(f"/api/messages/{self.msg.pk}/pin/")
        self.assertEqual(unpin.status_code, 200)

    def test_forward_to_group(self):
        group_conv = create_group_conversation(self.users["aya"], "Testers", [self.users["omar"]])
        response = self.clients["aya"].post(
            "/api/messages/forward/",
            {"message_id": str(self.msg.pk), "conversation_ids": [str(group_conv.pk)]},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(group_conv.messages.filter(is_deleted=False).count(), 1)

    def test_global_search_scoped_to_membership(self):
        create_message(self.users["aya"], self.direct, type="text", content="the pineapple protocol")
        response = self.clients["omar"].get("/api/messages/search/?q=pineapple")
        self.assertEqual(len(response.data["results"]), 1)
        response = self.clients["sara"].get("/api/messages/search/?q=pineapple")
        self.assertEqual(len(response.data["results"]), 0)

    def test_disappearing_message_set(self):
        self.clients["aya"].patch(
            f"/api/conversations/{self.direct.pk}/",
            {"disappearing_duration": 3600},
            format="json",
        )
        message = create_message(self.users["aya"], self.direct, type="text", content="vanishes")
        self.assertIsNotNone(message.expires_at)
        from apps.messages.tasks import purge_disappearing_messages

        # Force expiry
        message.expires_at = message.expires_at - __import__("datetime").timedelta(hours=2)
        message.save(update_fields=["expires_at"])
        purged = purge_disappearing_messages()
        self.assertGreaterEqual(purged, 1)
        message.refresh_from_db()
        self.assertTrue(message.is_deleted)


class GroupChatTests(TestCase):
    def setUp(self):
        self.clients, self.users = make_users()
        self.aya = self.clients["aya"]
        self.omar = self.clients["omar"]
        self.sara = self.clients["sara"]

    def test_create_group_add_remove_promote(self):
        response = self.aya.post(
            "/api/groups/",
            {"name": "Launch Team", "description": "v1 prep", "member_usernames": ["omar", "sara"]},
            format="multipart",
        )
        self.assertEqual(response.status_code, 201, response.content)
        conversation_id = response.data["id"]
        self.assertEqual(response.data["my_role"], "owner")
        self.assertEqual(response.data["member_count"], 3)

        # Member cannot edit group info
        self.assertEqual(self.omar.patch(f"/api/groups/{conversation_id}/", {"name": "New"}, format="json").status_code, 403)

        # Owner promotes omar to admin
        omar_id = response.data["members"][1]["user"]["id"]
        promote = self.aya.post(f"/api/groups/{conversation_id}/members/{omar_id}/role/", {"role": "admin"}, format="json")
        self.assertEqual(promote.status_code, 200)

        # Admin can now add members
        add = self.omar.post(f"/api/groups/{conversation_id}/members/", {"usernames": []}, format="json")
        self.assertEqual(add.status_code, 201)

        # Owner cannot be removed; member removal works
        aya_id = response.data["members"][0]["user"]["id"]
        self.assertEqual(self.omar.delete(f"/api/groups/{conversation_id}/members/{aya_id}/").status_code, 403)
        sara_id = response.data["members"][2]["user"]["id"]
        self.assertEqual(self.omar.delete(f"/api/groups/{conversation_id}/members/{sara_id}/").status_code, 200)
        self.assertEqual(len(self.sara.get("/api/groups/").data["results"]), 0)

    def test_leave_group_transfers_ownership(self):
        response = self.aya.post("/api/groups/", {"name": "Solo Exit", "member_usernames": ["omar"]}, format="multipart")
        conversation_id = response.data["id"]
        aya_id = response.data["members"][0]["user"]["id"]
        leave = self.aya.delete(f"/api/groups/{conversation_id}/members/{aya_id}/")
        self.assertEqual(leave.status_code, 200)
        # aya left; omar should now be owner
        detail = self.omar.get(f"/api/groups/{conversation_id}/")
        self.assertEqual(detail.data["my_role"], "owner")

    def test_group_invite_join(self):
        response = self.aya.post("/api/groups/", {"name": "Invite Only"}, format="multipart")
        conversation_id = response.data["id"]
        invite = self.aya.post(f"/api/groups/{conversation_id}/invite/")
        code = invite.data["invite_code"]
        join = self.sara.post(f"/api/groups/join/{code}/")
        self.assertEqual(join.status_code, 200)
        detail = self.sara.get(f"/api/groups/{conversation_id}/")
        self.assertEqual(detail.data["member_count"], 2)
