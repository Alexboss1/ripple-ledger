import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createLedger,
  deserializeLedger,
  loadLedger,
  memoryStorage,
  saveLedger,
} from "../dist/index.js";

test("delayed consequences land at +1/+3/+6/+12, in order, once only", () => {
  const ledger = createLedger({ seed: 42 });
  const decision = ledger.recordDecision({ title: "Build the harbour wall", actor: "Mayor Ada" });
  ledger.scheduleRipples(decision.id, [1, 3, 6, 12], (delay) => ({
    kind: "report",
    because: `because the harbour wall decision (+${delay})`,
  }));

  assert.equal(ledger.advance(0).reports.length, 0);
  assert.deepEqual(ledger.advance(1).reports.map((r) => r.landedAt), [1]);
  assert.deepEqual(ledger.advance(6).reports.map((r) => r.landedAt), [3, 6]);
  assert.deepEqual(ledger.advance(12).reports.map((r) => r.landedAt), [12]);
  // Never fires twice.
  assert.equal(ledger.advance(99).reports.length, 0);
  assert.equal(ledger.pending().length, 0);
});

test("because-attribution chains back to the decision", () => {
  const ledger = createLedger();
  const d = ledger.recordDecision({ title: "Plant the orchard", actor: "Farmer Jo", at: 2 });
  const c = ledger.scheduleConsequence(d.id, {
    delay: 6,
    kind: "harvest",
    because: "because the orchard was planted",
  });
  const chain = ledger.attribute(c.id);
  assert.match(chain[0], /orchard was planted/);
  assert.match(chain[1], /Plant the orchard.*tick 2.*Farmer Jo/);
});

test("memory tags are written when consequences land", () => {
  const ledger = createLedger();
  const d = ledger.recordDecision({ title: "Fund the library" });
  ledger.scheduleConsequence(d.id, {
    delay: 3,
    kind: "opening",
    memoryTags: [{ personId: "librarian-mia", tag: "grateful" }],
  });
  assert.equal(ledger.memoryTagsFor("librarian-mia").length, 0);
  ledger.advance(3);
  const tags = ledger.memoryTagsFor("librarian-mia");
  assert.equal(tags.length, 1);
  assert.equal(tags[0].tag, "grateful");
  assert.equal(tags[0].at, 3);
});

test("follow-up choice schedules its consequence and answers only once", () => {
  const ledger = createLedger();
  const d = ledger.recordDecision({ title: "Open the market square" });
  const c = ledger.scheduleConsequence(d.id, {
    delay: 1,
    kind: "crowds",
    followUp: {
      id: "stalls",
      prompt: "Stallholders want more space. Expand?",
      choices: [
        { id: "expand", label: "Expand", schedule: { delay: 2, kind: "expansion" } },
        { id: "hold", label: "Hold" },
      ],
    },
  });
  const { reports } = ledger.advance(1);
  assert.equal(reports[0].followUp?.prompt, "Stallholders want more space. Expand?");
  const queued = ledger.chooseFollowUp(c.id, "expand");
  assert.equal(queued?.kind, "expansion");
  assert.equal(queued?.at, 3);
  assert.throws(() => ledger.chooseFollowUp(c.id, "hold"), /already answered/);
  assert.deepEqual(ledger.advance(3).reports.map((r) => r.consequence.kind), ["expansion"]);
});

test("seeded chance is deterministic across identical runs", () => {
  const run = () => {
    const ledger = createLedger({ seed: 7 });
    const d = ledger.recordDecision({ title: "Sow experimental seeds" });
    for (let i = 0; i < 20; i++) {
      ledger.scheduleConsequence(d.id, { delay: 1, kind: `plot-${i}`, chance: 0.5 });
    }
    const { reports, skipped } = ledger.advance(1);
    return { landed: reports.length, skipped: skipped.length };
  };
  assert.deepEqual(run(), run());
  const { landed, skipped } = run();
  assert.equal(landed + skipped, 20);
});

test("closed decisions stay closed and reject new consequences", () => {
  const ledger = createLedger();
  const d = ledger.recordDecision({ title: "Restore the lighthouse" });
  ledger.advance(12);
  ledger.closeDecision(d.id, "Guiding ships again");
  assert.equal(ledger.closeDecision(d.id, "changed").outcome, "Guiding ships again");
  assert.throws(
    () => ledger.scheduleConsequence(d.id, { delay: 1, kind: "late" }),
    /is closed/,
  );
});

test("serialize/deserialize round-trips state including RNG", () => {
  const ledger = createLedger({ seed: 99 });
  const d = ledger.recordDecision({ title: "Dig the canal" });
  ledger.scheduleConsequence(d.id, { delay: 5, kind: "water", chance: 0.5 });
  ledger.advance(2);

  const { ledger: restored, quarantined } = deserializeLedger(ledger.serialize());
  assert.equal(quarantined.length, 0);
  assert.equal(restored.tick, 2);
  assert.deepEqual(
    restored.advance(5).reports.map((r) => r.consequence.kind),
    ledger.advance(5).reports.map((r) => r.consequence.kind),
  );
});

test("corrupt entries are quarantined, valid ones survive", () => {
  const ledger = createLedger();
  const d = ledger.recordDecision({ title: "Pave the lane" });
  ledger.scheduleConsequence(d.id, { delay: 1, kind: "dust" });
  const data = JSON.parse(ledger.serialize());
  data.decisions.push({ id: 123, title: null });
  data.consequences.push({ id: "orphan", decisionId: "ghost", at: 1, kind: "x", status: "pending" });
  data.memory.push({ nope: true });

  const { ledger: restored, quarantined } = deserializeLedger(JSON.stringify(data));
  assert.equal(restored.decisions.size, 1);
  assert.equal(restored.consequences.size, 1);
  assert.equal(quarantined.length, 3);
  assert.equal(deserializeLedger("not json").quarantined[0].kind, "root");
});

test("storage adapter save/load", () => {
  const adapter = memoryStorage();
  const ledger = createLedger({ seed: 3 });
  ledger.recordDecision({ title: "Light the beacon" });
  saveLedger(adapter, "save-1", ledger);
  const loaded = loadLedger(adapter, "save-1");
  assert.equal(loaded?.ledger.decisions.size, 1);
  assert.equal(loadLedger(adapter, "missing"), null);
});

test("advance cannot go backwards; duplicate ids rejected", () => {
  const ledger = createLedger();
  ledger.recordDecision({ id: "a", title: "First" });
  assert.throws(() => ledger.recordDecision({ id: "a", title: "Again" }), /duplicate/);
  ledger.advance(5);
  assert.throws(() => ledger.advance(4), /backwards/);
});
