#!/usr/bin/env node
/**
 * Simulates a class voting at the same instant, to show that Redis counts exactly.
 *
 *   npm run simulate -- K7M2Q 40
 *
 * Fires N votes in parallel (each with its own voter cookie), then makes every
 * voter try again. Expected result: N accepted, N rejected as duplicates,
 * and the poll total equal to N.
 */
import { randomUUID } from "node:crypto";

const [code, nArg = "30", base = process.env.APP_URL ?? "http://localhost:3000"] = process.argv.slice(2);
if (!code) {
  console.error("Usage: npm run simulate -- <CODE> [nombre] [url]");
  process.exit(1);
}
const n = Number(nArg);

const pollRes = await fetch(`${base}/api/polls/${code}`);
if (!pollRes.ok) {
  console.error((await pollRes.json()).error);
  process.exit(1);
}
const { snapshot } = await pollRes.json();
const before = snapshot.total;
const optionCount = snapshot.options.length;
// Skewed distribution so the ranking moves on screen.
const weights = snapshot.options.map((_, i) => optionCount - i);
const pick = () => {
  let r = Math.random() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < weights.length; i++) if ((r -= weights[i]) < 0) return i;
  return 0;
};

const voters = Array.from({ length: n }, () => randomUUID());
const vote = (id) =>
  fetch(`${base}/api/polls/${code}/vote`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: `alm_voter=${id}` },
    body: JSON.stringify({ option: pick() }),
  }).then((r) => r.status);

console.log(`→ ${n} votes simultanés sur « ${snapshot.question} »`);
const t0 = performance.now();
const first = await Promise.all(voters.map(vote));
const ms = Math.round(performance.now() - t0);
console.log(`  acceptés : ${first.filter((s) => s === 200).length}/${n} en ${ms} ms`);

console.log(`→ les mêmes ${n} personnes revotent (doit être refusé)`);
const second = await Promise.all(voters.map(vote));
console.log(`  refusés (409) : ${second.filter((s) => s === 409).length}/${n}`);

const after = (await (await fetch(`${base}/api/polls/${code}`)).json()).snapshot.total;
const ok = after - before === first.filter((s) => s === 200).length;
console.log(`→ total : ${before} → ${after} ${ok ? "✔ aucun vote perdu ni compté deux fois" : "✘ incohérence"}`);
process.exit(ok ? 0 : 1);
