import { cookies } from "next/headers";
import { adminCookie, errorResponse, parseCode, VOTER_COOKIE } from "@/lib/api";
import { AppError, getSnapshot, hasVoted, verifyAdmin } from "@/lib/polls";

/** GET /api/polls/:code — full snapshot + whether this browser voted / owns the poll. */
export async function GET(_req: Request, ctx: RouteContext<"/api/polls/[code]">) {
  try {
    const code = parseCode((await ctx.params).code);
    const jar = await cookies();
    const [snapshot, voted, isAdmin] = await Promise.all([
      getSnapshot(code),
      hasVoted(code, jar.get(VOTER_COOKIE)?.value),
      verifyAdmin(code, jar.get(adminCookie(code))?.value),
    ]);
    if (!snapshot) throw new AppError(404, "Ce sondage n’existe pas ou a expiré.");
    return Response.json({ snapshot, hasVoted: voted, isAdmin });
  } catch (err) {
    return errorResponse(err);
  }
}
