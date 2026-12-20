/**
 * Fictional example: Mayor Ada of the invented town of Bramblewick signs a
 * harbour-wall decision. Consequences come back at +1/+3/+6/+12 months,
 * the harbourmaster remembers, and a follow-up choice opens.
 *
 * Run: node examples/city-builder.ts
 */
import { createLedger } from "../dist/index.js";

const ledger = createLedger({ seed: 42 });

const decision = ledger.recordDecision({
  title: "Build the harbour wall",
  actor: "Mayor Ada",
  preview: ["Costs 40 coins", "Fewer flooded cellars"],
});

ledger.scheduleRipples(decision.id, [1, 3, 6, 12], (delay) => ({
  kind: "harbour-report",
  payload: { month: delay },
  because: `because Mayor Ada signed the harbour wall (+${delay} months)`,
  memoryTags:
    delay === 6 ? [{ personId: "harbourmaster-tom", tag: "trusts-the-mayor" }] : [],
  followUp:
    delay === 12
      ? {
          id: "extend-wall",
          prompt: "The wall held. Extend it to the east pier?",
          choices: [
            { id: "extend", label: "Extend", schedule: { delay: 6, kind: "east-pier" } },
            { id: "hold", label: "Hold for now" },
          ],
        }
      : undefined,
}));

for (const month of [1, 3, 6, 12]) {
  const { reports } = ledger.advance(month);
  for (const report of reports) {
    console.log(`Month ${month}: ${report.because}`);
    if (report.followUp) console.log(`  Choice: ${report.followUp.prompt}`);
  }
}

console.log("Harbourmaster memory:", ledger.memoryTagsFor("harbourmaster-tom"));
ledger.closeDecision(decision.id, "Harbour protected, town grateful");
console.log("Decision closed:", ledger.decisions.get(decision.id)?.outcome);
