/**
 * Redis key schema — one place, so the report, the inspector and the code agree.
 *
 * Per-poll keys share the hash tag `{CODE}`: in a Redis Cluster every key of a
 * poll lands on the same slot, so the atomic Lua vote script stays valid when
 * the data is sharded across several nodes.
 */
export const keys = {
  /** HASH — poll metadata: question, options (JSON), dates, total, admin hash */
  poll: (code: string) => `poll:{${code}}`,
  /** STRING with TTL — exists while the poll is open; Redis closes it by expiring */
  open: (code: string) => `poll:{${code}}:open`,
  /** SORTED SET — member = option index, score = number of votes (live ranking) */
  votes: (code: string) => `poll:{${code}}:votes`,
  /** SET — participant ids that already voted (one vote per person, O(1)) */
  voters: (code: string) => `poll:{${code}}:voters`,
  /** STREAM — append-only activity log of the poll (created, vote, closed) */
  events: (code: string) => `poll:{${code}}:events`,
  /** Pub/Sub channel — pushes every change to connected screens */
  channel: (code: string) => `poll:{${code}}:live`,

  /** SORTED SET — code → creation timestamp (recent polls) */
  recent: "polls:recent",
  /** SORTED SET — code → total votes (most active polls) */
  trending: "polls:trending",
  /** STRING counter with TTL — fixed-window rate limit on poll creation */
  createLimit: (client: string) => `ratelimit:create:${client}`,
} as const;

export type Structure =
  | "HASH"
  | "STRING"
  | "ZSET"
  | "SET"
  | "STREAM"
  | "PUBSUB"
  | "LUA";

/** One Redis command as shown in the inspector. */
export type RedisOp = {
  structure: Structure;
  command: string;
  key: string;
  args?: string;
  result: string;
};
