// Deterministic generator for data/ridgeline_export.csv (fictional data).
import { writeFileSync } from "node:fs";
let seed = 42;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const cities = ["Denver", "Calgary", "Dallas", "Phoenix", "Salt Lake City", "Boise", "Omaha", "Vancouver"];
const carriers = ["Swift Haul", "NorthStar Freight", "Mesa Logistics", "Prairie Line"];
const stats = ["DLVD", "Delivered", "In Transit", "in-transit", "BOOKED", "booked", "EXC", "Exception"];
const q = (s) => (/[",]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
const rows = [["Shpmt #", "dt", "del_dt", "loc", "wt", "amt", "carrier_nm", "stat", "notes"]];
for (let i = 1; i <= 50; i++) {
  const d = 1 + Math.floor(rnd() * 27), m = 3 + Math.floor(rnd() * 3);
  const iso = `2026-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const us = `${String(m).padStart(2, "0")}/${String(d).padStart(2, "0")}/2026`;
  const mon = ["Jan","Feb","Mar","Apr","May","Jun"][m - 1];
  const dt = i % 3 === 0 ? us : i % 3 === 1 ? iso : `${d} ${mon} 2026`;
  const st = pick(stats);
  const delivered = /dlvd|deliv/i.test(st);
  const dd = delivered ? `2026-${String(m).padStart(2, "0")}-${String(Math.min(d + 2, 28)).padStart(2, "0")}` : "";
  let from = pick(cities), to = pick(cities); if (to === from) to = cities[(cities.indexOf(from) + 1) % cities.length];
  const loc = JSON.stringify({ from: { city: from }, to: { city: to } });
  const w = 200 + Math.floor(rnd() * 3800);
  const wt = i % 7 === 0 ? "" : i % 4 === 0 ? `${w.toLocaleString("en-US")} lb` : String(w);
  const a = (300 + rnd() * 2700).toFixed(2);
  const amt = i % 9 === 0 ? "" : i % 5 === 0 ? `CAD ${a}` : i % 2 === 0 ? `$${Number(a).toLocaleString("en-US", { minimumFractionDigits: 2 })}` : a;
  const notes = i % 6 === 0 ? `Call ${pick(["Jenkins Co", "Bluebird Foods", "Harlow Ltd"])} before pickup` : "";
  const id = i === 17 ? "" : `RF-${String(1000 + i)}`;
  rows.push([id, i === 23 ? "TBD" : dt, dd, loc, wt, amt, pick(carriers), st, notes]);
}
writeFileSync(new URL("../data/ridgeline_export.csv", import.meta.url), rows.map((r) => r.map(q).join(",")).join("\n") + "\n");
console.log("rows", rows.length - 1);
