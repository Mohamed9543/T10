import "server-only";
import { ZodError, type ZodType } from "zod";
import { AppError } from "./polls";
import { codeSchema } from "./schemas";

export const VOTER_COOKIE = "alm_voter";
export const adminCookie = (code: string) => `alm_admin_${code}`;

/** Centralised error → JSON response mapping for every route handler. */
export function errorResponse(err: unknown) {
  if (err instanceof AppError) {
    return Response.json({ error: err.message, ops: err.ops }, { status: err.status });
  }
  if (err instanceof ZodError) {
    return Response.json({ error: err.issues[0]?.message ?? "Requête invalide." }, { status: 400 });
  }
  const msg = err instanceof Error ? err.message : String(err);
  if (/ECONNREFUSED|Connection is closed|Stream isn't writeable|ENOTFOUND|max retries/i.test(msg)) {
    return Response.json(
      { error: "Redis est injoignable. Lancez « docker compose up -d » puis réessayez." },
      { status: 503 },
    );
  }
  console.error(err);
  return Response.json({ error: "Erreur interne du serveur." }, { status: 500 });
}

export async function parseJson<T>(req: Request, schema: ZodType<T>): Promise<T> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new AppError(400, "Corps JSON invalide.");
  }
  return schema.parse(body);
}

export function parseCode(raw: string) {
  const r = codeSchema.safeParse(raw);
  if (!r.success) throw new AppError(404, "Code de sondage invalide.");
  return r.data;
}

/** Best-effort client identifier for the creation rate limit. */
export function clientId(req: Request) {
  const fwd = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return fwd || req.headers.get("x-real-ip") || "local";
}

export const cookieBase = {
  httpOnly: true,
  sameSite: "lax" as const,
  path: "/",
  secure: process.env.NODE_ENV === "production",
};
