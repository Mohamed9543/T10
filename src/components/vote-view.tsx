"use client";

import { Check, ChevronDown, Loader2, Lock } from "lucide-react";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import type { RedisOp } from "@/lib/keys";
import type { PollSnapshot } from "@/lib/polls";
import { formatRemaining, useLivePoll, useRemaining } from "@/lib/use-live-poll";
import { StructureBadge } from "./structure-badge";
import { glaze, TileResults } from "./tile-results";
import { TopBar } from "./top-bar";

export function VoteView({ initial, alreadyVoted }: { initial: PollSnapshot; alreadyVoted: boolean }) {
  const { snapshot: s, receivedAt } = useLivePoll(initial.code, initial);
  const remaining = useRemaining(s, receivedAt);
  const open = s.open && remaining > 0;

  const storageKey = `alm_choice_${s.code}`;
  const [voted, setVoted] = useState(alreadyVoted);
  const [justVoted, setJustVoted] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ops, setOps] = useState<RedisOp[]>([]);

  // The choice is remembered in this browser only; Redis just knows *that* you voted (SET).
  const stored = useSyncExternalStore(
    noopSubscribe,
    () => localStorage.getItem(storageKey),
    () => null,
  );
  const mine = justVoted ?? (alreadyVoted && stored !== null ? Number(stored) : null);

  async function submit() {
    if (selected === null || pending) return;
    setPending(true);
    setError(null);
    try {
      const r = await fetch(`/api/polls/${s.code}/vote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ option: selected }),
      });
      const data = await r.json();
      setOps(data.ops ?? []);
      if (!r.ok) {
        if (r.status === 409 && /déjà voté/.test(data.error)) setVoted(true);
        throw new Error(data.error);
      }
      localStorage.setItem(storageKey, String(selected));
      setJustVoted(selected);
      setVoted(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Le vote n’a pas pu être enregistré.");
    } finally {
      setPending(false);
    }
  }

  const showBallot = open && !voted;

  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar compact>
        <span className="ml-auto font-extrabold tracking-[0.08em] tabular text-xl">{s.code}</span>
      </TopBar>

      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col px-5 pb-36 pt-7">
        <p className="flex items-center gap-2 text-sm font-medium tabular text-ink-2">
          {open ? (
            <>
              <span className="pulse-dot size-2 rounded-full bg-ok" aria-hidden />
              Ouvert · fermeture dans {formatRemaining(remaining)}
            </>
          ) : (
            <>
              <Lock className="size-4" aria-hidden /> Vote clos · {s.total} vote{s.total > 1 ? "s" : ""}
            </>
          )}
        </p>
        <h1 className="mt-3 text-balance text-[1.75rem] font-bold leading-[1.15] tracking-[-0.02em]">{s.question}</h1>

        {showBallot ? (
          <fieldset className="mt-7">
            <legend className="sr-only">Choisissez une réponse</legend>
            <div role="radiogroup" className="flex flex-col gap-3">
              {s.options.map((o) => {
                const active = selected === o.index;
                return (
                  <button
                    key={o.index}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setSelected(o.index)}
                    style={{ ["--glaze-color" as string]: glaze(o.index) }}
                    className={`flex min-h-16 items-center gap-4 rounded-xl border-2 bg-paper px-4 py-3 text-left text-lg font-semibold transition-[border-color,box-shadow,transform] duration-150 active:scale-[0.99] ${
                      active
                        ? "border-[var(--glaze-color)] shadow-[0_6px_18px_-10px_var(--glaze-color)]"
                        : "border-line hover:border-ink-3"
                    }`}
                  >
                    <span
                      className="tile grid shrink-0 place-items-center text-white"
                      style={{ ["--tile" as string]: "28px" }}
                      aria-hidden
                    >
                      {active && <Check className="size-4" strokeWidth={3} />}
                    </span>
                    <span className="min-w-0 break-words">{o.label}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>
        ) : (
          <section className="mt-7" aria-live="polite">
            {voted && (
              <div className="mb-7 flex items-start gap-3 rounded-xl bg-cobalt-tint px-4 py-3.5 text-cobalt-ink">
                <Check className="mt-0.5 size-5 shrink-0" aria-hidden strokeWidth={2.5} />
                <p className="font-medium">
                  Vote enregistré.{" "}
                  <span className="font-normal">Les résultats se mettent à jour en direct.</span>
                </p>
              </div>
            )}
            {!open && !voted && (
              <p className="mb-7 text-ink-2">Ce sondage est clos. Voici les résultats définitifs.</p>
            )}
            <TileResults snapshot={s} size="phone" mine={mine} />
          </section>
        )}

        {error && (
          <p role="alert" className="mt-5 rounded-lg border border-danger/30 bg-[#fdeceb] px-4 py-3 text-[15px] text-danger">
            {error}
          </p>
        )}

        {ops.length > 0 && (
          <details className="group mt-8 rounded-xl border border-line bg-paper">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5 font-semibold">
              Ce que Redis a fait pour votre vote
              <ChevronDown className="size-4 transition-transform duration-200 group-open:rotate-180" aria-hidden />
            </summary>
            <ul className="divide-y divide-glaze-2 border-t border-line">
              {ops.map((op, i) => (
                <li key={i} className="flex items-start gap-2 px-4 py-2.5 font-mono text-[12px] leading-snug">
                  <StructureBadge s={op.structure} />
                  <span className="min-w-0 flex-1 break-all">
                    <span className="font-medium text-cobalt">{op.command}</span> {op.key}
                  </span>
                  <span className="shrink-0 text-ink-2">→ {op.result}</span>
                </li>
              ))}
            </ul>
          </details>
        )}

        {!showBallot && (
          <Link href="/" className="mt-8 w-fit rounded text-[15px] font-semibold text-cobalt underline underline-offset-4">
            Rejoindre un autre sondage
          </Link>
        )}
      </main>

      {showBallot && (
        <div className="fixed inset-x-0 bottom-0 border-t border-line bg-glaze/95 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 backdrop-blur-sm">
          <div className="mx-auto max-w-xl">
            <button
              onClick={submit}
              disabled={selected === null || pending}
              className="flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-cobalt text-lg font-bold text-white transition-colors duration-150 hover:bg-cobalt-ink disabled:bg-glaze-2 disabled:text-ink-2"
            >
              {pending && <Loader2 className="size-5 animate-spin" aria-hidden />}
              {pending ? "Envoi…" : selected === null ? "Choisissez une réponse" : "Voter"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const noopSubscribe = () => () => {};
