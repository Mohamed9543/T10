"use client";

import { Lock, Radio } from "lucide-react";
import { useEffect, useState } from "react";
import type { RedisOp } from "@/lib/keys";
import type { PollSnapshot } from "@/lib/polls";
import { formatRemaining, useLivePoll, useRemaining } from "@/lib/use-live-poll";
import { RedisInspector } from "./redis-inspector";
import { TileResults } from "./tile-results";
import { TopBar } from "./top-bar";

type Props = {
  initial: PollSnapshot;
  isAdmin: boolean;
  joinUrl: string;
  joinHost: string;
  qrSvg: string;
};

export function LiveView({ initial, isAdmin, joinUrl, joinHost, qrSvg }: Props) {
  const { snapshot: s, receivedAt, setSnapshot, batches, pushOps, status } = useLivePoll(initial.code, initial);
  const remaining = useRemaining(s, receivedAt);
  const [closing, setClosing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Commands from creating the poll were run before this screen subscribed: replay them once.
  useEffect(() => {
    const k = `alm_ops_${initial.code}`;
    const raw = sessionStorage.getItem(k);
    if (raw) {
      sessionStorage.removeItem(k);
      try {
        pushOps("created", JSON.parse(raw) as RedisOp[], initial.createdAt);
      } catch {
        /* ignore */
      }
    }
  }, [initial.code, initial.createdAt, pushOps]);

  // When the TTL runs out Redis has already closed the vote: fetch the final state.
  const open = s.open && remaining > 0;
  useEffect(() => {
    if (s.open && remaining === 0) {
      const t = setTimeout(async () => {
        const r = await fetch(`/api/polls/${s.code}`, { cache: "no-store" });
        if (r.ok) setSnapshot((await r.json()).snapshot);
      }, 600);
      return () => clearTimeout(t);
    }
  }, [s.open, s.code, remaining, setSnapshot]);

  async function close() {
    setClosing(true);
    setError(null);
    try {
      const r = await fetch(`/api/polls/${s.code}/close`, { method: "POST" });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Impossible de clore le sondage.");
    } finally {
      setClosing(false);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col lg:h-dvh">
      <TopBar>
        <div className="ml-auto flex min-w-0 items-center gap-5">
          <div className="hidden text-right leading-tight md:block">
            <div className="text-sm text-on-cobalt-2">Rejoindre sur</div>
            <div className="text-base font-semibold">{joinHost}</div>
          </div>
          <div className="flex items-baseline gap-3">
            <span className="hidden text-sm text-on-cobalt-2 sm:inline">code</span>
            <span className="font-extrabold tracking-[0.08em] tabular text-[2.5rem] leading-none sm:text-[3.25rem]">
              {s.code}
            </span>
          </div>
        </div>
      </TopBar>

      <div className="mx-auto grid w-full max-w-[1440px] min-h-0 flex-1 lg:grid-cols-[minmax(0,1fr)_400px]">
        <main className="flex min-h-0 flex-col overflow-y-auto px-5 py-8 sm:px-10 lg:py-12">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[15px] lg:text-[17px]">
            {open ? (
              <span className="inline-flex items-center gap-2 font-semibold text-ok">
                <span className="pulse-dot size-2.5 rounded-full bg-ok" aria-hidden /> Vote ouvert
              </span>
            ) : (
              <span className="inline-flex items-center gap-2 font-semibold text-ink-2">
                <Lock className="size-4" aria-hidden /> Vote clos
              </span>
            )}
            <span className="tabular text-ink-2">
              <strong className="font-semibold text-ink">{s.total}</strong> vote{s.total > 1 ? "s" : ""}
            </span>
            {open && (
              <span className="tabular text-ink-2">
                Fermeture dans <strong className="font-semibold text-ink">{formatRemaining(remaining)}</strong>
              </span>
            )}
            <ConnectionBadge status={status} />
          </div>

          <h1 className="mt-4 max-w-[28ch] text-balance text-[2rem] font-bold leading-[1.12] tracking-[-0.02em] sm:text-[2.75rem]">
            {s.question}
          </h1>

          <div className="mt-10 sm:mt-12">
            <TileResults snapshot={s} />
          </div>

          {s.total === 0 && open && (
            <p className="mt-8 max-w-[52ch] text-ink-2">
              En attente du premier vote. Scannez le QR code ou ouvrez <strong className="text-ink">{joinHost}</strong>{" "}
              et saisissez <strong className="text-ink tracking-wider">{s.code}</strong>.
            </p>
          )}

          <div className="mt-auto flex flex-wrap items-end justify-between gap-6 pt-12">
            <div className="flex items-center gap-4">
              <div
                className="size-[132px] shrink-0 sm:size-[168px] lg:size-[200px] rounded-lg bg-paper p-2 ring-1 ring-line [&_svg]:size-full"
                role="img"
                aria-label={`QR code vers ${joinUrl}`}
                dangerouslySetInnerHTML={{ __html: qrSvg }}
              />
              <p className="min-w-0 text-base leading-relaxed text-ink-2">
                Scannez pour voter
                <br />
                <span className="font-mono text-[15px] text-ink [overflow-wrap:anywhere]">
                  {joinHost}/p/<span className="whitespace-nowrap font-semibold">{s.code}</span>
                </span>
              </p>
            </div>
            {isAdmin && open && (
              <div className="flex flex-col items-end gap-2">
                <button
                  onClick={close}
                  disabled={closing}
                  className="inline-flex h-11 items-center gap-2 rounded-lg border border-line bg-paper px-4 text-[15px] font-semibold text-ink transition-colors duration-150 hover:border-ink-3 disabled:opacity-60"
                >
                  <Lock className="size-4" aria-hidden />
                  {closing ? "Clôture…" : "Clore le vote maintenant"}
                </button>
                {error && (
                  <p role="alert" className="text-sm text-danger">
                    {error}
                  </p>
                )}
              </div>
            )}
          </div>
        </main>

        <RedisInspector batches={batches} snapshot={s} receivedAt={receivedAt} className="border-line max-lg:border-t lg:border-l" />
      </div>
    </div>
  );
}

function ConnectionBadge({ status }: { status: ReturnType<typeof useLivePoll>["status"] }) {
  if (status === "live")
    return (
      <span className="inline-flex items-center gap-1.5 text-sm text-ink-3">
        <Radio className="size-4" aria-hidden /> Direct · Pub/Sub
      </span>
    );
  return (
    <span role="status" className="inline-flex items-center gap-1.5 text-sm font-medium text-warn">
      <Radio className="size-4" aria-hidden />
      {status === "connecting" ? "Connexion…" : status === "reconnecting" ? "Reconnexion…" : "Hors ligne"}
    </span>
  );
}
