"""
Real-time presence tracking.

The in-memory backend works for single-process development. Production
(multiple Daphne workers) must set PRESENCE_BACKEND=redis so all workers
share one presence set.
"""
from __future__ import annotations

import asyncio

from django.conf import settings


class InMemoryPresence:
    def __init__(self):
        self._conns: dict[int, set[str]] = {}
        self._lock = asyncio.Lock()

    async def connect(self, user_id: int, channel: str) -> bool:
        """Returns True if this is the user's first live connection."""
        async with self._lock:
            channels = self._conns.setdefault(user_id, set())
            was_empty = len(channels) == 0
            channels.add(channel)
            return was_empty

    async def disconnect(self, user_id: int, channel: str) -> bool:
        """Returns True if the user's last live connection just ended."""
        async with self._lock:
            channels = self._conns.get(user_id)
            if not channels:
                return False
            channels.discard(channel)
            if not channels:
                del self._conns[user_id]
                return True
            return False

    async def is_online(self, user_id: int) -> bool:
        return bool(self._conns.get(user_id))

    async def online_among(self, user_ids) -> list[int]:
        return [uid for uid in user_ids if self._conns.get(uid)]


class RedisPresence:
    KEY = "adda:presence"

    def __init__(self, url: str):
        import redis.asyncio as aioredis

        self._redis = aioredis.from_url(url, decode_responses=True)

    async def connect(self, user_id: int, channel: str) -> bool:
        pipe = self._redis.pipeline()
        pipe.scard(f"{self.KEY}:{user_id}")
        pipe.sadd(f"{self.KEY}:{user_id}", channel)
        results = await pipe.execute()
        return results[0] == 0

    async def disconnect(self, user_id: int, channel: str) -> bool:
        pipe = self._redis.pipeline()
        pipe.srem(f"{self.KEY}:{user_id}", channel)
        pipe.scard(f"{self.KEY}:{user_id}")
        _, remaining = await pipe.execute()
        return remaining == 0

    async def is_online(self, user_id: int) -> bool:
        return (await self._redis.scard(f"{self.KEY}:{user_id}")) > 0

    async def online_among(self, user_ids) -> list[int]:
        if not user_ids:
            return []
        pipe = self._redis.pipeline()
        for uid in user_ids:
            pipe.scard(f"{self.KEY}:{uid}")
        results = await pipe.execute()
        return [uid for uid, count in zip(user_ids, results) if count > 0]


def get_presence():
    if settings.PRESENCE_BACKEND == "redis" and settings.REDIS_URL:
        return RedisPresence(settings.REDIS_URL)
    return InMemoryPresence()


presence = get_presence()
