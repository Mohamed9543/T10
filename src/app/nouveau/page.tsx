import type { Metadata } from "next";
import { CreateForm } from "@/components/create-form";
import { NavLink, TopBar } from "@/components/top-bar";

export const metadata: Metadata = { title: "Nouveau sondage" };

export default function NewPollPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar>
        <nav className="ml-auto" aria-label="Principale">
          <NavLink href="/">Rejoindre un sondage</NavLink>
        </nav>
      </TopBar>
      <main className="mx-auto w-full max-w-2xl px-5 pb-20 pt-10 sm:px-8 sm:pt-14">
        <h1 className="text-[2.25rem] font-extrabold leading-tight tracking-[-0.03em]">Nouveau sondage</h1>
        <p className="mt-2 text-lg text-ink-2">Une question, quelques réponses, une durée. La classe vote en direct.</p>
        <div className="mt-10">
          <CreateForm />
        </div>
      </main>
    </div>
  );
}
