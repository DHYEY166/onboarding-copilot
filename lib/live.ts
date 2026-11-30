import { generateText, Output } from "ai";
import type { z } from "zod";
import { MODEL } from "./config";

/** One structured-output call through AI Gateway, temperature 0, hard timeout. Throws on failure. */
export async function structured<T extends z.ZodType>(schema: T, system: string, prompt: string, timeoutMs = 45_000): Promise<z.infer<T>> {
  const { output } = await generateText({
    model: MODEL,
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
