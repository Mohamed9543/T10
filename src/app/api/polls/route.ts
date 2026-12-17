import { cookies } from "next/headers";
import { connection } from "next/server";
import { adminCookie, clientId, cookieBase, errorResponse, parseJson } from "@/lib/api";
import { broadcast } from "@/lib/live";
import { createPoll, listPolls } from "@/lib/polls";
import { createPollSchema } from "@/lib/schemas";

/** GET /api/polls — most active polls (sorted set polls:trending). */
export async function GET() {
  await connection();
  try {
    return Response.json({ polls: await listPolls() });
  } catch (err) {
    return errorResponse(err);
  }
}

/** POST /api/polls — create a poll; the presenter receives an httpOnly admin cookie. */
export async function POST(req: Request) {
  try {
    const input = await parseJson(req, createPollSchema);
    const { code, adminToken, ops } = await createPoll(input, clientId(req));
    const jar = await cookies();
    jar.set(adminCookie(code), adminToken, { ...cookieBase, maxAge: 60 * 60 * 26 });
    const { ops: allOps } = await broadcast(code, "created", ops);
    return Response.json({ code, ops: allOps }, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}
