"""
WebSocket consumer tests using Channels' WebsocketCommunicator.

Uses TransactionTestCase because consumers access the DB from worker threads
(Django TestCase wraps everything in a transaction that threads cannot see).
Auth uses the JWT query-param flow, which is also what future native clients use.
"""
from __future__ import annotations

import asyncio

from channels.testing import WebsocketCommunicator
from django.contrib.auth import get_user_model
from django.test import TransactionTestCase
from rest_framework_simplejwt.tokens import RefreshToken

from apps.conversations.services import get_or_create_direct_conversation

User = get_user_model()
PASSWORD = "Sup3r-Secret-Pass!"

from config.asgi import application


async def connect_user(user, conversation_id=None, expect_close=None):
    token = str(RefreshToken.for_user(user).access_token)
    path = (
        f"/ws/chat/{conversation_id}/?token={token}"
        if conversation_id
        else f"/ws/user/?token={token}"
    )
    communicator = WebsocketCommunicator(application, path)
    connected, close_code = await communicator.connect()
    return communicator, connected, close_code


class ChatConsumerTests(TransactionTestCase):
    async def _run_flow(self):
        aya = await database_create_user("aya")
        omar = await database_create_user("omar")
        conversation = await database_to_sync(get_or_create_direct_conversation)(aya, omar)

        aya_ws, connected_aya, code_aya = await connect_user(aya, conversation.pk)
        self.assertTrue(connected_aya)
        ready = await aya_ws.receive_json_from(timeout=5)
        self.assertEqual(ready["type"], "ready")

        omar_ws, connected_omar, code_omar = await connect_user(omar, conversation.pk)
        self.assertTrue(connected_omar)
        await omar_ws.receive_json_from(timeout=5)  # ready

        # 1. Aya sends a message; both connections see it, Aya gets an ack first.
        await aya_ws.send_json_to(
            {"type": "message:send", "client_id": "d1111111-1111-4111-8111-111111111111", "content": "Hello from ADDA WS"}
        )
        ack = await aya_ws.receive_json_from(timeout=5)
        self.assertEqual(ack["type"], "message:ack")
        self.assertEqual(ack["message"]["content"], "Hello from ADDA WS")
        message_id = ack["message"]["id"]

        event = await omar_ws.receive_json_from(timeout=5)
        self.assertEqual(event["type"], "message:new")
        self.assertEqual(event["message"]["id"], message_id)
        # Sender's own connection also receives the group broadcast (dedup by id)
        echo = await aya_ws.receive_json_from(timeout=5)
        self.assertEqual(echo["type"], "message:new")

        # 2. Omar marks seen → receipt:update reaches Aya.
        await omar_ws.send_json_to({"type": "receipt:seen", "message_ids": [message_id]})
        receipt = await aya_ws.receive_json_from(timeout=5)
        while receipt["type"] != "receipt:update":
            receipt = await aya_ws.receive_json_from(timeout=5)
        self.assertEqual(receipt["status"], "seen")
        self.assertEqual(receipt["user_id"], omar.pk)

        # 3. Typing indicator reaches the other side only.
        await aya_ws.send_json_to({"type": "typing", "is_typing": True})
        typing = await omar_ws.receive_json_from(timeout=5)
        self.assertEqual(typing["type"], "typing")
        self.assertEqual(typing["user_id"], aya.pk)

        # 4. Reaction from Omar updates the message for both.
        await omar_ws.send_json_to({"type": "reaction:add", "message_id": message_id, "emoji": "🔥"})
        updates = []
        for _ in range(2):
            update = await aya_ws.receive_json_from(timeout=5)
            updates.append(update["type"])
        self.assertIn("message:updated", updates)

        # 5. Duplicate client_id does not create a second message.
        await aya_ws.send_json_to(
            {"type": "message:send", "client_id": "d1111111-1111-4111-8111-111111111111", "content": "Hello from ADDA WS"}
        )
        ack2 = await aya_ws.receive_json_from(timeout=5)
        self.assertEqual(ack2["type"], "message:ack")
        self.assertEqual(ack2["message"]["id"], message_id)

        await aya_ws.disconnect()
        await omar_ws.disconnect()

    def test_full_chat_flow(self):
        asyncio.run(self._run_flow())

    async def _run_unauthorized(self):
        # No token, no session → closed with 4401.
        communicator = WebsocketCommunicator(application, f"/ws/chat/00000000-0000-4000-8000-000000000000/")
        connected, close_code = await communicator.connect()
        self.assertFalse(connected)
        self.assertEqual(close_code, 4401)

    def test_unauthenticated_websocket_rejected(self):
        asyncio.run(self._run_unauthorized())

    async def _run_non_member(self):
        aya = await database_create_user("aya2")
        omar = await database_create_user("omar2")
        sara = await database_create_user("sara2")
        conversation = await database_to_sync(get_or_create_direct_conversation)(aya, omar)
        sara_ws, connected, close_code = await connect_user(sara, conversation.pk)
        self.assertFalse(connected)
        self.assertEqual(close_code, 4403)

    def test_non_member_rejected(self):
        asyncio.run(self._run_non_member())


async def database_create_user(username):
    from django.db import transaction

    def _create():
        return User.objects.create_user(
            username=username,
            email=f"{username}@example.com",
            password=PASSWORD,
            full_name=username.title(),
        )

    from channels.db import database_sync_to_async

    return await database_sync_to_async(_create)()


def database_to_sync(fn):
    from channels.db import database_sync_to_async

    return database_sync_to_async(fn)


class UserConsumerTests(TransactionTestCase):
    async def _run_presence(self):
        aya = await database_create_user("aya3")
        omar = await database_create_user("omar3")

        # Make them contacts so presence is privacy-visible.
        def _make_contacts():
            from apps.contacts.models import Contact

            Contact.objects.get_or_create(user=aya, contact=omar)
            Contact.objects.get_or_create(user=omar, contact=aya)

        from channels.db import database_sync_to_async

        await database_sync_to_async(_make_contacts)()

        aya_ws, connected, _ = await connect_user(aya)
        self.assertTrue(connected)
        await aya_ws.receive_json_from(timeout=5)  # ready

        omar_ws, connected, _ = await connect_user(omar)
        self.assertTrue(connected)
        await omar_ws.receive_json_from(timeout=5)  # ready

        # Aya (connected first) should receive Omar's presence:online.
        presence = await aya_ws.receive_json_from(timeout=5)
        while presence["type"] != "presence:update":
            presence = await aya_ws.receive_json_from(timeout=5)
        self.assertEqual(presence["user_id"], omar.pk)
        self.assertTrue(presence["is_online"])

        # Ping/pong keepalive still works on the user socket.
        await aya_ws.send_json_to({"type": "ping"})
        pong = await aya_ws.receive_json_from(timeout=5)
        self.assertEqual(pong["type"], "pong")

        await aya_ws.disconnect()
        await omar_ws.disconnect()

    def test_presence_broadcast(self):
        asyncio.run(self._run_presence())
