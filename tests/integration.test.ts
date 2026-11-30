import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MappingProposal } from "../lib/schema";
import { applyMappings, flagReasons, parseData, profile } from "../lib/transform";
import applyMapping from "../agent/tools/apply_mapping";

const rows = parseData(readFileSync("data/ridgeline_export.csv", "utf8"));
const { mappings } = MappingProposal.parse(JSON.parse(readFileSync("fixtures/step2-mapping.json", "utf8")));

test("sample CSV + saved mapping: >=7 flags, then approve + 0.73 rate -> 36 valid / 14 failed", () => {
  assert.equal(rows.length, 50);
  const prof = profile(rows);
  const flagged = mappings.filter((m) => flagReasons(m, prof.find((p) => p.column === m.source)).length);
  assert.ok(flagged.length >= 7, `flagged ${flagged.length}`);
  assert.equal(applyMappings(rows, mappings).failed, 22);
  const edited = mappings.map((m) => (m.transform.op === "parse_money" ? { ...m, transform: { op: "parse_money" as const, cad_to_usd: 0.73 } } : m));
  const r = applyMappings(rows, edited);
  assert.equal(rows.length - r.failed, 36);
  assert.equal(r.failed, 14);
});

test("apply_mapping approval policy: pauses on unapproved flags, passes when all approved", async () => {
  const request = (applyMapping as unknown as { approval: { request: (a: { toolInput: unknown }) => unknown } }).approval.request;
  const base = { dataset: "sample", mappings, approved_sources: [] as string[] };
  assert.equal(await request({ toolInput: base }), "user-approval");
  assert.equal(await request({ toolInput: { ...base, approved_sources: mappings.map((m) => m.source) } }), "not-applicable");
  assert.equal(await request({ toolInput: { ...base, dataset: "custom", approved_sources: mappings.map((m) => m.source) } }), "user-approval");
});
