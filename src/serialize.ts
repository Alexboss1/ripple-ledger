import { Ledger } from "./ledger.js";
import type {
  Consequence,
  Decision,
  DeserializeResult,
  MemoryTag,
  QuarantineEntry,
} from "./types.js";

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function validDecision(v: unknown): v is Decision {
  return (
    isRecord(v) &&
    typeof v.id === "string" &&
    typeof v.title === "string" &&
    typeof v.at === "number" &&
    (v.status === "open" || v.status === "closed")
  );
}

function validConsequence(v: unknown): v is Consequence {
  return (
    isRecord(v) &&
    typeof v.id === "string" &&
    typeof v.decisionId === "string" &&
    typeof v.at === "number" &&
    typeof v.kind === "string" &&
    (v.status === "pending" || v.status === "landed" || v.status === "skipped")
  );
}

function validMemory(v: unknown): v is MemoryTag {
  return (
    isRecord(v) &&
    typeof v.personId === "string" &&
    typeof v.tag === "string" &&
    typeof v.at === "number"
  );
}

/**
 * Load a serialized ledger. Corrupt entries are quarantined (reported, not
 * silently dropped and never crashing the load) — the save-sanitation rule:
 * quarantine, don't erase.
 */
export function deserializeLedger(json: string): DeserializeResult {
  const quarantined: QuarantineEntry[] = [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    quarantined.push({ kind: "root", reason: "invalid JSON", raw: json.slice(0, 200) });
    return { ledger: new Ledger(), quarantined };
  }
  if (!isRecord(parsed) || parsed.version !== 1) {
    quarantined.push({ kind: "root", reason: "unsupported version", raw: parsed });
    return { ledger: new Ledger(), quarantined };
  }

  const ledger = new Ledger({
    seed: typeof parsed.seed === "number" ? parsed.seed : 1,
    tick: typeof parsed.tick === "number" ? parsed.tick : 0,
  });
  if (typeof parsed.rngState === "number") ledger.rng.state = parsed.rngState >>> 0;
  if (isRecord(parsed.counters)) {
    for (const key of ["decision", "consequence", "seq"] as const) {
      if (typeof parsed.counters[key] === "number") {
        ledger.counters[key] = parsed.counters[key] as number;
      }
    }
  }

  for (const raw of Array.isArray(parsed.decisions) ? parsed.decisions : []) {
    if (validDecision(raw) && !ledger.decisions.has(raw.id)) {
      ledger.decisions.set(raw.id, {
        ...raw,
        actor: raw.actor ?? null,
        preview: Array.isArray(raw.preview) ? raw.preview : [],
        tags: Array.isArray(raw.tags) ? raw.tags : [],
        outcome: raw.outcome ?? null,
        closedAt: raw.closedAt ?? null,
      });
    } else {
      quarantined.push({ kind: "decision", reason: "invalid or duplicate decision", raw });
    }
  }

  for (const raw of Array.isArray(parsed.consequences) ? parsed.consequences : []) {
    if (
      validConsequence(raw) &&
      ledger.decisions.has(raw.decisionId) &&
      !ledger.consequences.has(raw.id)
    ) {
      ledger.consequences.set(raw.id, {
        ...raw,
        payload: raw.payload ?? null,
        because: raw.because ?? null,
        memoryTags: Array.isArray(raw.memoryTags) ? raw.memoryTags : [],
        followUp: raw.followUp ?? null,
        chance: typeof raw.chance === "number" ? raw.chance : null,
        seq: typeof raw.seq === "number" ? raw.seq : ++ledger.counters.seq,
      });
    } else {
      quarantined.push({
        kind: "consequence",
        reason: "invalid, duplicate, or orphaned consequence",
        raw,
      });
    }
  }

  for (const raw of Array.isArray(parsed.memory) ? parsed.memory : []) {
    if (validMemory(raw)) ledger.memory.push(raw);
    else quarantined.push({ kind: "memory", reason: "invalid memory tag", raw });
  }

  if (Array.isArray(parsed.choicesMade)) {
    ledger.choicesMade = parsed.choicesMade.filter(
      (c): c is { consequenceId: string; choiceId: string; at: number } =>
        isRecord(c) &&
        typeof c.consequenceId === "string" &&
        typeof c.choiceId === "string" &&
        typeof c.at === "number",
    );
  }

  return { ledger, quarantined };
}
