/**
 * ripple-ledger — decisions that come back.
 *
 * Core model: a decision is recorded once, consequences are scheduled at
 * future ticks (generic time units: months, days, turns — your call), and
 * when the clock advances the ledger reports what landed, why it landed
 * ("because…"), who remembers it (memory tags), and what choice it opens
 * next (follow-up choices).
 */

export type Tick = number;

export interface DecisionInput {
  /** Stable id. Auto-generated (`decision-1`, …) when omitted. */
  id?: string;
  title: string;
  /** Who signed / made the decision. Fictional in examples. */
  actor?: string;
  /** Tick the decision was made. Defaults to the ledger's current tick. */
  at?: Tick;
  /** Expected effects shown before signing. Free-form, stored as-is. */
  preview?: string[];
  tags?: string[];
}

export interface Decision {
  id: string;
  title: string;
  actor: string | null;
  at: Tick;
  preview: string[];
  tags: string[];
  status: "open" | "closed";
  outcome: string | null;
  closedAt: Tick | null;
}

export interface MemoryTagInput {
  personId: string;
  tag: string;
}

export interface FollowUpChoice {
  id: string;
  label: string;
  /**
   * Optional consequence to schedule (relative to the tick the choice is
   * made) when this choice is picked.
   */
  schedule?: ConsequenceInput;
}

export interface FollowUp {
  id: string;
  prompt: string;
  choices: FollowUpChoice[];
}

export interface ConsequenceInput {
  id?: string;
  /** Absolute tick it lands. Mutually exclusive with `delay`. */
  at?: Tick;
  /** Ticks after the decision (or after "now" for follow-ups). */
  delay?: number;
  kind: string;
  /** Free-form data for your game/app. Stored as-is (JSON-safe). */
  payload?: unknown;
  /** Human-readable attribution: "because you signed X". */
  because?: string;
  /** Tags written to people/factions when this consequence lands. */
  memoryTags?: MemoryTagInput[];
  /** A choice presented to the player/user when this lands. */
  followUp?: FollowUp;
  /**
   * Probability 0–1 that this consequence lands at all. Resolved with the
   * ledger's seeded RNG at advance time, so runs are reproducible.
   */
  chance?: number;
}

export interface Consequence {
  id: string;
  decisionId: string;
  at: Tick;
  kind: string;
  payload: unknown;
  because: string | null;
  memoryTags: MemoryTagInput[];
  followUp: FollowUp | null;
  chance: number | null;
  status: "pending" | "landed" | "skipped";
  /** Monotonic sequence number — deterministic tie-break for same-tick. */
  seq: number;
}

export interface ExecutionReport {
  consequence: Consequence;
  decision: Decision;
  /** "because…" line, falling back to the decision title. */
  because: string;
  memoryTags: MemoryTagInput[];
  followUp: FollowUp | null;
  landedAt: Tick;
}

export interface AdvanceResult {
  tick: Tick;
  reports: ExecutionReport[];
  /** Consequences whose seeded chance roll failed. */
  skipped: Consequence[];
}

export interface MemoryTag {
  personId: string;
  tag: string;
  decisionId: string;
  consequenceId: string;
  at: Tick;
}

export interface LedgerOptions {
  /** Seed for deterministic chance rolls. Default 1. */
  seed?: number;
  /** Starting tick. Default 0. */
  tick?: Tick;
}

export interface SerializedLedger {
  version: 1;
  tick: Tick;
  seed: number;
  rngState: number;
  counters: { decision: number; consequence: number; seq: number };
  decisions: Decision[];
  consequences: Consequence[];
  memory: MemoryTag[];
  choicesMade: Array<{ consequenceId: string; choiceId: string; at: Tick }>;
}

export interface QuarantineEntry {
  kind: "decision" | "consequence" | "memory" | "root";
  reason: string;
  raw: unknown;
}

export interface DeserializeResult {
  ledger: import("./ledger.js").Ledger;
  quarantined: QuarantineEntry[];
}

/** Pluggable persistence. Implementations store one string per key. */
export interface StorageAdapter {
  get(key: string): string | null;
  set(key: string, value: string): void;
  delete(key: string): void;
}
