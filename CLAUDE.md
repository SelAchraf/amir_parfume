@AGENTS.md

## Claude-specific
- Start each session by reading `docs/PROGRESS.md` (latest entry) and `docs/TASKS.md`, not by scanning the tree.
- UI work: use the `impeccable` skill. Its project context is in `PRODUCT.md` and `docs/DESIGN.md`. Verify at 360 px and in RTL (`#ar` on mockups, `/ar/...` in the app).
- Work phase by phase (`docs/TASKS.md`). At the end of a phase: `pnpm check`, update PROGRESS/TASKS, then stop for the owner's review.
- Deferred features (promotions, online payment, carrier API, pixels) are **not** to be built early. See D-008, D-006, D-007, D-012. Catalogue pictures come only from Wikimedia Commons with a free licence (D-068); other shops' photos stay off limits (D-014).
