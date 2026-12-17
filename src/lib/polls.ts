import "server-only";
import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import type { Result } from "ioredis";
import { redis } from "./redis";
import { keys, type RedisOp } from "./keys";
import { CODE_ALPHABET, type CreatePollInput } from "./schemas";

/** Poll data is kept 24 h after closing, then Redis deletes it (TTL). */
const RETENTION_SEC = 24 * 60 * 60;
/** Max polls one client can create per minute (fixed-window limiter). */
const CREATE_LIMIT_PER_MIN = 10;
/** The stream keeps roughly the last 200 events (XADD MAXLEN ~). */
const STREAM_MAXLEN = 200;

export class AppError extends Error {
  constructor(
    public status: number,
    message: string,
    public ops: RedisOp[] = [],
  ) {
    super(message);
  }
}

export type OptionResult = { index: number; label: string; votes: number };

export type ActivityEvent = {
  id: string;
  type: "created" | "vote" | "closed";
  option?: number;
  at: number;
};

export type KeyInfo = {
  key: string;
  structure: RedisOp["structure"];
  size: string;
  ttlSec: number;
};

export type PollSnapshot = {
  code: string;
  question: string;
  options: OptionResult[];
  /** Options sorted by votes, highest first (from the sorted set). */
  ranking: number[];
  total: number;
  createdAt: number;
  closesAt: number;
  open: boolean;
  remainingMs: number;
  events: ActivityEvent[];
  keys: KeyInfo[];
};

function generateCode() {
  let code = "";
  for (let i = 0; i < 5; i++) code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return code;
}

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/* ------------------------------------------------------------------ */
/* Create                                                              */
/* ------------------------------------------------------------------ */

export async function createPoll(input: CreatePollInput, clientId: string) {
  const ops: RedisOp[] = [];

  // 1. Rate limit — STRING counter + EXPIRE (fixed 60 s window).
  const limitKey = keys.createLimit(clientId);
  const [[, count]] = (await redis.multi().incr(limitKey).expire(limitKey, 60, "NX").exec()) as [
    [Error | null, number],
    unknown,
  ];
  ops.push({ structure: "STRING", command: "INCR", key: limitKey, result: String(count) });
  ops.push({ structure: "STRING", command: "EXPIRE", key: limitKey, args: "60 NX", result: "1" });
  if (count > CREATE_LIMIT_PER_MIN) {
    throw new AppError(429, "Trop de sondages créés en une minute. Réessayez dans un instant.", ops);
  }

  // 2. Unique short code.
  let code = generateCode();
  for (let i = 0; i < 10 && (await redis.exists(keys.poll(code))); i++) code = generateCode();

  const now = Date.now();
  const durationSec = input.durationMin * 60;
  const closesAt = now + durationSec * 1000;
  const expireAtSec = Math.ceil(closesAt / 1000) + RETENTION_SEC;
  const adminToken = randomBytes(24).toString("hex");

  // 3. Everything in one MULTI/EXEC transaction: all keys appear together.
  const zaddArgs = input.options.flatMap((_, i) => [0, String(i)]);
  const tx = redis
    .multi()
    .hset(keys.poll(code), {
      question: input.question,
      options: JSON.stringify(input.options),
      createdAt: now,
      closesAt,
      durationSec,
      total: 0,
      adminHash: sha256(adminToken),
    })
    .expireat(keys.poll(code), expireAtSec)
    .set(keys.open(code), "1", "EX", durationSec)
    .zadd(keys.votes(code), ...zaddArgs)
    .expireat(keys.votes(code), expireAtSec)
    .xadd(keys.events(code), "MAXLEN", "~", STREAM_MAXLEN, "*", "type", "created", "at", now)
    .expireat(keys.events(code), expireAtSec)
    .zadd(keys.recent, now, code)
    .zadd(keys.trending, 0, code);
  const res = await tx.exec();
  if (!res || res.some(([err]) => err)) throw new AppError(500, "La création du sondage a échoué.", ops);

  const streamId = String(res[5][1]);
  ops.push(
    { structure: "HASH", command: "HSET", key: keys.poll(code), args: "question options createdAt closesAt …", result: "7" },
    { structure: "STRING", command: "SET", key: keys.open(code), args: `1 EX ${durationSec}`, result: "OK" },
    { structure: "ZSET", command: "ZADD", key: keys.votes(code), args: zaddArgs.join(" "), result: String(input.options.length) },
    { structure: "STREAM", command: "XADD", key: keys.events(code), args: "* type created", result: streamId },
    { structure: "ZSET", command: "ZADD", key: keys.recent, args: `${now} ${code}`, result: "1" },
    { structure: "ZSET", command: "ZADD", key: keys.trending, args: `0 ${code}`, result: "1" },
  );

  return { code, adminToken, ops };
}

/* ------------------------------------------------------------------ */
/* Vote — atomic Lua script                                            */
/* ------------------------------------------------------------------ */

/**
 * Runs inside Redis as one atomic step: no other command can interleave,
 * so two simultaneous clicks from the same person can never both count.
 * KEYS: open, voters, votes, poll hash, events (all share the {CODE} hash tag)
 * ARGV: voterId, optionIndex, optionCount, expireAtSec, now, maxlen
 * Returns: {-1} closed · {-2} bad option · {0} already voted · {1, score, total, streamId}
 */
const VOTE_LUA = `
if redis.call('EXISTS', KEYS[1]) == 0 then return {-1} end
local opt = tonumber(ARGV[2])
if opt == nil or opt < 0 or opt >= tonumber(ARGV[3]) then return {-2} end
local added = redis.call('SADD', KEYS[2], ARGV[1])
if added == 0 then return {0} end
redis.call('EXPIREAT', KEYS[2], ARGV[4])
local score = redis.call('ZINCRBY', KEYS[3], 1, ARGV[2])
local total = redis.call('HINCRBY', KEYS[4], 'total', 1)
local id = redis.call('XADD', KEYS[5], 'MAXLEN', '~', ARGV[6], '*', 'type', 'vote', 'option', ARGV[2], 'at', ARGV[5])
return {1, score, total, id}
`;

redis.defineCommand("castVote", { numberOfKeys: 5, lua: VOTE_LUA });

declare module "ioredis" {
  interface RedisCommander<Context> {
    castVote(
      open: string,
      voters: string,
      votes: string,
      poll: string,
      events: string,
      voterId: string,
      option: number,
      optionCount: number,
      expireAtSec: number,
      now: number,
      maxlen: number,
    ): Result<(number | string)[], Context>;
  }
}

export async function castVote(code: string, voterId: string, option: number) {
  const meta = await redis.hmget(keys.poll(code), "options", "closesAt");
  if (!meta[0]) throw new AppError(404, "Ce sondage n’existe pas ou a expiré.");
  const optionCount = (JSON.parse(meta[0]) as string[]).length;
  const expireAtSec = Math.ceil(Number(meta[1]) / 1000) + RETENTION_SEC;
  const now = Date.now();

  const r = await redis.castVote(
    keys.open(code),
    keys.voters(code),
    keys.votes(code),
    keys.poll(code),
    keys.events(code),
    voterId,
    option,
    optionCount,
    expireAtSec,
    now,
    STREAM_MAXLEN,
  );
  const status = Number(r[0]);
  const ops: RedisOp[] = [
    { structure: "HASH", command: "HMGET", key: keys.poll(code), args: "options closesAt", result: `${optionCount} options` },
    {
      structure: "LUA",
      command: "EVALSHA",
      key: "castVote",
      args: "(5 clés, exécution atomique)",
      result: status === 1 ? `{1, ${r[1]}, ${r[2]}, …}` : `{${status}}`,
    },
    { structure: "STRING", command: "EXISTS", key: keys.open(code), result: status === -1 ? "0" : "1" },
  ];
  if (status === -1) throw new AppError(409, "Le vote est clos pour ce sondage.", ops);
  if (status === -2) throw new AppError(400, "Option inconnue.", ops);
  ops.push({ structure: "SET", command: "SADD", key: keys.voters(code), args: shortId(voterId), result: status === 0 ? "0" : "1" });
  if (status === 0) throw new AppError(409, "Vous avez déjà voté à ce sondage.", ops);

  ops.push(
    { structure: "ZSET", command: "ZINCRBY", key: keys.votes(code), args: `1 ${option}`, result: String(r[1]) },
    { structure: "HASH", command: "HINCRBY", key: keys.poll(code), args: "total 1", result: String(r[2]) },
    { structure: "STREAM", command: "XADD", key: keys.events(code), args: `* type vote option ${option}`, result: String(r[3]) },
  );

  // Global ranking lives outside the poll's hash slot, so it is updated after the script.
  const trending = await redis.zincrby(keys.trending, 1, code);
  ops.push({ structure: "ZSET", command: "ZINCRBY", key: keys.trending, args: `1 ${code}`, result: trending });

  return { ops };
}

/* ------------------------------------------------------------------ */
/* Close (presenter only)                                              */
/* ------------------------------------------------------------------ */

export async function verifyAdmin(code: string, token: string | undefined) {
  if (!token) return false;
  const stored = await redis.hget(keys.poll(code), "adminHash");
  if (!stored) return false;
  const a = Buffer.from(stored, "hex");
  const b = Buffer.from(sha256(token), "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function closePoll(code: string) {
  const now = Date.now();
  const res = await redis
    .multi()
    .del(keys.open(code))
    .hset(keys.poll(code), "closesAt", now)
    .xadd(keys.events(code), "MAXLEN", "~", STREAM_MAXLEN, "*", "type", "closed", "at", now)
    .exec();
  const ops: RedisOp[] = [
    { structure: "STRING", command: "DEL", key: keys.open(code), result: String(res?.[0][1]) },
    { structure: "HASH", command: "HSET", key: keys.poll(code), args: `closesAt ${now}`, result: "0" },
    { structure: "STREAM", command: "XADD", key: keys.events(code), args: "* type closed", result: String(res?.[2][1]) },
  ];
  return { ops };
}

/* ------------------------------------------------------------------ */
/* Read                                                                */
/* ------------------------------------------------------------------ */

function parseEvents(raw: [string, string[]][]): ActivityEvent[] {
  return raw.map(([id, fields]) => {
    const f: Record<string, string> = {};
    for (let i = 0; i < fields.length; i += 2) f[fields[i]] = fields[i + 1];
    return {
      id,
      type: f.type as ActivityEvent["type"],
      option: f.option !== undefined ? Number(f.option) : undefined,
      at: Number(f.at ?? id.split("-")[0]),
    };
  });
}

export async function getSnapshot(code: string): Promise<PollSnapshot | null> {
  const res = await redis
    .pipeline()
    .hgetall(keys.poll(code)) // 0
    .zrevrange(keys.votes(code), 0, -1, "WITHSCORES") // 1 — ranking straight from the sorted set
    .pttl(keys.open(code)) // 2
    .xrevrange(keys.events(code), "+", "-", "COUNT", 12) // 3
    .scard(keys.voters(code)) // 4
    .ttl(keys.poll(code)) // 5
    .ttl(keys.votes(code)) // 6
    .ttl(keys.voters(code)) // 7
    .ttl(keys.events(code)) // 8
    .xlen(keys.events(code)) // 9
    .zcard(keys.votes(code)) // 10
    .hlen(keys.poll(code)) // 11
    .exec();
  if (!res) return null;
  const hash = res[0][1] as Record<string, string>;
  if (!hash || !hash.question) return null;

  const labels = JSON.parse(hash.options) as string[];
  const flat = res[1][1] as string[];
  const counts = new Map<number, number>();
  const ranking: number[] = [];
  for (let i = 0; i < flat.length; i += 2) {
    const idx = Number(flat[i]);
    ranking.push(idx);
    counts.set(idx, Number(flat[i + 1]));
  }
  // ZREVRANGE orders ties by member name descending; keep the author's order for ties.
  ranking.sort((a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0) || a - b);
  const pttl = res[2][1] as number;
  const n = (i: number) => res[i][1] as number;

  return {
    code,
    question: hash.question,
    options: labels.map((label, index) => ({ index, label, votes: counts.get(index) ?? 0 })),
    ranking,
    total: Number(hash.total ?? 0),
    createdAt: Number(hash.createdAt),
    closesAt: Number(hash.closesAt),
    open: pttl > 0,
    remainingMs: Math.max(0, pttl),
    events: parseEvents(res[3][1] as [string, string[]][]),
    keys: [
      { key: keys.poll(code), structure: "HASH", size: `${n(11)} champs`, ttlSec: n(5) },
      { key: keys.open(code), structure: "STRING", size: pttl > 0 ? "1" : "—", ttlSec: pttl > 0 ? Math.ceil(pttl / 1000) : -2 },
      { key: keys.votes(code), structure: "ZSET", size: `${n(10)} membres`, ttlSec: n(6) },
      { key: keys.voters(code), structure: "SET", size: `${n(4)} membres`, ttlSec: n(7) },
      { key: keys.events(code), structure: "STREAM", size: `${n(9)} entrées`, ttlSec: n(8) },
    ],
  };
}

/** The reads getSnapshot just ran, with their real results, for the inspector. */
export function snapshotReadOps(s: PollSnapshot): RedisOp[] {
  const size = (k: RedisOp["structure"]) => s.keys.find((x) => x.structure === k)?.size ?? "";
  const top = s.ranking
    .slice(0, 2)
    .map((i) => `${i} ${s.options[i]?.votes ?? 0}`)
    .join(" ");
  return [
    { structure: "HASH", command: "HGETALL", key: keys.poll(s.code), result: size("HASH") },
    {
      structure: "ZSET",
      command: "ZREVRANGE",
      key: keys.votes(s.code),
      args: "0 -1 WITHSCORES",
      result: s.ranking.length > 2 ? `${top} …` : top,
    },
    { structure: "STRING", command: "PTTL", key: keys.open(s.code), result: s.open ? String(s.remainingMs) : "-2" },
    { structure: "SET", command: "SCARD", key: keys.voters(s.code), result: size("SET").split(" ")[0] },
    {
      structure: "STREAM",
      command: "XREVRANGE",
      key: keys.events(s.code),
      args: "+ - COUNT 12",
      result: `${s.events.length} entrées`,
    },
  ];
}

export async function hasVoted(code: string, voterId: string | undefined) {
  if (!voterId) return false;
  return (await redis.sismember(keys.voters(code), voterId)) === 1;
}

export type PollSummary = {
  code: string;
  question: string;
  total: number;
  open: boolean;
  closesAt: number;
};

/** Most active polls first (polls:trending), stale codes pruned lazily. */
export async function listPolls(limit = 8): Promise<PollSummary[]> {
  const cutoff = Date.now() - (RETENTION_SEC + 3600) * 1000;
  const stale = await redis.zrangebyscore(keys.recent, "-inf", cutoff);
  if (stale.length) {
    await redis.multi().zrem(keys.recent, ...stale).zrem(keys.trending, ...stale).exec();
  }
  const codes = await redis.zrevrange(keys.trending, 0, limit * 2);
  if (!codes.length) return [];
  const p = redis.pipeline();
  for (const c of codes) p.hmget(keys.poll(c), "question", "total", "closesAt").exists(keys.open(c));
  const res = (await p.exec()) ?? [];
  const out: PollSummary[] = [];
  codes.forEach((code, i) => {
    const [q, total, closesAt] = res[i * 2][1] as (string | null)[];
    if (!q) return;
    out.push({ code, question: q, total: Number(total), open: res[i * 2 + 1][1] === 1, closesAt: Number(closesAt) });
  });
  return out.sort((a, b) => Number(b.open) - Number(a.open) || b.total - a.total).slice(0, limit);
}

export function shortId(id: string) {
  return id.slice(0, 8);
}
