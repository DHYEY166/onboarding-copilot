// Entry bundled for the Vercel Sandbox VM: reads /vercel/sandbox/input.json, runs the same
// deterministic transform + zod validation as the app, prints JSON to stdout.
import { readFileSync } from "node:fs";
import { applyMappings, parseData } from "../lib/transform";
const { csv, mappings } = JSON.parse(readFileSync("/vercel/sandbox/input.json", "utf8"));
process.stdout.write(JSON.stringify(applyMappings(parseData(csv), mappings)));
