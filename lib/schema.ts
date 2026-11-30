import { z } from "zod";

export const STATUS = ["booked", "in_transit", "delivered", "exception"] as const;
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "date must be YYYY-MM-DD");

/** Target row contract. Validation of transformed rows uses this, never the model. */
export const TargetRow = z.object({
  shipment_id: z.string({ error: "shipment_id is missing" }).min(1, "shipment_id is missing"),
  pickup_date: z.string({ error: "pickup_date missing or unparseable" }).regex(/^\d{4}-\d{2}-\d{2}$/),
  delivery_date: isoDate.nullable(),
  origin_city: z.string().min(1, "origin_city is required"),
  destination_city: z.string().min(1, "destination_city is required"),
  weight_kg: z.number({ error: "weight_kg must be a number" }).positive("weight_kg must be > 0"),
  freight_cost_usd: z.number({ error: "freight_cost_usd must be a number" }).nonnegative(),
  carrier: z.string().min(1, "carrier is required"),
  status: z.enum(STATUS, { error: "status must be booked | in_transit | delivered | exception" }),
});
export type TargetRow = z.infer<typeof TargetRow>;
export const TARGET_FIELDS = Object.keys(TargetRow.shape) as (keyof TargetRow)[];

/** Step 1 output contract. Every item cites transcript line numbers. */
const Cite = z.array(z.number().int()).describe("transcript line numbers");
export const Discovery = z.object({
  requirements: z.array(z.object({
    id: z.string(), description: z.string(), priority: z.enum(["must", "should", "could"]),
    kind: z.enum(["functional", "non_functional"]), lines: Cite,
  })),
  ambiguities: z.array(z.object({
    id: z.string(), type: z.enum(["vague", "contradiction", "never_stated"]),
    point: z.string(), why_it_matters: z.string(), question: z.string(), lines: Cite,
  })),
  risks: z.array(z.object({
    id: z.string(), description: z.string(), severity: z.enum(["low", "medium", "high"]), lines: Cite,
  })),
});
export type Discovery = z.infer<typeof Discovery>;

/** Step 2 mapping contract. The model may only choose from these named transforms. */
export const Transform = z.discriminatedUnion("op", [
  z.object({ op: z.literal("copy") }),
  z.object({ op: z.literal("parse_date") }).describe("parses YYYY-MM-DD, MM/DD/YYYY and '2 Mar 2026' to YYYY-MM-DD"),
  z.object({ op: z.literal("parse_weight"), default_unit: z.enum(["lb", "kg"]) }),
  z.object({ op: z.literal("parse_money"), cad_to_usd: z.number().positive().nullable().describe("null unless the customer gave an FX rate") }),
  z.object({ op: z.literal("json_extract"), path: z.string().describe("dot path inside the JSON value, e.g. from.city") }),
  z.object({ op: z.literal("value_map"), map: z.record(z.string(), z.string()).describe("raw source value -> target value; list every distinct raw value") }),
]);
export type Transform = z.infer<typeof Transform>;

export const Mapping = z.object({
  source: z.string(),
  target: z.enum(TARGET_FIELDS as [string, ...string[]]).nullable(),
  transform: Transform,
  description: z.string(),
  confidence: z.number().min(0).max(1),
  reason: z.string(),
});
export type Mapping = z.infer<typeof Mapping>;
export const MappingProposal = z.object({ mappings: z.array(Mapping) });

/** Step 3 terminology: the customer's own words for the dashboard. */
export const Terms = z.object({
  title: z.string(), entity: z.string(), lane: z.string(), spend: z.string(),
  status_labels: z.record(z.string(), z.string()),
});
export type Terms = z.infer<typeof Terms>;
