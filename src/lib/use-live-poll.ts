"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RedisOp } from "./keys";
import type { LiveMessage } from "./live";
import type { PollSnapshot } from "./polls";

export type OpBatch = { id: string; type: LiveMessage["type"] | "local"; at: number; ops: RedisOp[] };
export type LiveStatus = "connecting" | "live" | "reconnecting" | "error";

type State = { snapshot: PollSnapshot; receivedAt: number };

/**
 * Subscribes to /api/polls/:code/stream (SSE backed by Redis Pub/Sub) and keeps
 * the latest snapshot plus a short history of Redis command batches.
 */
export function useLivePoll(code: string, initial: PollSnapshot) {
  const [state, setState] = useState<State>(() => ({ snapshot: initial, receivedAt: Date.now() }));
  const [batches, setBatches] = useState<OpBatch[]>([]);
  const [status, setStatus] = useState<LiveStatus>("connecting");
  const seq = useRef(0);

  const setSnapshot = useCallback((snapshot: PollSnapshot) => {
    setState({ snapshot, receivedAt: Date.now() });
  }, []);

  const pushOps = useCallback((type: OpBatch["type"], ops: RedisOp[], at = Date.now()) => {
    if (!ops.length) return;
    seq.current += 1;
    const id = `${at}-${seq.current}`;
    setBatches((prev) => [{ id, type, at, ops }, ...prev].slice(0, 12));
  }, []);

  useEffect(() => {
    const es = new EventSource(`/api/polls/${code}/stream`);
    es.onopen = () => setStatus("live");
    es.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data) as LiveMessage;
        setSnapshot(msg.snapshot);
        pushOps(msg.type, msg.ops, msg.at);
        setStatus("live");
      } catch {
        /* ignore malformed frame */
      }
    };
    es.onerror = () => setStatus(es.readyState === EventSource.CLOSED ? "error" : "reconnecting");
    return () => es.close();
  }, [code, pushOps, setSnapshot]);

  return { snapshot: state.snapshot, receivedAt: state.receivedAt, setSnapshot, batches, pushOps, status };
}

/** A clock that ticks while `active` is true. */
export function useNow(active: boolean, intervalMs = 250) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [active, intervalMs]);
  return now;
}

/** Milliseconds left before Redis expires the poll's `open` key. */
export function useRemaining(snapshot: PollSnapshot, receivedAt: number) {
  const now = useNow(snapshot.open);
  if (!snapshot.open) return 0;
  return Math.max(0, receivedAt + snapshot.remainingMs - Math.max(now, receivedAt));
}

export function formatRemaining(ms: number) {
  const s = Math.ceil(ms / 1000);
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}
