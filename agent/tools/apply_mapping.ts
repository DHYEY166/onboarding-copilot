import { defineTool } from "eve/tools";
import { z } from "zod";
import { SAMPLE_CSV } from "../../lib/sample-data";
import { Mapping } from "../../lib/schema";
import { THRESHOLD, applyMappings, flagReasons, parseData, profile } from "../../lib/transform";
import { rowsFromContext } from "../lib-data";

const Input = z.object({
  dataset: z.enum(["sample", "custom"]).describe("the 'dataset' value profile_columns returned"),
  mappings: z.array(Mapping),
  approved_sources: z.array(z.string()).describe("Source columns a person already approved. Leave empty unless told."),
});

const sampleProfile = profile(parseData(SAMPLE_CSV));
const flagged = (input: z.infer<typeof Input>) =>
  input.mappings.filter((m) => !input.approved_sources.includes(m.source) &&
    (input.dataset === "custom" ? m.confidence < THRESHOLD : flagReasons(m, sampleProfile.find((p) => p.column === m.source)).length));

export default defineTool({
  description: "Apply the proposed column mappings to every row with deterministic code and validate against the target schema. Returns valid/failed counts and top failure reasons.",
  inputSchema: Input,
  approval: {
    // Code, not the model, decides. Custom data always pauses for a person; the sample pauses when flagged mappings are unapproved.
    request: ({ toolInput }) => {
      const parsed = Input.safeParse(toolInput);
      if (!parsed.success) return { type: "denied", reason: "Invalid mapping input." };
      return parsed.data.dataset === "custom" || flagged(parsed.data).length ? "user-approval" : "not-applicable";
    },
    prompt: ({ input }) => {
      const f = flagged(input);
      return f.length
        ? `Approve ${f.map((m) => `${m.source}→${m.target ?? "drop"}`).join(", ")} and apply?`
        : `Apply ${input.mappings.length} mappings to the uploaded data?`;
    },
  },
  async execute({ mappings }, ctx) {
    const { rows } = rowsFromContext(ctx.messages);
    const r = applyMappings(rows, mappings);
    return { rowCount: rows.length, valid: rows.length - r.failed, failed: r.failed, topReasons: r.topReasons, sample: r.results.slice(0, 5).map((x) => x.after) };
  },
});
