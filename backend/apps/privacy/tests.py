"""Privacy settings enforcement + notifications endpoints."""
from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.accounts.serializers import MeSerializer  # noqa: F401
from apps.contacts.models import Contact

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
    client.post("/api/auth/login/", {"identifier": username, "password": PASSWORD})
    return User.objects.get(username=username)


class PrivacySettingsTests(TestCase):
    def setUp(self):
        self.aya = APIClient()
        self.omar = APIClient()
        self.aya_user = make_user(self.aya, "aya")
        self.omar_user = make_user(self.omar, "omar")
        Contact.objects.get_or_create(user=self.omar_user, contact=self.aya_user)
        Contact.objects.get_or_create(user=self.aya_user, contact=self.omar_user)

    def test_get_and_patch_settings(self):
        current = self.aya.get("/api/privacy/settings/")
        self.assertEqual(current.status_code, 200)
        self.assertEqual(current.data["last_seen_visibility"], "contacts")

        patched = self.aya.patch("/api/privacy/settings/", {"last_seen_visibility": "nobody"}, format="json")
        self.assertEqual(patched.status_code, 200)
        self.assertEqual(patched.data["last_seen_visibility"], "nobody")

    def test_last_seen_hidden_when_nobody(self):
        from django.utils import timezone

        self.aya_user.last_seen_at = timezone.now()
        self.aya_user.save(update_fields=["last_seen_at"])
        self.aya.patch("/api/privacy/settings/", {"last_seen_visibility": "nobody"}, format="json")

        response = self.omar.get("/api/profile/users/aya/")
        self.assertIsNone(response.data["last_seen"])

        self.aya.patch("/api/privacy/settings/", {"last_seen_visibility": "contacts"}, format="json")
        response = self.omar.get("/api/profile/users/aya/")
        self.assertIsNotNone(response.data["last_seen"])

    def test_blocked_user_gets_404_on_profile(self):
        from apps.contacts.services import block_user

        block_user(self.aya_user, self.omar_user)
        response = self.omar.get("/api/profile/users/aya/")
        self.assertEqual(response.status_code, 404)

    def test_profile_edit_endpoint(self):
        response = self.aya.patch("/api/profile/me/", {"bio": "Building ADDA", "full_name": "Aya Ibrahim"}, format="multipart")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["bio"], "Building ADDA")
        # username uniqueness
        taken = self.aya.patch("/api/profile/me/", {"username": "omar"}, format="multipart")
        self.assertEqual(taken.status_code, 400)


class NotificationEndpointTests(TestCase):
    def setUp(self):
        self.aya = APIClient()
        self.aya_user = make_user(self.aya, "aya")
        from apps.notifications.services import notify

        notify(self.aya_user, type="message", title="Test notification", body="hello")

    def test_list_unread_and_mark_read(self):
        listing = self.aya.get("/api/notifications/")
        self.assertEqual(len(listing.data["results"]), 1)
        notification_id = listing.data["results"][0]["id"]

        count = self.aya.get("/api/notifications/unread-count/")
        self.assertEqual(count.data["unread"], 1)

        self.aya.post("/api/notifications/mark-read/", {"ids": [notification_id]}, format="json")
        count = self.aya.get("/api/notifications/unread-count/")
        self.assertEqual(count.data["unread"], 0)

    def test_mark_all_and_clear(self):
        self.aya.post("/api/notifications/mark-all-read/")
        self.assertEqual(self.aya.get("/api/notifications/unread-count/").data["unread"], 0)
        self.aya.post("/api/notifications/clear/")
        self.assertEqual(len(self.aya.get("/api/notifications/").data["results"]), 0)

    def test_settings_respect_preferences(self):
        self.aya.patch("/api/notifications/settings/", {"message_notifications": False}, format="json")
        from apps.notifications.services import notify

        result = notify(self.aya_user, type="message", title="suppressed", body="x")
        self.assertIsNone(result)
        self.assertEqual(len(self.aya.get("/api/notifications/").data["results"]), 1)
