import { errorResponse, parseCode } from "@/lib/api";
import { keys } from "@/lib/keys";
import type { LiveMessage } from "@/lib/live";
import { AppError, getSnapshot, snapshotReadOps } from "@/lib/polls";
import { createSubscriber } from "@/lib/redis";

/**
 * GET /api/polls/:code/stream — Server-Sent Events.
 * Each open screen gets its own Redis SUBSCRIBE connection; every PUBLISH
 * on poll:{CODE}:live is forwarded as one SSE `message`.
 */
export async function GET(req: Request, ctx: RouteContext<"/api/polls/[code]/stream">) {
  let code: string;
  let initial;
  try {
    code = parseCode((await ctx.params).code);
    initial = await getSnapshot(code);
    if (!initial) throw new AppError(404, "Ce sondage n’existe pas ou a expiré.");
  } catch (err) {
    return errorResponse(err);
  }

  const channel = keys.channel(code);
  const sub = createSubscriber();
  const encoder = new TextEncoder();
  let heartbeat: ReturnType<typeof setInterval> | undefined;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (data: string) => {
        try {
          controller.enqueue(encoder.encode(`data: ${data}\n\n`));
        } catch {
          /* stream already closed */
        }
      };
      const first: LiveMessage = {
        type: "snapshot",
        snapshot: initial,
        ops: [...snapshotReadOps(initial), { structure: "PUBSUB", command: "SUBSCRIBE", key: channel, result: "1" }],
        at: Date.now(),
      };
      controller.enqueue(encoder.encode("retry: 2000\n\n"));
      send(JSON.stringify(first));

      sub.on("message", (_ch, message) => send(message));
      try {
        await sub.subscribe(channel);
      } catch {
        // Redis went away: end the stream, EventSource will reconnect (retry: 2000).
        cleanup();
        controller.close();
        return;
      }
      heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(": ping\n\n"));
        } catch {
          /* closed */
        }
      }, 15000);
    },
    cancel() {
      cleanup();
    },
  });

  function cleanup() {
    if (heartbeat) clearInterval(heartbeat);
    sub.unsubscribe().catch(() => {});
    sub.quit().catch(() => sub.disconnect());
  }
  req.signal.addEventListener("abort", cleanup, { once: true });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
