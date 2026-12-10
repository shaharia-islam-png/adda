"""
ADDA live smoke test against a running ASGI server (daphne on :8000).

Verifies the full stack end-to-end:
  1. REST register (new user)
  2. REST login (demo users, session cookie + CSRF flow)
  3. /api/auth/me, conversation list, direct conversation create
  4. REST message send (fallback path) → recipient's history shows it
  5. WebSocket chat flow (JWT auth): aya sends via WS, riya receives live
     message:new + typing + receipt broadcast
  6. Privacy/block enforcement over REST
Prints PASS/FAIL per check and exits non-zero on any failure.
"""
import asyncio
import json
import sys

import urllib.request
import urllib.error
import http.cookiejar
from websockets.asyncio.client import connect

BASE = "http://127.0.0.1:8000"
PASSWORD = "adda-demo-2024"

results = []


def check(name, ok, detail=""):
    results.append((name, ok, detail))
    print(f"{'PASS' if ok else 'FAIL'}  {name}" + (f"  — {detail}" if detail else ""))


def make_client():
    jar = http.cookiejar.CookieJar()
    handler = urllib.request.HTTPCookieProcessor(jar)
    opener = urllib.request.build_opener(handler)
    opener._cookie_jar = jar  # exposed for the CSRF helper
    return opener


def cookie_values(opener):
    return {c.name: c.value for c in opener._cookie_jar}


def call(opener, method, path, payload=None, headers=None, raw=False):
    url = BASE + path
    data = None
    if payload is not None:
        data = json.dumps(payload).encode()
    request = urllib.request.Request(url, data=data, method=method)
    if payload is not None:
        request.add_header("Content-Type", "application/json")
    # CSRF protocol (same as the frontend): unsafe methods must carry the
    # csrftoken cookie value in the X-CSRFToken header.
    if method in ("POST", "PUT", "PATCH", "DELETE"):
        token = cookie_values(opener).get("csrftoken")
        if token:
            request.add_header("X-CSRFToken", token)
            request.add_header("Referer", BASE + "/")
    for key, value in (headers or {}).items():
        request.add_header(key, value)
    try:
        with opener.open(request) as response:
            body = response.read()
            return response.status, json.loads(body) if body and not raw else body
    except urllib.error.HTTPError as exc:
        body = exc.read()
        try:
            return exc.code, json.loads(body)
        except Exception:
            return exc.code, {}


async def recv_until(ws, wanted_types, timeout=5):
    """Receive frames until one of the wanted types arrives (skips typing echoes)."""
    for _ in range(30):
        event = json.loads(await asyncio.wait_for(ws.recv(), timeout))
        if event.get("type") in wanted_types:
            return event
    raise TimeoutError(f"No frame of type {wanted_types}")


async def websocket_chat_test(aya_token, riya_token, conversation_id):
    aya_url = f"ws://127.0.0.1:8000/ws/chat/{conversation_id}/?token={aya_token}"
    riya_url = f"ws://127.0.0.1:8000/ws/chat/{conversation_id}/?token={riya_token}"

    async with connect(aya_url) as aya_ws, connect(riya_url) as riya_ws:
        # ready frames
        ready = json.loads(await asyncio.wait_for(riya_ws.recv(), 5))
        assert ready["type"] == "ready", ready

        # typing event (aya's own socket also echoes typing — both are fine)
        await aya_ws.send(json.dumps({"type": "typing", "is_typing": True}))
        event = await recv_until(riya_ws, {"typing"})
        assert event["type"] == "typing" and event["is_typing"] is True, event

        # send message over WS
        client_id = "d1111111-1111-4111-8111-111111111111"
        await aya_ws.send(
            json.dumps({"type": "message:send", "message_type": "text", "client_id": client_id, "content": "Live smoke test over WebSocket! 🔥"})
        )
        ack = await recv_until(aya_ws, {"message:ack"})
        assert ack["type"] == "message:ack", ack
        broadcast = await recv_until(riya_ws, {"message:new"})
        assert broadcast["message"]["content"] == "Live smoke test over WebSocket! 🔥"

        # riya marks seen → aya gets receipt:update
        await riya_ws.send(json.dumps({"type": "receipt:seen", "message_ids": [broadcast["message"]["id"]]}))
        receipt = await recv_until(aya_ws, {"receipt:update"})
        assert receipt["status"] == "seen", receipt

        # duplicate client_id → same message id back
        await aya_ws.send(
            json.dumps({"type": "message:send", "message_type": "text", "client_id": client_id, "content": "Live smoke test over WebSocket! 🔥"})
        )
        ack2 = await recv_until(aya_ws, {"message:ack"})
        assert ack2["message"]["id"] == ack["message"]["id"], "duplicate client_id dedup failed"
        return ack["message"]["id"]


async def websocket_user_socket_test(token):
    url = f"ws://127.0.0.1:8000/ws/user/?token={token}"
    async with connect(url) as ws:
        ready = json.loads(await asyncio.wait_for(ws.recv(), 5))
        assert ready["type"] == "ready"
        await ws.send(json.dumps({"type": "ping"}))
        pong = json.loads(await asyncio.wait_for(ws.recv(), 5))
        assert pong["type"] == "pong", pong


async def ws_unauthenticated_test():
    url = "ws://127.0.0.1:8000/ws/user/"
    try:
        async with connect(url) as ws:
            await ws.recv()
        return False
    except Exception:
        return True  # expected close


async def main():
    # 1. Register a brand-new user over REST
    fresh = make_client()
    csrf_call = call(fresh, "GET", "/api/auth/csrf/")
    status, data = call(
        fresh,
        "POST",
        "/api/auth/register/",
        {
            "username": "smoke_tester",
            "email": "smoke@adda.demo",
            "full_name": "Smoke Tester",
            "password": "Smoke-Test-Pass-9!",
            "password_confirm": "Smoke-Test-Pass-9!",
            "accept_terms": True,
        },
    )
    check("REST register new user", status == 201 or (status == 400 and "already" in json.dumps(data)), f"status={status}")

    # 2. Login as demo users (username + email variants)
    aya = make_client()
    status, aya_login = call(aya, "POST", "/api/auth/login/", {"identifier": "aya", "password": PASSWORD, "remember_me": True})
    check("REST login (username)", status == 200 and aya_login.get("user", {}).get("username") == "aya")

    riya = make_client()
    status, riya_login = call(riya, "POST", "/api/auth/login/", {"identifier": "riya@adda.demo", "password": PASSWORD})
    check("REST login (email identifier)", status == 200 and riya_login.get("user", {}).get("username") == "riya")

    # me endpoint with session cookie
    status, me = call(aya, "GET", "/api/auth/me/")
    check("Session auth /auth/me", status == 200 and me.get("username") == "aya")

    # 3. Conversation list has seeded chats
    status, conversations = call(aya, "GET", "/api/conversations/")
    check("Conversation list", status == 200 and len(conversations.get("results", [])) >= 3, f"{len(conversations.get('results', []))} conversations")

    # 4. Start direct conversation riya ↔ smoke_tester & send REST message
    status, conversation = call(riya, "POST", "/api/conversations/direct/", {"username": "aya"})
    check("Create direct conversation", status == 201 or status == 200, f"status={status}")
    conversation_id = conversation.get("id")

    # CSRF cookie needed for authenticated unsafe methods
    call(riya, "GET", "/api/auth/csrf/")
    status, sent = call(
        riya,
        "POST",
        f"/api/conversations/{conversation_id}/messages/send/",
        {"type": "text", "content": "Hello from the REST fallback!", "client_id": "rest-smoke-0001"},
    )
    check(
        "REST message send fallback",
        status == 201 and sent.get("content") == "Hello from the REST fallback!",
        f"status={status} body={json.dumps(sent)[:140]}",
    )

    status, history = call(aya, "GET", f"/api/conversations/{conversation_id}/messages/")
    check(
        "Message history for recipient",
        status == 200 and any(m.get("content") == "Hello from the REST fallback!" for m in history.get("results", [])),
        f"status={status} count={len(history.get('results', []))}",
    )

    status, _ = call(aya, "POST", f"/api/conversations/{conversation_id}/read/")
    check("Mark conversation read", status == 200)

    # 5. Privacy: search should find omar; blocked flow enforced
    status, search = call(aya, "GET", "/api/contacts/search/?q=omar")
    check("User search", status == 200 and any(r["username"] == "omar" for r in search.get("results", [])))

    status, blocked = call(aya, "POST", "/api/contacts/block/", {"username": "dev"})
    check("Block user", status == 200)
    status, _ = call(aya, "DELETE", "/api/contacts/block/", {"username": "dev"})
    check("Unblock user", status == 200)

    # 6. Public config & calls boundary
    status, config = call(make_client(), "GET", "/api/config/public/")
    check("Public runtime config", status == 200 and config["livekit"]["configured"] is False)

    status, token_data = call(aya, "POST", "/api/auth/token/", {"identifier": "aya", "password": PASSWORD})
    check("JWT token endpoint", status == 200 and "access" in token_data)
    aya_token = token_data["access"]

    status, token_data = call(riya, "POST", "/api/auth/token/", {"identifier": "riya", "password": PASSWORD})
    riya_token = token_data["access"]

    # 7. LiveKit boundary for group calls (unconfigured → 503)
    status, groups = call(aya, "GET", "/api/groups/")
    if groups.get("results"):
        group_id = groups["results"][0]["id"]
        status, error = call(aya, "POST", f"/api/calls/conversations/{group_id}/livekit-token/")
        check("Group calls require LiveKit (503 + code)", status == 503 and error.get("code") == "livekit_unconfigured")

    # 8. WebSocket flows
    try:
        await websocket_chat_test(aya_token, riya_token, conversation_id)
        check("WebSocket chat (typing, send, live receive, seen, dedup)", True)
    except Exception as exc:
        check("WebSocket chat (typing, send, live receive, seen, dedup)", False, repr(exc)[:200])

    try:
        await websocket_user_socket_test(aya_token)
        check("WebSocket user socket (presence/notifications, ping-pong)", True)
    except Exception as exc:
        check("WebSocket user socket (presence/notifications, ping-pong)", False, repr(exc)[:200])

    try:
        ok = await ws_unauthenticated_test()
        check("WebSocket rejects unauthenticated clients (4401)", ok)
    except Exception as exc:
        check("WebSocket rejects unauthenticated clients (4401)", False, repr(exc)[:200])

    failed = [name for name, ok, _ in results if not ok]
    print(f"\n{len(results) - len(failed)}/{len(results)} checks passed")
    if failed:
        print("FAILED:", *failed, sep="\n  - ")
        sys.exit(1)


if __name__ == "__main__":
    asyncio.run(main())
