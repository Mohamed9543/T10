import type { Structure } from "@/lib/keys";

const LABELS: Record<Structure, string> = {
  HASH: "Hash",
  STRING: "String",
  ZSET: "Sorted Set",
  SET: "Set",
  STREAM: "Stream",
  PUBSUB: "Pub/Sub",
  LUA: "Lua",
};

/** One neutral treatment for every structure: glaze colours belong to the answers only. */
export function StructureBadge({ s }: { s: Structure }) {
  return (
    <span className="inline-flex h-[22px] shrink-0 items-center rounded bg-glaze-2 px-1.5 font-sans text-[12px] font-semibold text-ink-2">
      {LABELS[s]}
    </span>
  );
}
