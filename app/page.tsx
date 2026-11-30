import Copilot from "./copilot";
import { SAMPLE_CSV, TRANSCRIPT } from "@/lib/sample-data";
import schema from "@/data/target-schema.json";
import step1 from "@/fixtures/step1-discovery.json";
import step2 from "@/fixtures/step2-mapping.json";
import step3 from "@/fixtures/step3-terms.json";
import { Discovery, MappingProposal, Terms } from "@/lib/schema";

// Fixtures are validated against the same zod contracts the live path uses.
const fixtures = { step1: Discovery.parse(step1), step2: MappingProposal.parse(step2), step3: Terms.parse(step3) };

export default function Page() {
  return <Copilot transcript={TRANSCRIPT.trimEnd()} csv={SAMPLE_CSV} schema={schema} fixtures={fixtures} />;
}
