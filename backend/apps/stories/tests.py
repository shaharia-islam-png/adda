"""Stories: creation, visibility rules, expiry."""
from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.contacts.models import Contact
from apps.stories.models import Story
import datetime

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


class StoryTests(TestCase):
    def setUp(self):
        self.aya_client = APIClient()
        self.omar_client = APIClient()
        self.sara_client = APIClient()
        self.aya = make_user(self.aya_client, "aya")
        self.omar = make_user(self.omar_client, "omar")
        self.sara = make_user(self.sara_client, "sara")
        Contact.objects.get_or_create(user=self.omar, contact=self.aya)
        Contact.objects.get_or_create(user=self.aya, contact=self.omar)

    def test_create_text_story(self):
        response = self.aya_client.post(
            "/api/stories/", {"type": "text", "text": "Hello ADDA!", "visibility": "contacts"}, format="multipart"
        )
        self.assertEqual(response.status_code, 201, response.content)
        self.assertEqual(response.data["type"], "text")
        self.assertIsNotNone(response.data["expires_at"])

    def test_feed_respects_contacts_visibility(self):
        self.aya_client.post("/api/stories/", {"type": "text", "text": "contacts only", "visibility": "contacts"}, format="multipart")
        self.aya_client.post("/api/stories/", {"type": "text", "text": "for everyone", "visibility": "public"}, format="multipart")

        feed_omar = self.omar_client.get("/api/stories/feed/")
        users_in_feed = [entry["user"]["username"] for entry in feed_omar.data["results"]]
        self.assertIn("aya", users_in_feed)
        aya_entry = next(e for e in feed_omar.data["results"] if e["user"]["username"] == "aya")
        self.assertEqual(len(aya_entry["stories"]), 2)

        feed_sara = self.sara_client.get("/api/stories/feed/")
        sara_aya = [e for e in feed_sara.data["results"] if e["user"]["username"] == "aya"]
        self.assertEqual(len(sara_aya), 1)
        self.assertEqual(sara_aya[0]["stories"][0]["text"], "for everyone")

    def test_selected_visibility(self):
        self.aya_client.post(
            "/api/stories/",
            {"type": "text", "text": "secret", "visibility": "selected", "allowed_usernames": ["sara"]},
            format="multipart",
        )
        feed_sara = self.sara_client.get("/api/stories/feed/")
        self.assertTrue(any(e["user"]["username"] == "aya" for e in feed_sara.data["results"]))
        feed_omar = self.omar_client.get("/api/stories/feed/")
        self.assertFalse(any(e["user"]["username"] == "aya" for e in feed_omar.data["results"]))

    def test_view_tracking_and_owner_viewers(self):
        response = self.aya_client.post("/api/stories/", {"type": "text", "text": "watch me"}, format="multipart")
        story_id = response.data["id"]
        # Sara is not a contact: cannot even view. Omar (contact) can.
        self.assertEqual(self.sara_client.post(f"/api/stories/{story_id}/view/").status_code, 403)
        self.omar_client.post(f"/api/stories/{story_id}/view/")
        viewers = self.aya_client.get(f"/api/stories/{story_id}/viewers/")
        self.assertEqual(viewers.data["count"], 1)
        # Omar cannot see viewers of someone else's story
        self.assertEqual(self.omar_client.get(f"/api/stories/{story_id}/viewers/").status_code, 403)

    def test_reaction_and_reply(self):
        response = self.aya_client.post("/api/stories/", {"type": "text", "text": "react!"}, format="multipart")
        story_id = response.data["id"]
        react = self.omar_client.post(f"/api/stories/{story_id}/react/", {"emoji": "😍"}, format="json")
        self.assertEqual(react.status_code, 200)
        self.assertEqual(react.data["my_reaction"], "😍")
        # Tapping the same emoji again toggles it off.
        untoggle = self.omar_client.post(f"/api/stories/{story_id}/react/", {"emoji": "😍"}, format="json")
        self.assertEqual(untoggle.status_code, 200)
        self.assertIsNone(untoggle.data["my_reaction"])
        # And switching emoji keeps the latest one (persisted, survives refresh).
        again = self.omar_client.post(f"/api/stories/{story_id}/react/", {"emoji": "🔥"}, format="json")
        self.assertEqual(again.data["my_reaction"], "🔥")
        feed = self.omar_client.get("/api/stories/feed/")
        entry = next(e for e in feed.data["results"] if e["user"]["username"] == "aya")
        story = next(s for s in entry["stories"] if s["id"] == story_id)
        self.assertEqual(story["my_reaction"], "🔥")

        reply = self.omar_client.post(f"/api/stories/{story_id}/reply/", {"content": "nice one!"}, format="json")
        self.assertEqual(reply.status_code, 201, reply.content)
        self.assertEqual(reply.data["type"], "story_reply")

        # Reply created a direct conversation with the story reference
        from apps.messages.models import Message

        message = Message.objects.get(pk=reply.data["id"])
        self.assertIsNotNone(message.story_id)

    def test_expiry_deletes_story(self):
        from apps.stories.tasks import expire_stories

        response = self.aya_client.post("/api/stories/", {"type": "text", "text": " fleeting"}, format="multipart")
        story_id = response.data["id"]
        story = Story.objects.get(pk=story_id)
        story.expires_at = timezone.now() - datetime.timedelta(hours=1)
        story.save(update_fields=["expires_at"])
        deleted = expire_stories()
        self.assertGreaterEqual(deleted, 1)
        self.assertFalse(Story.objects.filter(pk=story_id).exists())

    def test_blocked_user_cannot_view_or_reply(self):
        from apps.contacts.services import block_user

        response = self.aya_client.post("/api/stories/", {"type": "text", "text": "hidden"}, format="multipart")
        story_id = response.data["id"]
        block_user(self.aya, self.omar)
        self.assertEqual(self.omar_client.post(f"/api/stories/{story_id}/view/").status_code, 403)
        self.assertEqual(self.omar_client.post(f"/api/stories/{story_id}/reply/", {"content": "hi"}, format="json").status_code, 403)
