"use client";

import { useLayoutEffect, useRef } from "react";
import type { PollSnapshot } from "@/lib/polls";

const STEPS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];

/** How many votes one tile stands for, so the longest row never overflows. */
export function tileUnit(max: number, capacity: number) {
  return STEPS.find((s) => Math.ceil(max / s) <= capacity) ?? 1000;
}

export const glaze = (i: number) => `var(--g${i % 6})`;

type Props = {
  snapshot: PollSnapshot;
  size?: "projector" | "phone";
  /** Highlights the option this browser voted for. */
  mine?: number | null;
};

export function TileResults({ snapshot, size = "projector", mine = null }: Props) {
  const projector = size === "projector";
  const capacity = projector ? 60 : 30;
  const max = Math.max(1, ...snapshot.options.map((o) => o.votes));
  const unit = tileUnit(max, capacity);
  const order = snapshot.ranking.length ? snapshot.ranking : snapshot.options.map((o) => o.index);

  // FLIP: rows slide to their new rank instead of jumping.
  const rowRefs = useRef(new Map<number, HTMLLIElement>());
  const tops = useRef(new Map<number, number>());
  useLayoutEffect(() => {
    rowRefs.current.forEach((el, idx) => {
      const top = el.getBoundingClientRect().top;
      const before = tops.current.get(idx);
      if (before !== undefined && Math.abs(before - top) > 1 && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
        el.animate([{ transform: `translateY(${before - top}px)` }, { transform: "none" }], {
          duration: 420,
          easing: "cubic-bezier(0.16, 1, 0.3, 1)",
        });
      }
      tops.current.set(idx, top);
    });
  }, [order.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div>
      <ol className={projector ? "flex flex-col gap-5" : "flex flex-col gap-4"} aria-label="Résultats">
        {order.map((idx, rank) => {
          const o = snapshot.options[idx];
          if (!o) return null;
          const tiles = Math.ceil(o.votes / unit);
          const pct = snapshot.total ? Math.round((o.votes / snapshot.total) * 100) : 0;
          const leading = rank === 0 && o.votes > 0;
          return (
            <li
              key={idx}
              ref={(el) => {
                if (el) rowRefs.current.set(idx, el);
                else rowRefs.current.delete(idx);
              }}
              className={
                projector
                  ? "grid grid-cols-[minmax(0,15rem)_1fr_auto] items-center gap-x-6 gap-y-2 max-lg:grid-cols-[1fr_auto]"
                  : "grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2"
              }
              style={{ ["--glaze-color" as string]: glaze(idx) }}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span aria-hidden className="tile shrink-0" style={{ ["--tile" as string]: "14px" }} />
                <span
                  className={`min-w-0 break-words leading-tight ${projector ? "text-xl" : "text-base"} ${leading ? "font-bold text-ink" : "font-semibold text-ink-2"}`}
                >
                  {o.label}
                  {mine === idx && (
                    <span className="ml-2 align-middle text-xs font-semibold text-cobalt">· votre choix</span>
                  )}
                </span>
              </div>
              <div
                className={`min-w-0 ${projector ? "max-lg:col-span-2 max-lg:row-start-2" : "col-span-2 row-start-2"}`}
                style={{ ["--tile" as string]: projector ? "28px" : "16px" }}
                aria-hidden
              >
                {/* Grout hugs each tile, so a short last course stays ragged like a wall being laid, never a progress track. */}
                <div className="tile-bed flex flex-wrap content-start gap-[3px] p-[3px]">
                  {/* Keyed by position: existing tiles stay mounted, only a newly laid tile plays its animation. */}
                  {Array.from({ length: tiles }, (_, t) => (
                    <i key={`${unit}-${t}`} className="tile tile-new" />
                  ))}
                  {tiles === 0 && <span className="h-[var(--tile)] w-[var(--tile)] rounded-[2px] border border-dashed border-line" />}
                </div>
              </div>
              <div className="text-right tabular leading-none">
                <span className={`font-extrabold ${projector ? "text-[2rem]" : "text-xl"}`}>{o.votes}</span>
                <span className={`ml-2 font-medium text-ink-3 ${projector ? "text-base" : "text-sm"}`}>{pct} %</span>
              </div>
            </li>
          );
        })}
      </ol>
      {unit > 1 && (
        <p className="mt-4 flex items-center gap-2 text-sm text-ink-3">
          <i className="tile" style={{ ["--tile" as string]: "12px", ["--glaze-color" as string]: "var(--ink-3)" }} />
          1 carreau = {unit} votes
        </p>
      )}
    </div>
  );
}
