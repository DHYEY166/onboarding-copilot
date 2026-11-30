import { defineAgent } from "eve";
import { FALLBACK_MODEL, MODEL } from "../lib/config";

export default defineAgent({
  model: MODEL,
  // AI Gateway falls back to the next model if the primary errors.
  modelOptions: { providerOptions: { gateway: { models: [FALLBACK_MODEL] } } },
});
