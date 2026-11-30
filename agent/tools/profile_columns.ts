import { defineTool } from "eve/tools";
import { z } from "zod";
import { SAMPLE_CSV } from "../../lib/sample-data";
import schema from "../../data/target-schema.json";
import { parseCsv, profile } from "../../lib/transform";

export default defineTool({
  description: "Profile the customer's CSV export: column names, empty rate and sample values, plus the target schema (types, required flags, allowed enum values). Call this first.",
  inputSchema: z.object({}),
  async execute() {
    const rows = parseCsv(SAMPLE_CSV);
    return { rowCount: rows.length, columns: profile(rows), targetSchema: schema.fields };
  },
});
