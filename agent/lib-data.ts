import { SAMPLE_CSV } from "../lib/sample-data";
import { parseData, type Raw } from "../lib/transform";

/** Finds customer data the UI sent inside <customer_data> tags; falls back to the sample export. */
export function rowsFromContext(messages: unknown): { rows: Raw[]; source: "custom" | "sample" } {
  const msgs = typeof messages === "function" ? (messages as () => unknown)() : messages;
  let found: string | null = null;
  const walk = (v: unknown): void => {
    if (found) return;
    if (typeof v === "string") { const m = v.match(/<customer_data>\n?([\s\S]*?)\n?<\/customer_data>/); if (m) found = m[1]; }
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  walk(msgs);
  if (found) { try { return { rows: parseData(found), source: "custom" }; } catch { /* fall through */ } }
  return { rows: parseData(SAMPLE_CSV), source: "sample" };
}
