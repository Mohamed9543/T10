"use client";

import { ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CODE_ALPHABET } from "@/lib/schemas";

export function JoinForm() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  function onChange(v: string) {
    const clean = v
      .toUpperCase()
      .split("")
      .filter((c) => CODE_ALPHABET.includes(c))
      .join("")
      .slice(0, 5);
    setCode(clean);
    setError(null);
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (code.length !== 5) return setError("Le code contient 5 caractères.");
        router.push(`/p/${code}`);
      }}
      className="w-full"
      noValidate
    >
      <label htmlFor="join-code" className="block text-[15px] font-semibold text-ink-2">
        Code affiché au tableau
      </label>
      <div className="mt-3 flex flex-col gap-3 sm:flex-row">
        <input
          id="join-code"
          value={code}
          onChange={(e) => onChange(e.target.value)}
          inputMode="text"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          placeholder="K7M2Q"
          aria-invalid={!!error}
          aria-describedby={error ? "join-error" : undefined}
          className="h-[72px] w-full min-w-0 rounded-xl border-2 border-line bg-paper px-5 text-[2.25rem] font-extrabold uppercase tracking-[0.18em] tabular text-ink outline-none transition-colors duration-150 placeholder:font-medium placeholder:text-ink-3 focus:border-cobalt sm:max-w-[300px]"
        />
        <button
          type="submit"
          className="inline-flex h-[72px] items-center justify-center gap-2 rounded-xl bg-cobalt px-7 text-lg font-bold text-white transition-colors duration-150 hover:bg-cobalt-ink"
        >
          Rejoindre <ArrowRight className="size-5" aria-hidden />
        </button>
      </div>
      {error && (
        <p id="join-error" role="alert" className="mt-3 text-[15px] text-danger">
          {error}
        </p>
      )}
    </form>
  );
}
