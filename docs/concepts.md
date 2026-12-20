# Concepts

The loop ripple-ledger implements:

1. **Preview** — expected effects are shown before a decision is signed.
2. **Record** — the decision is written once, with actor and tick.
3. **Schedule** — consequences are queued at future ticks (+1/+3/+6/+12 is
   the classic pattern; any delays work).
4. **Advance** — the clock moves; due consequences land in deterministic
   order, exactly once. Chance rolls use a seeded RNG, so a run replays.
5. **Attribute** — every report carries a "because…" line back to the
   original decision. No unexplained drift.
6. **Remember** — memory tags are written to people/factions when a
   consequence lands, so dialogue/NPC systems can react later.
7. **Follow up** — a landed consequence can open a choice; picking one can
   queue the next consequence. The chain continues.
8. **Close** — long-term closure records the legacy outcome. Closed stays
   closed; nothing new schedules onto it.

Ticks are generic: months in a country sim, days in a city builder, turns
in a board game. Payloads are yours; the ledger only owns timing,
attribution, memory and choice plumbing.
