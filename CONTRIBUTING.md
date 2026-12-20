# Contributing to ripple-ledger

Thanks for helping decisions come back. Small PRs are welcome and reviewed
fast — that is the whole point of this project.

## Setup (under 5 minutes)

```bash
git clone https://github.com/Alexboss1/ripple-ledger.git
cd ripple-ledger
npm test          # Node >= 22.6, zero dependencies to install
npm run example   # fictional city-builder demo
```

## Ground rules

- Core stays framework-agnostic and dependency-free. Adapters/examples are
  where frameworks live.
- Determinism is a feature: anything random goes through the seeded RNG.
- A consequence never fires twice; a closed decision stays closed.
- Examples use fictional people/places only.
- Add or update a test for behaviour changes.

## Good first issues

Label ladder: `good first issue` → `help wanted` → `adapter` → `example`.

Seed list (each is one PR):

1. Example: space-colony oxygen decision with +1/+3/+6/+12 ripples
2. Example: startup-sim hiring decision with follow-up choice
3. Example: RPG faction reputation memory tags
4. Example: football-manager board decision (fictional club)
5. Storage adapter: IndexedDB
6. Storage adapter: SQLite (better-sqlite3 or node:sqlite)
7. Adapter: React hook `useLedger`
8. Adapter: Vue composable
9. Adapter: Svelte store
10. Docs: diagram for docs/concepts.md
11. Docs: migration guide from ad-hoc `setTimeout` game events
12. Test: property test "no consequence fires twice" over random schedules
13. Test: serialize/deserialize fuzz with corrupted entries
14. Feature: `ledger.pendingFor(decisionId)` helper
15. Feature: consequence cancellation with reason (tombstone, not delete)
16. Types: generic `payload` typing per consequence kind
17. README: terminal demo GIF/asciinema
18. Docs: API reference generated from types
19. Example: narrative-game quest consequence chain
20. Changelog automation or release notes template

## PR checklist

- [ ] Tests pass (`npm test`)
- [ ] New behaviour has a test
- [ ] README/docs updated if the API changed
- [ ] Fictional names only in examples/tests
