import "server-only";
import { redis } from "./redis";
import { keys, type RedisOp } from "./keys";
import { getSnapshot, type PollSnapshot } from "./polls";

export type LiveMessage = {
  type: "created" | "vote" | "closed" | "snapshot";
  snapshot: PollSnapshot;
  /** Commands the triggering request ran, shown in every screen's inspector. */
  ops: RedisOp[];
  at: number;
};

/** Reads the fresh state once and pushes it to every subscribed screen. */
export async function broadcast(code: string, type: LiveMessage["type"], ops: RedisOp[]) {
  const snapshot = await getSnapshot(code);
  if (!snapshot) return { snapshot: null, ops };
  const channel = keys.channel(code);
  const publishOp: RedisOp = { structure: "PUBSUB", command: "PUBLISH", key: channel, args: `{type:"${type}", …}`, result: "…" };
  const allOps = [...ops, publishOp];
  const message: LiveMessage = { type, snapshot, ops: allOps, at: Date.now() };
  const receivers = await redis.publish(channel, JSON.stringify(message));
  publishOp.result = `${receivers} écran(s)`;
  return { snapshot, ops: allOps };
}
