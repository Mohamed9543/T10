import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PollUnavailable } from "@/components/poll-unavailable";
import { TopBar } from "@/components/top-bar";
import { VoteView } from "@/components/vote-view";
import { VOTER_COOKIE } from "@/lib/api";
import { getSnapshot, hasVoted } from "@/lib/polls";
import { codeSchema } from "@/lib/schemas";

export const metadata: Metadata = { title: "Voter" };

export default function VotePage({ params }: PageProps<"/p/[code]">) {
  return (
    <Suspense fallback={<VoteSkeleton />}>
      <VoteLoader params={params} />
    </Suspense>
  );
}

async function VoteLoader({ params }: { params: PageProps<"/p/[code]">["params"] }) {
  const parsed = codeSchema.safeParse((await params).code);
  if (!parsed.success) notFound();
  const code = parsed.data;
  const jar = await cookies();
  const data = await Promise.all([getSnapshot(code), hasVoted(code, jar.get(VOTER_COOKIE)?.value)]).catch(() => null);
  if (!data) return <PollUnavailable reason="redis" />;
  const [snapshot, voted] = data;
  if (!snapshot) return <PollUnavailable reason="missing" code={code} />;
  return <VoteView initial={snapshot} alreadyVoted={voted} />;
}

function VoteSkeleton() {
  return (
    <div className="flex min-h-dvh flex-col" aria-busy="true">
      <TopBar compact />
      <div className="mx-auto w-full max-w-xl px-5 pt-7">
        <div className="h-4 w-40 animate-pulse rounded bg-glaze-2" />
        <div className="mt-4 h-9 w-5/6 animate-pulse rounded bg-glaze-2" />
        <div className="mt-8 flex flex-col gap-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-16 animate-pulse rounded-xl bg-glaze-2" />
          ))}
        </div>
      </div>
    </div>
  );
}
