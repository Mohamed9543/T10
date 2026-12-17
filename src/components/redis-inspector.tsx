"use client";

import { useId, useState } from "react";
import type { PollSnapshot } from "@/lib/polls";
import { type OpBatch, useNow } from "@/lib/use-live-poll";
import { StructureBadge } from "./structure-badge";

const BATCH_LABEL: Record<OpBatch["type"], string> = {
  vote: "Vote reçu",
  created: "Sondage créé",
  closed: "Sondage clos",
  snapshot: "Écran connecté",
  local: "Votre action",
};

type Tab = "commands" | "keys" | "activity";

export function RedisInspector({
  batches,
  snapshot,
  receivedAt,
  className = "",
}: {
  batches: OpBatch[];
  snapshot: PollSnapshot;
  receivedAt: number;
  className?: string;
}) {
  const [tab, setTab] = useState<Tab>("commands");
  const id = useId();
  const tabs: { id: Tab; label: string }[] = [
    { id: "commands", label: "Commandes" },
    { id: "keys", label: "Clés" },
    { id: "activity", label: "Journal" },
  ];

  return (
    <section
      aria-labelledby={`${id}-title`}
      className={`flex min-h-0 flex-col bg-paper ${className}`}
    >
      <div className="flex items-center justify-between gap-3 px-6 pt-6">
        <h2 id={`${id}-title`} className="text-base font-bold">
          Inspecteur Redis
        </h2>
        <span className="font-mono text-xs text-ink-3">
          redis://localhost:6379
        </span>
      </div>

      <div
        role="tablist"
        aria-label="Vue de l’inspecteur"
        className="mt-4 flex gap-1 border-b border-line px-6"
      >
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            id={`${id}-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`${id}-panel`}
            onClick={() => setTab(t.id)}
            className={`-mb-px border-b-2 px-2.5 pb-2.5 text-sm font-semibold transition-colors duration-150 ${
              tab === t.id
                ? "border-cobalt text-cobalt"
                : "border-transparent text-ink-3 hover:text-ink"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div
        id={`${id}-panel`}
        role="tabpanel"
        aria-labelledby={`${id}-${tab}`}
        className="min-h-0 flex-1 overflow-y-auto px-6 py-4"
      >
        {tab === "commands" && (
          <Commands
            batches={batches}
            snapshot={snapshot}
            receivedAt={receivedAt}
          />
        )}
        {tab === "keys" && <Keys snapshot={snapshot} receivedAt={receivedAt} />}
        {tab === "activity" && <Activity snapshot={snapshot} />}
      </div>
    </section>
  );
}

function Commands({
  batches,
  snapshot,
  receivedAt,
}: {
  batches: OpBatch[];
  snapshot: PollSnapshot;
  receivedAt: number;
}) {
  // Until a few votes arrive, show what is stored right now so the panel is never empty.
  const stateBelow = batches.length <= 2 && (
    <div className="mt-8">
      <h3 className="mb-2 text-[14px] font-semibold text-ink">État actuel</h3>
      <Keys snapshot={snapshot} receivedAt={receivedAt} />
    </div>
  );
  if (!batches.length) {
    return (
      <>
        <p className="text-sm leading-relaxed text-ink-2">
          Chaque vote apparaîtra ici avec les commandes Redis exécutées :{" "}
          <code className="font-mono">SADD</code> pour empêcher un double vote,{" "}
          <code className="font-mono">ZINCRBY</code> pour compter,{" "}
          <code className="font-mono">PUBLISH</code> pour prévenir cet écran.
        </p>
        {stateBelow}
      </>
    );
  }
  return (
    <>
      <ol className="flex flex-col gap-5" aria-live="polite">
        {batches.map((b, i) => (
          <li key={b.id} className={i === 0 ? "op-enter" : ""}>
            <div className="mb-1.5 flex items-baseline justify-between gap-2">
              <span
                className={`text-[14px] font-semibold ${i === 0 ? "text-ink" : "text-ink-2"}`}
              >
                {BATCH_LABEL[b.type]}
              </span>
              <time className="font-mono text-[12.5px] text-ink-2 tabular">
                {new Date(b.at).toLocaleTimeString("fr-FR", {
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                })}
              </time>
            </div>
            <ul
              className={`flex flex-col divide-y divide-glaze-2 rounded-lg border ${i === 0 ? "border-cobalt/30" : "border-line"}`}
            >
              {b.ops.map((op, j) => (
                <li key={j} className="px-3 py-2 font-mono text-[14px] leading-snug">
                  {/* Line 1: structure, command, result. Line 2: the key, never split mid-name. */}
                  <div className="flex items-center gap-2.5">
                    <StructureBadge s={op.structure} />
                    <span className="min-w-0 flex-1 font-medium text-cobalt">{op.command}</span>
                    <span className="max-w-[55%] shrink-0 truncate text-right text-ink-2 tabular" title={op.result}>
                      → {op.result}
                    </span>
                  </div>
                  <div className="mt-1 [overflow-wrap:anywhere]">
                    <span className="whitespace-nowrap text-ink">{op.key}</span>
                    {op.args && <span className="text-ink-3"> {op.args}</span>}
                  </div>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
      {stateBelow}
    </>
  );
}

function Keys({
  snapshot,
  receivedAt,
}: {
  snapshot: PollSnapshot;
  receivedAt: number;
}) {
  // TTLs come from the last snapshot; tick locally so they visibly count down.
  const now = useNow(true, 1000);
  const elapsed = Math.max(0, Math.floor((now - receivedAt) / 1000));

  return (
    <div>
      <table className="w-full border-collapse text-left">
        <caption className="sr-only">Clés Redis de ce sondage</caption>
        <thead>
          <tr className="text-xs text-ink-3">
            <th scope="col" className="pb-2 font-semibold">
              Clé
            </th>
            <th scope="col" className="pb-2 font-semibold">
              Taille
            </th>
            <th scope="col" className="pb-2 text-right font-semibold">
              TTL
            </th>
          </tr>
        </thead>
        <tbody className="font-mono text-[14px]">
          {snapshot.keys.map((k) => {
            const ttl =
              k.ttlSec > 0 ? Math.max(0, k.ttlSec - elapsed) : k.ttlSec;
            return (
              <tr key={k.key} className="border-t border-glaze-2 align-top">
                <td className="py-2.5 pr-2">
                  <div className="mb-1">
                    <StructureBadge s={k.structure} />
                  </div>
                  <span className="break-all">{k.key}</span>
                </td>
                <td className="py-2.5 pr-2 text-ink-2">{k.size}</td>
                <td className="py-2.5 text-right tabular">{formatTtl(ttl)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-4 text-[13px] leading-relaxed text-ink-2">
        <code className="font-mono">…:open</code> expire à la fin du vote :
        c’est Redis qui ferme le sondage. Les autres clés disparaissent 24 h
        plus tard.
      </p>
    </div>
  );
}

function formatTtl(s: number) {
  if (s === -2) return "expirée";
  if (s === -1) return "aucun";
  if (s < 60) return `${s} s`;
  if (s < 3600)
    return `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, "0")}`;
  return `${Math.floor(s / 3600)} h ${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}`;
}

function Activity({ snapshot }: { snapshot: PollSnapshot }) {
  return (
    <div>
      <p className="mb-3 font-mono text-xs text-ink-3">
        XREVRANGE poll:{`{${snapshot.code}}`}:events + - COUNT 12
      </p>
      <ol className="flex flex-col">
        {snapshot.events.map((e) => (
          <li
            key={e.id}
            className="flex items-baseline gap-3 border-t border-glaze-2 py-2 text-sm"
          >
            <time className="shrink-0 font-mono text-[12px] text-ink-3 tabular">
              {new Date(e.at).toLocaleTimeString("fr-FR", {
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
              })}
            </time>
            <span className="min-w-0 flex-1">
              {e.type === "vote" && (
                <>
                  Vote pour{" "}
                  <strong className="font-semibold">
                    {snapshot.options[e.option ?? 0]?.label}
                  </strong>
                </>
              )}
              {e.type === "created" && "Sondage créé"}
              {e.type === "closed" && "Vote clos par le créateur"}
            </span>
            <span className="hidden shrink-0 font-mono text-[11px] text-ink-3 xl:inline">
              {e.id}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
