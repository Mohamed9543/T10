import { cookies } from "next/headers";
import { adminCookie, errorResponse, parseCode } from "@/lib/api";
import { broadcast } from "@/lib/live";
import { AppError, closePoll, verifyAdmin } from "@/lib/polls";

/** POST /api/polls/:code/close — presenter ends the vote early (DEL of the TTL key). */
export async function POST(_req: Request, ctx: RouteContext<"/api/polls/[code]/close">) {
  try {
    const code = parseCode((await ctx.params).code);
    const jar = await cookies();
    if (!(await verifyAdmin(code, jar.get(adminCookie(code))?.value))) {
      throw new AppError(403, "Seul le créateur du sondage peut le clore.");
    }
    const { ops } = await closePoll(code);
    const { snapshot, ops: allOps } = await broadcast(code, "closed", ops);
    return Response.json({ snapshot, ops: allOps });
  } catch (err) {
    return errorResponse(err);
  }
}
