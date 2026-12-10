"""Contacts: discovery, requests, blocking enforcement."""
from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

User = get_user_model()

PASSWORD = "Sup3r-Secret-Pass!"


def make_user(client, username, email=None):
    client.post(
        "/api/auth/register/",
        {
            "username": username,
            "email": email or f"{username}@example.com",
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


class ContactRequestTests(TestCase):
    def setUp(self):
        self.aya = APIClient()
        self.omar = APIClient()
        make_user(self.aya, "aya")
        make_user(self.omar, "omar")
        login(self.aya, "aya")
        login(self.omar, "omar")

    def test_search_by_username(self):
        response = self.aya.get("/api/contacts/search/?q=oma")
        self.assertEqual(response.status_code, 200)
        results = response.data["results"]
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]["username"], "omar")
        self.assertFalse(results[0]["is_contact"])

    def test_send_and_accept_request(self):
        send = self.aya.post("/api/contacts/requests/send/", {"username": "omar"}, format="json")
        self.assertEqual(send.status_code, 201, send.content)

        listing = self.omar.get("/api/contacts/requests/")
        self.assertEqual(len(listing.data["incoming"]), 1)
        request_id = listing.data["incoming"][0]["id"]

        accept = self.omar.post(f"/api/contacts/requests/{request_id}/respond/", {"action": "accept"}, format="json")
        self.assertEqual(accept.status_code, 200)

        contacts_aya = self.aya.get("/api/contacts/")
        contacts_omar = self.omar.get("/api/contacts/")
        self.assertEqual(len(contacts_aya.data), 1)
        self.assertEqual(len(contacts_omar.data), 1)

    def test_cannot_request_yourself(self):
        response = self.aya.post("/api/contacts/requests/send/", {"username": "aya"}, format="json")
        self.assertEqual(response.status_code, 400)

    def test_unknown_user_request(self):
        response = self.aya.post("/api/contacts/requests/send/", {"username": "ghost"}, format="json")
        self.assertEqual(response.status_code, 404)

    def test_reject_request(self):
        self.aya.post("/api/contacts/requests/send/", {"username": "omar"}, format="json")
        listing = self.omar.get("/api/contacts/requests/")
        request_id = listing.data["incoming"][0]["id"]
        reject = self.omar.post(f"/api/contacts/requests/{request_id}/respond/", {"action": "reject"}, format="json")
        self.assertEqual(reject.status_code, 200)
        listing = self.omar.get("/api/contacts/requests/")
        self.assertEqual(len(listing.data["incoming"]), 0)


class BlockingTests(TestCase):
    def setUp(self):
        self.aya = APIClient()
        self.omar = APIClient()
        make_user(self.aya, "aya")
        make_user(self.omar, "omar")
        login(self.aya, "aya")
        login(self.omar, "omar")

    def test_block_and_unblock(self):
        response = self.aya.post("/api/contacts/block/", {"username": "omar"}, format="json")
        self.assertEqual(response.status_code, 200)
        blocked = self.aya.get("/api/contacts/blocked/")
        self.assertEqual(len(blocked.data["results"]), 1)

        self.aya.delete("/api/contacts/block/", {"username": "omar"}, format="json")
        blocked = self.aya.get("/api/contacts/blocked/")
        self.assertEqual(len(blocked.data["results"]), 0)

    def test_blocking_removes_contact_relationship(self):
        self.aya.post("/api/contacts/requests/send/", {"username": "omar"}, format="json")
        listing = self.omar.get("/api/contacts/requests/")
        request_id = listing.data["incoming"][0]["id"]
        self.omar.post(f"/api/contacts/requests/{request_id}/respond/", {"action": "accept"}, format="json")
        self.assertEqual(len(self.aya.get("/api/contacts/").data), 1)

        self.aya.post("/api/contacts/block/", {"username": "omar"}, format="json")
        self.assertEqual(len(self.aya.get("/api/contacts/").data), 0)

    def test_blocked_user_cannot_send_request(self):
        self.aya.post("/api/contacts/block/", {"username": "omar"}, format="json")
        response = self.omar.post("/api/contacts/requests/send/", {"username": "aya"}, format="json")
        self.assertEqual(response.status_code, 403)

    def test_blocked_user_hidden_from_search(self):
        self.aya.post("/api/contacts/block/", {"username": "omar"}, format="json")
        response = self.omar.get("/api/contacts/search/?q=aya")
        self.assertEqual(len(response.data["results"]), 0)
