import { generateText, Output } from "ai";
import type { z } from "zod";
import { FALLBACK_MODEL, MODEL } from "./config";

/** One structured-output call through AI Gateway, temperature 0, hard timeout. Throws on failure. */
export async function structured<T extends z.ZodType>(schema: T, system: string, prompt: string): Promise<z.infer<T>> {
  try {
    return await once(MODEL, schema, system, prompt, 35_000);
  } catch (e) {
    console.warn(`primary model failed, retrying on ${FALLBACK_MODEL}:`, (e as Error).message);
    return await once(FALLBACK_MODEL, schema, system, prompt, 20_000);
  }
}

async function once<T extends z.ZodType>(model: string, schema: T, system: string, prompt: string, timeoutMs: number): Promise<z.infer<T>> {
  const { output } = await generateText({
    model,
    temperature: 0,
    system,
    prompt,
    output: Output.object({ schema }),
    abortSignal: AbortSignal.timeout(timeoutMs),
  });
  return output as z.infer<T>;
}

export const errorResponse = (e: unknown) =>
  Response.json({ error: e instanceof Error ? e.message.slice(0, 300) : "Live call failed" }, { status: 502 });
