import { defineTool } from "eve/tools";
import { z } from "zod";
import schema from "../../data/target-schema.json";
import { profile } from "../../lib/transform";
import { rowsFromContext } from "../lib-data";

export default defineTool({
  description: "Profile the customer's data export (the <customer_data> in the conversation, or the sample export if none): column names, empty rate and sample values, plus the target schema (types, required flags, allowed enum values). Call this first.",
  inputSchema: z.object({}),
  async execute(_input, ctx) {
    const { rows, source } = rowsFromContext(ctx.messages);
    return { dataset: source, rowCount: rows.length, columns: profile(rows), targetSchema: schema.fields };
  },
});
