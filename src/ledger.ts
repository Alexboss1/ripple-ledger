import { SeededRng } from "./rng.js";
import type {
  AdvanceResult,
  Consequence,
  ConsequenceInput,
  Decision,
  DecisionInput,
  ExecutionReport,
  LedgerOptions,
  MemoryTag,
  SerializedLedger,
  Tick,
} from "./types.js";

export class Ledger {
  tick: Tick;
  readonly seed: number;
  rng: SeededRng;
  decisions = new Map<string, Decision>();
  consequences = new Map<string, Consequence>();
  memory: MemoryTag[] = [];
  choicesMade: Array<{ consequenceId: string; choiceId: string; at: Tick }> = [];
  counters = { decision: 0, consequence: 0, seq: 0 };

  constructor(options: LedgerOptions = {}) {
    this.seed = options.seed ?? 1;
    this.rng = new SeededRng(this.seed);
    this.tick = options.tick ?? 0;
  }

  recordDecision(input: DecisionInput): Decision {
    if (!input.title) throw new Error("recordDecision: title is required");
    const id = input.id ?? `decision-${++this.counters.decision}`;
    if (this.decisions.has(id)) throw new Error(`recordDecision: duplicate id "${id}"`);
    const decision: Decision = {
      id,
      title: input.title,
      actor: input.actor ?? null,
      at: input.at ?? this.tick,
      preview: [...(input.preview ?? [])],
      tags: [...(input.tags ?? [])],
      status: "open",
      outcome: null,
      closedAt: null,
    };
    this.decisions.set(id, decision);
    return decision;
  }

  scheduleConsequence(decisionId: string, input: ConsequenceInput): Consequence {
    const decision = this.decisions.get(decisionId);
    if (!decision) throw new Error(`scheduleConsequence: unknown decision "${decisionId}"`);
    if (decision.status === "closed") {
      throw new Error(`scheduleConsequence: decision "${decisionId}" is closed`);
    }
    if (input.at !== undefined && input.delay !== undefined) {
      throw new Error("scheduleConsequence: pass either `at` or `delay`, not both");
    }
    if (input.chance !== undefined && (input.chance < 0 || input.chance > 1)) {
      throw new Error("scheduleConsequence: chance must be between 0 and 1");
    }
    const at = input.at ?? decision.at + (input.delay ?? 0);
    const id = input.id ?? `consequence-${++this.counters.consequence}`;
    if (this.consequences.has(id)) {
      throw new Error(`scheduleConsequence: duplicate id "${id}"`);
    }
    const consequence: Consequence = {
      id,
      decisionId,
      at,
      kind: input.kind,
      payload: input.payload ?? null,
      because: input.because ?? null,
      memoryTags: (input.memoryTags ?? []).map((m) => ({ ...m })),
      followUp: input.followUp ?? null,
      chance: input.chance ?? null,
      status: "pending",
      seq: ++this.counters.seq,
    };
    this.consequences.set(id, consequence);
    return consequence;
  }

  /**
   * Convenience for the classic +1/+3/+6/+12 pattern (any delays work):
   * schedule one consequence per delay, built by `make(delay)`.
   */
  scheduleRipples(
    decisionId: string,
    delays: number[],
    make: (delay: number) => ConsequenceInput,
  ): Consequence[] {
    return delays.map((delay) =>
      this.scheduleConsequence(decisionId, { delay, ...make(delay) }),
    );
  }

  /**
   * Move the clock to `toTick` and land every pending consequence due by
   * then, in deterministic (tick, sequence) order. A consequence never
   * fires twice; chance rolls use the seeded RNG.
   */
  advance(toTick: Tick): AdvanceResult {
    if (toTick < this.tick) {
      throw new Error(`advance: cannot go backwards (${this.tick} -> ${toTick})`);
    }
    this.tick = toTick;
    const due = [...this.consequences.values()]
      .filter((c) => c.status === "pending" && c.at <= toTick)
      .sort((a, b) => a.at - b.at || a.seq - b.seq);

    const reports: ExecutionReport[] = [];
    const skipped: Consequence[] = [];

    for (const consequence of due) {
      if (consequence.chance !== null && this.rng.next() >= consequence.chance) {
        consequence.status = "skipped";
        skipped.push(consequence);
        continue;
      }
      consequence.status = "landed";
      const decision = this.decisions.get(consequence.decisionId) as Decision;
      for (const tag of consequence.memoryTags) {
        this.memory.push({
          personId: tag.personId,
          tag: tag.tag,
          decisionId: decision.id,
          consequenceId: consequence.id,
          at: consequence.at,
        });
      }
      reports.push({
        consequence,
        decision,
        because: consequence.because ?? `because of "${decision.title}"`,
        memoryTags: consequence.memoryTags,
        followUp: consequence.followUp,
        landedAt: consequence.at,
      });
    }
    return { tick: this.tick, reports, skipped };
  }

  /** "because…" attribution chain for a consequence, back to its decision. */
  attribute(consequenceId: string): string[] {
    const consequence = this.consequences.get(consequenceId);
    if (!consequence) throw new Error(`attribute: unknown consequence "${consequenceId}"`);
    const decision = this.decisions.get(consequence.decisionId) as Decision;
    const chain = [
      consequence.because ?? `because of "${decision.title}"`,
      `decision "${decision.title}" recorded at tick ${decision.at}` +
        (decision.actor ? ` by ${decision.actor}` : ""),
    ];
    if (decision.status === "closed") {
      chain.push(`closed at tick ${decision.closedAt}: ${decision.outcome}`);
    }
    return chain;
  }

  memoryTagsFor(personId: string): MemoryTag[] {
    return this.memory.filter((m) => m.personId === personId);
  }

  /**
   * Pick a follow-up choice on a landed consequence. If the choice carries
   * a `schedule`, that consequence is queued relative to the current tick.
   */
  chooseFollowUp(consequenceId: string, choiceId: string): Consequence | null {
    const consequence = this.consequences.get(consequenceId);
    if (!consequence) throw new Error(`chooseFollowUp: unknown consequence "${consequenceId}"`);
    if (consequence.status !== "landed" || !consequence.followUp) {
      throw new Error(`chooseFollowUp: consequence "${consequenceId}" has no open follow-up`);
    }
    if (this.choicesMade.some((c) => c.consequenceId === consequenceId)) {
      throw new Error(`chooseFollowUp: follow-up for "${consequenceId}" already answered`);
    }
    const choice = consequence.followUp.choices.find((c) => c.id === choiceId);
    if (!choice) throw new Error(`chooseFollowUp: unknown choice "${choiceId}"`);
    this.choicesMade.push({ consequenceId, choiceId, at: this.tick });
    if (!choice.schedule) return null;
    const input = { ...choice.schedule };
    if (input.at === undefined) {
      input.at = this.tick + (input.delay ?? 0);
      delete input.delay;
    }
    return this.scheduleConsequence(consequence.decisionId, input);
  }

  /** Long-term closure (+12-style legacy entry). Closed stays closed. */
  closeDecision(id: string, outcome: string): Decision {
    const decision = this.decisions.get(id);
    if (!decision) throw new Error(`closeDecision: unknown decision "${id}"`);
    if (decision.status === "closed") return decision;
    decision.status = "closed";
    decision.outcome = outcome;
    decision.closedAt = this.tick;
    return decision;
  }

  pending(): Consequence[] {
    return [...this.consequences.values()]
      .filter((c) => c.status === "pending")
      .sort((a, b) => a.at - b.at || a.seq - b.seq);
  }

  serialize(): string {
    const data: SerializedLedger = {
      version: 1,
      tick: this.tick,
      seed: this.seed,
      rngState: this.rng.state,
      counters: { ...this.counters },
      decisions: [...this.decisions.values()],
      consequences: [...this.consequences.values()],
      memory: this.memory,
      choicesMade: this.choicesMade,
    };
    return JSON.stringify(data);
  }
}

export function createLedger(options: LedgerOptions = {}): Ledger {
  return new Ledger(options);
}
