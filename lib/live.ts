import { generateText, Output } from "ai";
import type { z } from "zod";
import { FALLBACK_MODEL, MODEL } from "./config";

export type Trace = { model: string; ms: number; inputTokens?: number; outputTokens?: number; fallbackUsed: boolean };

/** One structured-output call through AI Gateway with a hard timeout; retries once on the fallback model. */
export async function structured<T extends z.ZodType>(route: string, schema: T, system: string, prompt: string): Promise<z.infer<T> & { _trace: Trace }> {
  const started = Date.now();
  let model = MODEL, fallbackUsed = false, r;
  try {
    r = await once(MODEL, schema, system, prompt, 35_000);
  } catch (e) {
    console.warn(JSON.stringify({ evt: "ai_call_fallback", route, from: MODEL, to: FALLBACK_MODEL, reason: (e as Error).message.slice(0, 200) }));
    model = FALLBACK_MODEL; fallbackUsed = true;
    r = await once(FALLBACK_MODEL, schema, system, prompt, 20_000);
  }
  const trace: Trace = { model, ms: Date.now() - started, inputTokens: r.usage?.inputTokens, outputTokens: r.usage?.outputTokens, fallbackUsed };
  console.log(JSON.stringify({ evt: "ai_call", route, ...trace }));
  return { ...(r.output as object), _trace: trace } as z.infer<T> & { _trace: Trace };
}

async function once<T extends z.ZodType>(model: string, schema: T, system: string, prompt: string, timeoutMs: number) {
  return generateText({
    model,
    system,
    prompt,
    output: Output.object({ schema }),
    abortSignal: AbortSignal.timeout(timeoutMs),
  });
}

export const errorResponse = (e: unknown) =>
  Response.json({ error: e instanceof Error ? e.message.slice(0, 300) : "Live call failed" }, { status: 502 });
