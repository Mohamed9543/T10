import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { cookieBase, errorResponse, parseCode, parseJson, VOTER_COOKIE } from "@/lib/api";
import { broadcast } from "@/lib/live";
import { castVote } from "@/lib/polls";
import { voteSchema } from "@/lib/schemas";

/** POST /api/polls/:code/vote — one vote per browser, enforced by Redis (SADD in a Lua script). */
export async function POST(req: Request, ctx: RouteContext<"/api/polls/[code]/vote">) {
  try {
    const code = parseCode((await ctx.params).code);
    const { option } = await parseJson(req, voteSchema);

    const jar = await cookies();
    let voterId = jar.get(VOTER_COOKIE)?.value;
    if (!voterId || !/^[0-9a-f-]{36}$/.test(voterId)) {
      voterId = randomUUID();
      jar.set(VOTER_COOKIE, voterId, { ...cookieBase, maxAge: 60 * 60 * 24 * 365 });
    }

    const { ops } = await castVote(code, voterId, option);
    const { snapshot, ops: allOps } = await broadcast(code, "vote", ops);
    return Response.json({ snapshot, ops: allOps, option });
  } catch (err) {
    return errorResponse(err);
  }
}
