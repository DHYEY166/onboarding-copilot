/**
 * Eval for Step 1: runs live discovery on every transcript and checks the output
 * deterministically against evals/gold.json (keyword sets for the planted traps).
 * Usage: npm run eval [-- https://deployed-url]
 */
import fs from "node:fs";
import { Discovery } from "../lib/schema";

const BASE = process.argv[2] ?? "https://onboarding-copilot-dvdesai06-5890s-projects.vercel.app";
type Gold = Record<string, { file: string; contradiction: string[]; never_stated: string[] }>;
const gold: Gold = JSON.parse(fs.readFileSync("evals/gold.json", "utf8"));
const hit = (text: string, kws: string[]) => kws.some((k) => text.toLowerCase().includes(k.toLowerCase()));

async function evalOne(id: string, g: Gold[string]) {
  const transcript = fs.readFileSync(g.file, "utf8").trimEnd();
  const nLines = transcript.split("\n").length;
  const t0 = Date.now();
  const res = await fetch(`${BASE}/api/discovery`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ transcript }) });
  const json = await res.json().catch(() => ({}));
  const ms = Date.now() - t0;
  const parsed = Discovery.safeParse(json);
  const checks: Record<string, boolean> = { schema_valid: res.ok && parsed.success, contradiction_found: false, never_stated_found: false, citations_valid: false };
  if (parsed.success) {
    const d = parsed.data;
    const txt = (a: (typeof d.ambiguities)[number]) => `${a.point} ${a.why_it_matters} ${a.question}`;
    checks.contradiction_found = d.ambiguities.some((a) => a.type === "contradiction" && hit(txt(a), g.contradiction));
    checks.never_stated_found = d.ambiguities.some((a) => a.type === "never_stated" && hit(txt(a), g.never_stated));
    const all = [...d.requirements, ...d.ambiguities, ...d.risks];
    checks.citations_valid = all.length > 0 && all.every((x) => x.lines.length > 0 && x.lines.every((l) => l >= 1 && l <= nLines));
  }
  return { id, ms, status: res.status, error: parsed.success ? undefined : (json.error ?? "schema mismatch"), trace: json._trace, checks };
}

async function main() {
const results = await Promise.all(Object.entries(gold).map(([id, g]) => evalOne(id, g)));
let pass = 0, total = 0;
console.log(`\nStep 1 eval against ${BASE}\n`);
for (const r of results) {
  const c = Object.values(r.checks); pass += c.filter(Boolean).length; total += c.length;
  console.log(`${c.every(Boolean) ? "PASS" : "FAIL"}  ${r.id.padEnd(20)} ${Object.entries(r.checks).map(([k, v]) => `${v ? "✓" : "✗"} ${k}`).join("  ")}  (${(r.ms / 1000).toFixed(1)}s)${r.error ? `  error: ${r.error}` : ""}`);
}
const transcriptsPassed = results.filter((r) => Object.values(r.checks).every(Boolean)).length;
console.log(`\nTotal: ${pass}/${total} checks, ${transcriptsPassed}/${results.length} transcripts fully passed`);
fs.writeFileSync("evals/latest.json", JSON.stringify({ ranAt: new Date().toISOString(), base: BASE, checksPassed: pass, checksTotal: total, transcriptsPassed, transcripts: results.length, results }, null, 2));
}
void main();
