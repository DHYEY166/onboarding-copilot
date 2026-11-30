import { Sandbox } from "@vercel/sandbox";
import { z } from "zod";
import { Mapping } from "@/lib/schema";
import { SAMPLE_CSV } from "@/lib/sample-data";
import { RUNNER_JS } from "@/lib/runner-bundle";
import { applyMappings, parseCsv } from "@/lib/transform";

export const maxDuration = 60;
const Body = z.object({ mappings: z.array(Mapping) });
type Out = ReturnType<typeof applyMappings>;

/** Runs the deterministic transform + validation in an isolated Vercel Sandbox (no network). */
async function runInSandbox(mappings: Mapping[]): Promise<Out> {
  const sandbox = await Sandbox.create({ resources: { vcpus: 1 }, timeout: 60_000, persistent: false, networkPolicy: "deny-all" });
  try {
    await sandbox.writeFiles([
      { path: "/vercel/sandbox/runner.js", content: Buffer.from(RUNNER_JS) },
      { path: "/vercel/sandbox/input.json", content: Buffer.from(JSON.stringify({ csv: SAMPLE_CSV, mappings })) },
    ]);
    const r = await sandbox.runCommand("node", ["/vercel/sandbox/runner.js"]);
    if (r.exitCode !== 0) throw new Error(`runner exit ${r.exitCode}: ${(await r.stderr()).slice(0, 300)}`);
    return JSON.parse(await r.stdout()) as Out;
  } finally {
    await sandbox.stop().catch(() => {});
  }
}

const timeout = (ms: number) => new Promise<never>((_, rej) => setTimeout(() => rej(new Error(`sandbox timed out after ${ms}ms`)), ms));

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid mappings" }, { status: 400 });
  const started = Date.now();
  try {
    const out = await Promise.race([runInSandbox(parsed.data.mappings), timeout(25_000)]);
    return Response.json({ ...out, ranIn: "sandbox", ms: Date.now() - started });
  } catch (e) {
    // Automatic fallback: same code, in-process. The UI shows which one ran and why.
    const out = applyMappings(parseCsv(SAMPLE_CSV), parsed.data.mappings);
    return Response.json({ ...out, ranIn: "in-process", fallbackReason: (e as Error).message, ms: Date.now() - started });
  }
}
