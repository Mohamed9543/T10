"use client";

import { Loader2, Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { DURATIONS } from "@/lib/schemas";
import { glaze } from "./tile-results";

export function CreateForm() {
  const router = useRouter();
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [duration, setDuration] = useState<number>(5);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setOption = (i: number, v: string) => setOptions((o) => o.map((x, j) => (j === i ? v : x)));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      const r = await fetch("/api/polls", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, options: options.map((o) => o.trim()).filter(Boolean), durationMin: duration }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      sessionStorage.setItem(`alm_ops_${data.code}`, JSON.stringify(data.ops));
      router.push(`/p/${data.code}/live`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "La création a échoué.");
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-9" noValidate>
      <div>
        <div className="flex items-baseline justify-between">
          <label htmlFor="q" className="text-[15px] font-semibold">
            Question
          </label>
          <span className="text-sm tabular text-ink-3">{question.length}/140</span>
        </div>
        <textarea
          id="q"
          value={question}
          onChange={(e) => setQuestion(e.target.value.slice(0, 140))}
          rows={2}
          required
          placeholder="Quelle structure Redis pour un classement en temps réel ?"
          className="mt-2.5 w-full resize-none rounded-xl border-2 border-line bg-paper px-4 py-3.5 text-xl font-semibold leading-snug outline-none transition-colors duration-150 placeholder:font-medium placeholder:text-ink-3 focus:border-cobalt"
        />
      </div>

      <fieldset>
        <legend className="text-[15px] font-semibold">Réponses</legend>
        <p className="mt-1 text-sm text-ink-3">De 2 à 6. Chacune reçoit sa couleur de carreau.</p>
        <ol className="mt-3 flex flex-col gap-2.5">
          {options.map((o, i) => (
            <li key={i} className="flex items-center gap-3" style={{ ["--glaze-color" as string]: glaze(i) }}>
              <span className="tile shrink-0" style={{ ["--tile" as string]: "22px" }} aria-hidden />
              <label htmlFor={`opt-${i}`} className="sr-only">
                Réponse {i + 1}
              </label>
              <input
                id={`opt-${i}`}
                value={o}
                maxLength={60}
                onChange={(e) => setOption(i, e.target.value)}
                placeholder={["Sorted Set", "Hash", "List", "String", "Set", "Stream"][i]}
                className="h-12 min-w-0 flex-1 rounded-lg border-2 border-line bg-paper px-3.5 text-[17px] font-medium outline-none transition-colors duration-150 placeholder:text-ink-3 focus:border-cobalt"
              />
              <button
                type="button"
                onClick={() => setOptions((x) => x.filter((_, j) => j !== i))}
                disabled={options.length <= 2}
                aria-label={`Supprimer la réponse ${i + 1}`}
                className="grid size-10 shrink-0 place-items-center rounded-lg text-ink-3 transition-colors hover:bg-glaze-2 hover:text-ink disabled:invisible"
              >
                <X className="size-4" aria-hidden />
              </button>
            </li>
          ))}
        </ol>
        {options.length < 6 && (
          <button
            type="button"
            onClick={() => setOptions((x) => [...x, ""])}
            className="mt-3 inline-flex h-10 items-center gap-1.5 rounded-lg px-2 text-[15px] font-semibold text-cobalt transition-colors hover:bg-cobalt-tint"
          >
            <Plus className="size-4" aria-hidden strokeWidth={2.5} /> Ajouter une réponse
          </button>
        )}
      </fieldset>

      <fieldset>
        <legend className="text-[15px] font-semibold">Durée du vote</legend>
        <p className="mt-1 text-sm text-ink-3">
          Devient le TTL de la clé <code className="font-mono text-[13px]">…:open</code> : Redis clôt le vote tout seul.
        </p>
        <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="Durée du vote">
          {DURATIONS.map((d) => (
            <button
              key={d}
              type="button"
              role="radio"
              aria-checked={duration === d}
              onClick={() => setDuration(d)}
              className={`h-11 min-w-[4.5rem] rounded-lg border-2 px-3 text-[15px] font-semibold tabular transition-colors duration-150 ${
                duration === d ? "border-cobalt bg-cobalt text-white" : "border-line bg-paper text-ink hover:border-ink-3"
              }`}
            >
              {d < 60 ? `${d} min` : "1 h"}
            </button>
          ))}
        </div>
      </fieldset>

      {error && (
        <p role="alert" className="rounded-lg border border-danger/30 bg-[#fdeceb] px-4 py-3 text-[15px] text-danger">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-4 border-t border-line pt-7">
        <button
          type="submit"
          disabled={pending}
          className="inline-flex h-13 items-center gap-2 rounded-xl bg-cobalt px-6 text-lg font-bold text-white transition-colors duration-150 hover:bg-cobalt-ink disabled:opacity-70"
        >
          {pending && <Loader2 className="size-5 animate-spin" aria-hidden />}
          {pending ? "Création…" : "Lancer le sondage"}
        </button>
        <p className="text-sm text-ink-3">Le code et le QR code s’affichent à l’écran suivant.</p>
      </div>
    </form>
  );
}
