import { Mapping, TargetRow, TARGET_FIELDS, Transform } from "./schema";

export const THRESHOLD = 0.8;
export type Raw = Record<string, string>;

/** Minimal RFC-4180 CSV parser (quotes, escaped quotes, commas in fields). */
export function parseCsv(text: string): Raw[] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') inQ = false;
      else cell += c;
    } else if (c === '"') inQ = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((v) => v !== "")) rows.push(row);
      row = [];
    } else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows;
  if (!head) return [];
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? "").trim()])));
}

export type Profile = { column: string; nullRate: number; looksJson: boolean; samples: string[] };
export function profile(rows: Raw[]): Profile[] {
  const cols = rows.length ? Object.keys(rows[0]) : [];
  return cols.map((column) => {
    const vals = rows.map((r) => r[column] ?? "");
    const filled = vals.filter((v) => v !== "");
    return {
      column,
      nullRate: rows.length ? 1 - filled.length / rows.length : 0,
      looksJson: filled.length > 0 && filled.every((v) => v.startsWith("{")),
      samples: [...new Set(filled)].slice(0, 8),
    };
  });
}

/** Code decides what needs a human: model confidence OR deterministic data rules. */
export function flagReasons(m: Mapping, p: Profile | undefined): string[] {
  const r: string[] = [];
  if (m.confidence < THRESHOLD) r.push(`confidence ${m.confidence.toFixed(2)} < ${THRESHOLD}`);
  if (p && p.nullRate > 0.1) r.push(`${Math.round(p.nullRate * 100)}% empty`);
  if (p?.looksJson) r.push("nested JSON column");
  return r;
}

const MONTHS: Record<string, string> = { jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06", jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12" };
const pad = (s: string) => s.padStart(2, "0");

export function parseDate(v: string): string | null {
  if (!v) return null;
  let m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return `${m[1]}-${pad(m[2])}-${pad(m[3])}`;
  m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); // US MM/DD/YYYY
  if (m) return `${m[3]}-${pad(m[1])}-${pad(m[2])}`;
  m = v.match(/^(\d{1,2}) ([A-Za-z]{3})[a-z]* (\d{4})$/);
  if (m && MONTHS[m[2].toLowerCase()]) return `${m[3]}-${MONTHS[m[2].toLowerCase()]}-${pad(m[1])}`;
  return null;
}

export function parseWeight(v: string, defaultUnit: "lb" | "kg"): number | null {
  const m = v.replace(/,/g, "").match(/^([\d.]+)\s*(lb|lbs|kg)?$/i);
  if (!m) return null;
  const n = Number(m[1]);
  const unit = (m[2] ?? defaultUnit).toLowerCase().startsWith("lb") ? "lb" : "kg";
  return Math.round((unit === "lb" ? n * 0.45359237 : n) * 10) / 10;
}

export function parseMoney(v: string, cadToUsd: number | null): number | null {
  const m = v.replace(/[$,\s]/g, "").match(/^(CAD|USD)?([\d.]+)$/i);
  if (!m) return null;
  const n = Number(m[2]);
  if (m[1]?.toUpperCase() === "CAD") return cadToUsd ? Math.round(n * cadToUsd * 100) / 100 : null;
  return n;
}

function getPath(v: string, path: string): string | null {
  try {
    let cur: unknown = JSON.parse(v);
    for (const k of path.replace(/^\$\.?/, "").split(".").filter(Boolean)) cur = (cur as Record<string, unknown>)?.[k];
    return typeof cur === "string" ? cur : null;
  } catch { return null; }
}

export function applyOne(t: Transform, v: string): unknown {
  switch (t.op) {
    case "copy": return v === "" ? null : v;
    case "parse_date": return parseDate(v);
    case "parse_weight": return parseWeight(v, t.default_unit);
    case "parse_money": return parseMoney(v, t.cad_to_usd);
    case "json_extract": return getPath(v, t.path);
    case "value_map": {
      const key = v.trim().toLowerCase();
      const hit = Object.entries(t.map).find(([k]) => k.trim().toLowerCase() === key);
      return hit ? hit[1] : null;
    }
  }
}

export type Result = { before: Raw; after: Record<string, unknown>; errors: string[] };

/** Applies approved mappings to every row with real code, then validates with zod. */
export function applyMappings(rows: Raw[], mappings: Mapping[]): { results: Result[]; failed: number; topReasons: [string, number][] } {
  const results = rows.map((before) => {
    const after: Record<string, unknown> = Object.fromEntries(TARGET_FIELDS.map((f) => [f, null]));
    for (const m of mappings) if (m.target) after[m.target] = applyOne(m.transform, before[m.source] ?? "");
    const parsed = TargetRow.safeParse(after);
    const errors = parsed.success ? [] : parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
    return { before, after, errors };
  });
  const counts = new Map<string, number>();
  for (const r of results) for (const e of r.errors) counts.set(e, (counts.get(e) ?? 0) + 1);
  const topReasons = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  return { results, failed: results.filter((r) => r.errors.length).length, topReasons };
}

/** Readable code view of the plan (shown in UI; the plan itself runs via applyOne). */
export function renderCode(mappings: Mapping[]): string {
  return mappings.filter((m) => m.target).map((m) => {
    const { op, ...args } = m.transform;
    const a = Object.keys(args).length ? `, ${JSON.stringify(args)}` : "";
    return `out.${m.target} = ${op}(row[${JSON.stringify(m.source)}]${a});`;
  }).join("\n");
}

/** Accepts CSV text or a JSON array of objects (nested values are kept as JSON strings). */
export function parseData(text: string): Raw[] {
  const t = text.trim();
  if (!t.startsWith("[")) return parseCsv(t + "\n");
  const arr = JSON.parse(t);
  if (!Array.isArray(arr)) throw new Error("JSON must be an array of objects");
  return arr.map((o: Record<string, unknown>) =>
    Object.fromEntries(Object.entries(o ?? {}).map(([k, v]) => [k, v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v).trim()])));
}
