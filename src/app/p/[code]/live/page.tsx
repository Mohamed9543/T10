import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { Suspense } from "react";
import { LiveView } from "@/components/live-view";
import { PollUnavailable } from "@/components/poll-unavailable";
import { TopBar } from "@/components/top-bar";
import { adminCookie } from "@/lib/api";
import { getJoinBase } from "@/lib/join-url";
import { getSnapshot, verifyAdmin } from "@/lib/polls";
import { codeSchema } from "@/lib/schemas";

export const metadata: Metadata = { title: "Résultats en direct" };

export default function LivePage({ params }: PageProps<"/p/[code]/live">) {
  return (
    <Suspense fallback={<LiveSkeleton />}>
      <LiveLoader params={params} />
    </Suspense>
  );
}

async function LiveLoader({ params }: { params: PageProps<"/p/[code]/live">["params"] }) {
  const parsed = codeSchema.safeParse((await params).code);
  if (!parsed.success) notFound();
  const code = parsed.data;

  const jar = await cookies();
  const data = await Promise.all([getSnapshot(code), verifyAdmin(code, jar.get(adminCookie(code))?.value)]).catch(
    () => null,
  );
  if (!data) return <PollUnavailable reason="redis" />;
  const [snapshot, isAdmin] = data;
  if (!snapshot) return <PollUnavailable reason="missing" code={code} />;

  const base = await getJoinBase();
  const joinUrl = `${base}/p/${code}`;
  const qrSvg = await QRCode.toString(joinUrl, {
    type: "svg",
    margin: 0,
    errorCorrectionLevel: "M",
    color: { dark: "#141a2e", light: "#ffffff" },
  });

  return (
    <LiveView initial={snapshot} isAdmin={isAdmin} joinUrl={joinUrl} joinHost={base.replace(/^https?:\/\//, "")} qrSvg={qrSvg} />
  );
}

function LiveSkeleton() {
  return (
    <div className="flex min-h-dvh flex-col" aria-busy="true">
      <TopBar />
      <div className="mx-auto w-full max-w-[1440px] px-5 py-12 sm:px-10">
        <div className="h-5 w-56 animate-pulse rounded bg-glaze-2" />
        <div className="mt-5 h-12 w-2/3 animate-pulse rounded bg-glaze-2" />
        <div className="mt-12 flex flex-col gap-6">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-7 animate-pulse rounded bg-glaze-2" style={{ width: `${70 - i * 18}%` }} />
          ))}
        </div>
      </div>
    </div>
  );
}
