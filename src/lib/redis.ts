import "server-only";
import Redis from "ioredis";

/**
 * One shared command connection per server process.
 * In dev, Next.js hot-reloads modules, so the client is cached on globalThis
 * to avoid opening a new TCP connection on every edit.
 */
const globalForRedis = globalThis as unknown as { redisV2?: Redis };

function createClient() {
  const url = process.env.REDIS_URL ?? "redis://localhost:6379";
  const client = new Redis(url, {
    lazyConnect: true, // connect on first command, not at import (keeps `next build` quiet)
    connectTimeout: 2000,
    maxRetriesPerRequest: 1, // fail fast: API routes answer 503 instead of hanging
    retryStrategy: (times) => Math.min(times * 250, 2000),
  });
  let lastLog = 0;
  client.on("error", (err: NodeJS.ErrnoException) => {
    // Throttled: a stopped Redis would otherwise log on every retry.
    if (Date.now() - lastLog < 10_000) return;
    lastLog = Date.now();
    console.error(`[redis] ${err.code ?? ""} ${err.message || "connexion impossible"} (${url})`.trim());
  });
  return client;
}

export const redis = globalForRedis.redisV2 ?? createClient();
if (process.env.NODE_ENV !== "production") globalForRedis.redisV2 = redis;

/**
 * Pub/Sub needs a dedicated connection: a subscribed client cannot run
 * other commands. Each SSE stream gets its own subscriber.
 */
export function createSubscriber() {
  // SUBSCRIBE may be sent before the TCP handshake ends: it must be queued, not rejected.
  const sub = redis.duplicate({ lazyConnect: false, enableOfflineQueue: true, maxRetriesPerRequest: null });
  // Without a listener ioredis prints "Unhandled error event" on every retry.
  sub.on("error", () => {});
  return sub;
}
