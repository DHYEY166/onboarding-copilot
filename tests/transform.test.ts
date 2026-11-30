import { test } from "node:test";
import assert from "node:assert/strict";
import { THRESHOLD, applyOne, flagReasons, parseData, parseDate, parseMoney, parseWeight, profile } from "../lib/transform";
import { TargetRow, type Mapping } from "../lib/schema";

test("parse_date handles ISO, US slash and '2 Mar 2026' formats", () => {
  assert.equal(parseDate("2026-04-16"), "2026-04-16");
  assert.equal(parseDate("05/03/2026"), "2026-05-03");
  assert.equal(parseDate("2 Mar 2026"), "2026-03-02");
  assert.equal(parseDate(""), null);
  assert.equal(parseDate("not a date"), null);
});

test("parse_weight converts lb to kg and respects explicit units", () => {
  assert.equal(parseWeight("2,668 lb", "kg"), 1210.2);
  assert.equal(parseWeight("2393", "lb"), 1085.4);
  assert.equal(parseWeight("500 kg", "lb"), 500);
  assert.equal(parseWeight("", "lb"), null);
});

test("parse_money strips $ and commas; CAD needs a rate", () => {
  assert.equal(parseMoney("$1,277.09", null), 1277.09);
  assert.equal(parseMoney("CAD 1798.89", null), null);
  assert.equal(parseMoney("CAD 1798.89", 0.73), 1313.19);
});

test("json_extract pulls a dot path out of a JSON column", () => {
  const loc = JSON.stringify({ from: { city: "Boise" }, to: { city: "Denver" } });
  assert.equal(applyOne({ op: "json_extract", path: "from.city" }, loc), "Boise");
  assert.equal(applyOne({ op: "json_extract", path: "$.to.city" }, loc), "Denver");
  assert.equal(applyOne({ op: "json_extract", path: "from.city" }, "not json"), null);
});

test("value_map is case-insensitive and returns null for unknown values", () => {
  const t = { op: "value_map" as const, map: { dlvd: "delivered", "in transit": "in_transit" } };
  assert.equal(applyOne(t, "DLVD"), "delivered");
  assert.equal(applyOne(t, "In Transit"), "in_transit");
  assert.equal(applyOne(t, "lost"), null);
});

test("flagReasons: confidence threshold and data-quality rules", () => {
  const m = (confidence: number, source = "c"): Mapping => ({ source, target: "carrier", transform: { op: "copy" }, description: "", confidence, reason: "" });
  const clean = profile(parseData("c\na\nb\nc\nd\ne\nf\ng\nh\ni\nj\n"))[0];
  assert.deepEqual(flagReasons(m(0.95), clean), []);
  assert.ok(flagReasons(m(THRESHOLD - 0.01), clean).length > 0, "below threshold flags");
  const empty = profile(parseData("c,k\na,1\n,2\n,3\n,4\nb,5\n"))[0];
  assert.ok(flagReasons(m(0.95), empty).some((r) => /empty/.test(r)), "high null rate flags");
  const json = profile(parseData('c\n"{""a"":1}"\n"{""a"":2}"\n'))[0];
  assert.ok(flagReasons(m(0.95), json).some((r) => /JSON/i.test(r)), "nested JSON flags");
});

test("TargetRow validation accepts a good row and rejects bad ones", () => {
  const good = { shipment_id: "RF-1", pickup_date: "2026-05-01", delivery_date: null, origin_city: "Boise", destination_city: "Denver", weight_kg: 10, freight_cost_usd: 5, carrier: "X", status: "booked" };
  assert.ok(TargetRow.safeParse(good).success);
  assert.ok(!TargetRow.safeParse({ ...good, weight_kg: null }).success);
  assert.ok(!TargetRow.safeParse({ ...good, status: "lost" }).success);
  assert.ok(!TargetRow.safeParse({ ...good, pickup_date: "05/01/2026" }).success);
});
