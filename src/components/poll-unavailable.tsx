import { DatabaseZap, SearchX } from "lucide-react";
import Link from "next/link";
import { TopBar } from "./top-bar";

export function PollUnavailable({ reason, code }: { reason: "missing" | "redis"; code?: string }) {
  const redis = reason === "redis";
  const Icon = redis ? DatabaseZap : SearchX;
  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar />
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-6 py-16">
        <Icon className="size-8 text-cobalt" aria-hidden />
        <h1 className="mt-5 text-3xl font-bold tracking-[-0.02em]">
          {redis ? "Redis ne répond pas" : `Aucun sondage « ${code} »`}
        </h1>
        <p className="mt-3 text-lg leading-relaxed text-ink-2">
          {redis ? (
            <>
              L’application stocke tout dans Redis. Démarrez-le avec{" "}
              <code className="rounded bg-glaze-2 px-1.5 py-0.5 font-mono text-[15px] text-ink">docker compose up -d</code>{" "}
              puis rechargez la page.
            </>
          ) : (
            "Vérifiez le code. Un sondage est supprimé automatiquement 24 h après sa fermeture."
          )}
        </p>
        <Link
          href="/"
          className="mt-8 inline-flex h-12 w-fit items-center rounded-lg bg-cobalt px-5 font-semibold text-white transition-colors duration-150 hover:bg-cobalt-ink"
        >
          Retour à l’accueil
        </Link>
      </main>
    </div>
  );
}
