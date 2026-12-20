# ripple-ledger

**Decisions that come back.** A tiny, framework-agnostic TypeScript library
for simulations, management/strategy/narrative games and AI-agent apps where
a signed decision should visibly return later — with a "because…" reason,
people who remember it, and a follow-up choice when it lands.

Zero runtime dependencies. Deterministic (seeded). Serializable with
corrupt-data quarantine.

> Status: 0.1.0 — GitHub launch. npm publish pending.

## 30-second example

```ts
import { createLedger } from "ripple-ledger";

const ledger = createLedger({ seed: 42 });

const decision = ledger.recordDecision({
  title: "Build the harbour wall",
  actor: "Mayor Ada",
  preview: ["Costs 40 coins", "Fewer flooded cellars"],
});

// Consequences come back at +1/+3/+6/+12 ticks (months, days, turns…)
ledger.scheduleRipples(decision.id, [1, 3, 6, 12], (delay) => ({
  kind: "harbour-report",
  because: `because Mayor Ada signed the harbour wall (+${delay} months)`,
  memoryTags:
    delay === 6 ? [{ personId: "harbourmaster-tom", tag: "trusts-the-mayor" }] : [],
}));

const { reports } = ledger.advance(6);
for (const report of reports) console.log(report.because);

console.log(ledger.memoryTagsFor("harbourmaster-tom"));
```

Run the full fictional example: `npm run example`
Run tests: `npm test` (Node ≥ 22.6 for the TypeScript-source tests)

## API

| Function | What it does |
|---|---|
| `createLedger({ seed, tick })` | New ledger; seeded RNG makes chance rolls reproducible |
| `ledger.recordDecision({ title, actor, at, preview, tags })` | Record a signed decision |
| `ledger.scheduleConsequence(id, { delay \| at, kind, payload, because, memoryTags, followUp, chance })` | Queue a delayed effect |
| `ledger.scheduleRipples(id, [1,3,6,12], make)` | Classic +1/+3/+6/+12 pattern |
| `ledger.advance(toTick)` | Land due consequences → `{ reports, skipped }`, deterministic order, never twice |
| `ledger.attribute(consequenceId)` | "because…" chain back to the decision |
| `ledger.memoryTagsFor(personId)` | What a person/faction remembers |
| `ledger.chooseFollowUp(consequenceId, choiceId)` | Answer a follow-up; may queue the next consequence |
| `ledger.closeDecision(id, outcome)` | Long-term closure; closed stays closed |
| `ledger.serialize()` / `deserializeLedger(json)` | Versioned save/load; corrupt entries quarantined, not erased |
| `memoryStorage()` / `webStorageAdapter(localStorage)` | Pluggable persistence with `saveLedger` / `loadLedger` |

## Concepts

See [docs/concepts.md](docs/concepts.md): decision → consequence →
attribution → memory → follow-up → closure.

## Roadmap / contributor territory

React/Vue/Svelte adapters, IndexedDB/SQLite storage, more examples
(space colony, startup sim, RPG faction), visualisation. See
[CONTRIBUTING.md](CONTRIBUTING.md) for good-first-issues.

## Licence

Apache-2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
