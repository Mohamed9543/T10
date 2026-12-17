import { ArrowUpRight, Plus } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { JoinForm } from "@/components/join-form";
import { StructureBadge } from "@/components/structure-badge";
import { NavLink, TopBar } from "@/components/top-bar";
import type { Structure } from "@/lib/keys";
import { listPolls } from "@/lib/polls";

const UNDER_THE_HOOD: { s: Structure; what: string }[] = [
  { s: "HASH", what: "la question, les réponses et le total d’un sondage" },
  { s: "STRING", what: "une clé avec TTL : quand elle expire, le vote est clos" },
  { s: "ZSET", what: "les votes par réponse, déjà triés pour le classement" },
  { s: "SET", what: "qui a déjà voté : un seul vote par personne" },
  { s: "STREAM", what: "le journal des événements du sondage" },
  { s: "PUBSUB", what: "la diffusion instantanée vers chaque écran" },
];

export default function Home() {
  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar>
        <nav className="ml-auto flex items-center gap-6" aria-label="Principale">
          <span className="hidden sm:inline">
            <NavLink href="#sous-le-capot">Sous le capot</NavLink>
          </span>
          <Link
            href="/nouveau"
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-white px-3.5 text-[15px] font-bold text-cobalt transition-colors duration-150 hover:bg-cobalt-tint"
          >
            <Plus className="size-4" aria-hidden strokeWidth={2.5} /> <span>
              Créer<span className="hidden sm:inline"> un sondage</span>
            </span>
          </Link>
        </nav>
      </TopBar>

      <main className="mx-auto grid w-full max-w-[1440px] flex-1 gap-x-16 gap-y-14 px-5 pb-20 pt-12 sm:px-10 lg:grid-cols-[minmax(0,1fr)_420px] lg:pt-20">
        <section aria-labelledby="join-title" className="max-w-2xl">
          <h1 id="join-title" className="text-balance text-[2.25rem] font-extrabold leading-[1.05] tracking-[-0.03em] sm:text-[3.5rem]">
            Levez la main, <span className="text-cobalt">depuis votre téléphone.</span>
          </h1>
          <p className="mt-5 max-w-[48ch] text-lg leading-relaxed text-ink-2">
            Saisissez le code du sondage pour voter. Les résultats s’affichent en direct au tableau, vote après vote.
          </p>
          <div className="mt-10">
            <JoinForm />
          </div>

          <section id="sous-le-capot" aria-labelledby="hood-title" className="mt-20 scroll-mt-8">
            <h2 id="hood-title" className="text-xl font-bold tracking-[-0.01em]">
              Sous le capot : six structures Redis
            </h2>
            <dl className="mt-5 grid gap-x-8 gap-y-3.5 sm:grid-cols-2">
              {UNDER_THE_HOOD.map(({ s, what }) => (
                <div key={s} className="flex items-start gap-3">
                  <dt className="w-[86px] shrink-0">
                    <StructureBadge s={s} />
                  </dt>
                  <dd className="text-[15px] leading-snug text-ink-2">{what}</dd>
                </div>
              ))}
            </dl>
          </section>
        </section>

        <aside aria-labelledby="polls-title" className="lg:pt-2">
          <div className="flex items-baseline justify-between">
            <h2 id="polls-title" className="text-lg font-bold">
              Sondages récents
            </h2>
            <span className="font-mono text-xs text-ink-3">ZREVRANGE polls:trending</span>
          </div>
          <Suspense fallback={<PollListSkeleton />}>
            <PollList />
          </Suspense>
        </aside>
      </main>
    </div>
  );
}

async function PollList() {
  await connection();
  let polls;
  try {
    polls = await listPolls();
  } catch {
    return (
      <div className="mt-4 rounded-xl border border-warn/40 bg-[#fdf5e6] p-5">
        <p className="font-semibold text-ink">Redis ne répond pas.</p>
        <p className="mt-1.5 text-[15px] leading-relaxed text-ink-2">
          Lancez <code className="font-mono text-[14px] text-ink">docker compose up -d</code> dans le dossier du projet, puis
          rechargez.
        </p>
      </div>
    );
  }

  if (!polls.length) {
    return (
      <div className="mt-4 rounded-xl border border-dashed border-line p-6">
        <p className="font-semibold">Aucun sondage pour l’instant.</p>
        <p className="mt-1.5 text-[15px] leading-relaxed text-ink-2">
          Créez une question : un code à 5 caractères et un QR code s’afficheront pour la classe.
        </p>
        <Link href="/nouveau" className="mt-4 inline-block rounded font-semibold text-cobalt underline underline-offset-4">
          Créer le premier sondage
        </Link>
      </div>
    );
  }

  return (
    <ul className="mt-4 flex flex-col divide-y divide-line overflow-hidden rounded-xl border border-line bg-paper">
      {polls.map((p) => (
        <li key={p.code}>
          <Link
            href={`/p/${p.code}/live`}
            className="group flex items-center gap-4 px-4 py-3.5 transition-colors duration-150 hover:bg-glaze"
          >
            <span className="w-[4.25rem] shrink-0 font-extrabold tracking-[0.06em] tabular text-cobalt">{p.code}</span>
            <span className="min-w-0 flex-1">
              <span className="line-clamp-2 text-[15px] font-medium leading-snug">{p.question}</span>
              <span className="mt-0.5 flex items-center gap-2 text-[13px] text-ink-3 tabular">
                {p.open ? (
                  <span className="inline-flex items-center gap-1.5 font-semibold text-ok">
                    <span className="size-1.5 rounded-full bg-ok" aria-hidden /> ouvert
                  </span>
                ) : (
                  "clos"
                )}
                <span aria-hidden>·</span> {p.total} vote{p.total > 1 ? "s" : ""}
              </span>
            </span>
            <ArrowUpRight className="size-4 shrink-0 text-ink-3 transition-colors group-hover:text-cobalt" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}

function PollListSkeleton() {
  return (
    <div className="mt-4 flex flex-col gap-2" aria-busy="true">
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-[68px] animate-pulse rounded-xl bg-glaze-2" />
      ))}
    </div>
  );
}
