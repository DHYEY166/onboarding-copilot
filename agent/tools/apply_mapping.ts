import { defineTool } from "eve/tools";
import { z } from "zod";
import { SAMPLE_CSV } from "../../lib/sample-data";
import { Mapping } from "../../lib/schema";
import { applyMappings, flagReasons, parseCsv, profile } from "../../lib/transform";

const Input = z.object({
  mappings: z.array(Mapping),
  approved_sources: z.array(z.string()).describe("Source columns a person already approved. Leave empty unless told."),
});

const rows = parseCsv(SAMPLE_CSV);
const prof = profile(rows);
const flaggedUnapproved = (input: z.infer<typeof Input>) =>
  input.mappings.filter((m) => flagReasons(m, prof.find((p) => p.column === m.source)).length && !input.approved_sources.includes(m.source));

export default defineTool({
  description: "Apply the proposed column mappings to every row with deterministic code and validate against the target schema. Returns valid/failed counts and top failure reasons.",
  inputSchema: Input,
  approval: {
    // Code, not the model, decides: any flagged mapping not yet approved pauses the run for a person.
    request: ({ toolInput }) => {
      const parsed = Input.safeParse(toolInput);
      if (!parsed.success) return { type: "denied", reason: "Invalid mapping input." };
      return flaggedUnapproved(parsed.data).length ? "user-approval" : "not-applicable";
    },
    prompt: ({ input }) => `Approve ${flaggedUnapproved(input).map((m) => `${m.source}→${m.target ?? "drop"}`).join(", ")} and apply to ${rows.length} rows?`,
  },
  async execute({ mappings }) {
    const r = applyMappings(rows, mappings);
    return { rowCount: rows.length, valid: rows.length - r.failed, failed: r.failed, topReasons: r.topReasons, sample: r.results.slice(0, 5).map((x) => x.after) };
  },
});
