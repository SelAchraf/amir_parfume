Prompt 13/13 — documentation

Task: documentation audit and cleanup. Make the docs accurate, short and useful for three readers: the owner, a new developer, and AI agents starting a session. Then add the few documents that are missing.

Before starting
- Read AGENTS.md, then the latest entry of docs/PROGRESS.md, then docs/TASKS.md, then the docs this task touches (listed below). Don't scan the whole tree.
- The docs win. If anything in this prompt conflicts with AGENTS.md, docs/PROGRESS.md or docs/DECISIONS.md, follow the docs and tell me what you corrected.
- Database: the local PostgreSQL on localhost:5432 (D-081; Docker is gone, there is no `pnpm db:up`). Tests use amir_parfume_test. Check that PostgreSQL is running before `pnpm check`.
- Demo data: `SEED_DEMO=true SEED_DEMO_PASSWORD=... pnpm --filter server db:seed` (demo.* staff accounts, 40 demo orders).
- Earlier passes: the slop audits (D-076 to D-079, docs/design/slop-audit-2026-12/) and every docs/audits/*.md written by the passes run before this one. Reference their findings, don't redo them.
- Features that exist now and must be covered: décants and « Flacon ouvert » with stock in ml (D-082, D-084, D-085); /decants and its home section (D-086); the sizes table and size sheet in the product editor (D-083); the order summary PDF built in the browser with pdf-lib + fontkit + bidi-js, lazy-loaded (D-080); search inside each listing through SearchForm / SearchField, no search in the header (D-087); route error boundaries (app/page-boundary.tsx, pages/admin/page-boundary.tsx).
- The POS has no cash-received or change field (D-063). Motion uses motion/mini and CSS, not LazyMotion (D-047, D-074), even though AGENTS.md rule 7 still says "LazyMotion + m".

Docs for this task: all of them. AGENTS.md, CLAUDE.md, README.md, PRODUCT.md, IMAGE_PLAN.md, every file in docs/ (including docs/catalog/ and docs/design/slop-audit-2026-12/), and every docs/audits/*.md. This task is about the docs, so read them all; open the code only to check a claim.

Step 1 — Audit (no edits yet)
1. Accuracy: check every concrete claim against the code and config:
   - commands (run them, or confirm they exist in package.json)
   - ports and the database (D-081: local PostgreSQL on 5432, no Docker, no `pnpm db:up`; look for any leftover Docker or 5433 mention, e.g. in DEPLOYMENT.md, TEST_DEPLOYMENT.md, README.md, .env.example)
   - environment variables vs config/env.ts and .env.example
   - paths, routes and the URL table (/decants and the D-087 search included), roles, budgets, CSP and headers, the test setup, deploy steps
   Record each one as file:line, the claim, what's true now.
2. Decisions (DECISIONS.md, D-001 to D-087 or later):
   - entries a later one replaced, with no note saying so. For example, the LazyMotion rule (AGENTS.md rule 7 and its Stack line) vs D-047 and D-074; the header search vs D-087; « Comment commander » vs D-086; the POS cash field vs D-063 and the 2026-12-08 entry; D-004 vs D-082
   - contradictions; decisions made in PROGRESS entries but never recorded
   - rules in AGENTS.md, DESIGN.md, SECURITY.md or SEO.md that a decision changed without updating the rule text
3. Duplication: the same fact in several files (the folder map, commands, stack, budgets, roles, the URL table). Choose one home for each fact.
4. Size:
   - PROGRESS.md (over 1,100 lines, read at the start of every session): propose keeping the recent entries plus a one-paragraph state summary, and moving the rest word for word to docs/progress/2026-12.md
   - TASKS.md: items done but not ticked, duplicates, items obsolete after a later decision, and open owner items grouped by type
   - text nobody can act on
5. Missing documents. Check whether these exist and are needed:
   - a real README (what it is, quick start with the local PostgreSQL, links)
   - a staff guide in plain French (and Arabic if the staff need it): orders and calls, POS sales, stock and opened bottles / décants, products with sizes and pictures, delivery fees, users and roles, 2FA, what to do when something goes wrong
   - an owner runbook for production: deploy, roll back, back up and restore, rotate secrets, recover the owner account, renew the domain and TLS
   - an API route table (method, path, permission, purpose), generated if that's cheap
   - a data model overview generated from schema.prisma (Variant, decantSourceId, openMl and reservedMl explained simply)
   - an FR ↔ AR glossary, and a testing or contributing guide, if the earlier passes didn't add them
6. Agent instructions: AGENTS.md and CLAUDE.md are short, current and consistent, point only to files that exist, and contain nothing an agent would misread.
7. Style: plain language, short sentences, « » around UI labels, ISO dates, no marketing tone.

Write docs/audits/docs-2026-12.md:
- the wrong or stale claims
- decision conflicts
- duplicated facts, with the home chosen for each
- the TASKS cleanup list
- the proposed docs/ tree, one line per file saying who it's for
- an outline for each missing document

STOP after step 1. Show me the audit and the proposed structure, then wait for my go-ahead.

Step 2 — Fix (after I approve)
- Wrong claims first.
- Never delete or rewrite an old decision. Mark it "Superseded by D-xxx" or "Changed by D-xxx: …", and update the rule text it affected (AGENTS.md rule 7 and its Stack line included). Record missing decisions as new entries with their real dates.
- Replace duplicated facts with links to their home.
- PROGRESS.md: move entries word for word into the archive; compare line counts before and after so nothing is lost.
- TASKS.md: tick done items (citing the PROGRESS entry), merge duplicates, move obsolete items to « Abandonné » with the reason, and group the open owner items. Drop nothing silently.
- New documents (only the ones I approve): written from the real code and docs, never invented. Anything you can't verify goes in as a question for me. The staff guide uses the exact French UI labels and no developer words.
- docs/catalog/ stays generated (`pnpm docs:catalog`).
- No code changes in this pass. List any doc that needs a code change to become true.

Step 3 — Improvements (propose at most five)
Ideas worth checking: a docs check in `pnpm check` (broken links, AGENTS.md commands missing from package.json, decisions referenced but missing); a PROGRESS entry template; a route and permission table generated from the router; a one-page "state of the project" for the owner.

Step 4 — Verify
- Every internal link and file path resolves; every command in AGENTS.md and README.md exists.
- `pnpm docs:catalog` produces no unexpected diff.
- Report line counts per file, before → after, and confirm the archive holds every moved entry.
- TASKS owner items: answer the open questions; read the staff guide with a staff member; decide on the docs check.

Always
- Out of bounds: deferred features (promotions, online payment, carrier API, tracking pixels), customer accounts, reviews or ratings, invented stats, fake urgency.
- Project rules stay: money in integer DA recomputed on the server; requirePermission() + audit() on every admin route; Zod on all input; no PII in logs; FR + AR for every string; logical CSS properties; DESIGN.md tokens; storefront initial JS < 170 KB gzip; a schema change only as a new migration, never editing an applied one; no new runtime dependency without asking me.
- Finish: `pnpm check` green (with the local PostgreSQL running), a dated entry in docs/PROGRESS.md (before → after, what was not exercised), new decisions in docs/DECISIONS.md, owner items in docs/TASKS.md.
- Never commit or push. Leave everything in the working tree for my review.
