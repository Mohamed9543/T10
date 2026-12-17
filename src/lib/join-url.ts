import "server-only";
import { networkInterfaces } from "node:os";
import { headers } from "next/headers";

/**
 * Base URL participants should open on their phone.
 * `localhost` is useless to a phone, so it is swapped for the PC's LAN IPv4.
 * PUBLIC_URL overrides everything (e.g. a tunnel).
 */
export async function getJoinBase() {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? "http";
  const [hostname, port] = host.split(":");
  if (hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]") {
    const lan = lanIPv4();
    if (lan) return `${proto}://${lan}${port ? `:${port}` : ""}`;
  }
  return `${proto}://${host}`;
}

function lanIPv4() {
  const candidates: string[] = [];
  for (const list of Object.values(networkInterfaces())) {
    for (const a of list ?? []) {
      if (a.family === "IPv4" && !a.internal) candidates.push(a.address);
    }
  }
  // Prefer typical home/school ranges over virtual adapters (WSL, Docker).
  return (
    candidates.find((ip) => ip.startsWith("192.168.")) ??
    candidates.find((ip) => ip.startsWith("10.")) ??
    candidates.find((ip) => /^172\.(1[6-9]|2\d|3[01])\./.test(ip) && !ip.startsWith("172.17.")) ??
    candidates[0]
  );
}
