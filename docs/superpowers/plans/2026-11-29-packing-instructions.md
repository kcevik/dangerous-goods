# Packing-instruction texts (P001–P912) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ADR P-codes on the UN page open a popup with the instruction's full text and tables; texts come from the converted book, are verified by machine against the owner's `.txt` copies, and live in a new RLS-protected table.

**Architecture:** A local pipeline (`extract` → `verify` → files in `data/packing-instructions/` + report) feeds an import script into table `packing_instructions`. At runtime a gated endpoint returns sanitised HTML for one code; a client state class caches it and a `<dialog>` shows it. Unverified instructions show only the book link.

**Tech Stack:** SvelteKit 2 / Svelte 5 runes, TypeScript, Supabase (RLS), `marked` + `sanitize-html` via the existing `renderSlice`, Vitest, pnpm (never npm/npx).

**Spec:** `docs/superpowers/specs/2026-11-29-packing-instructions-design.md`

## Global Constraints

- User-visible copy German, addressing the user with "du"; English identifiers, camelCase.
- Svelte 5 runes only; logic in `.svelte.ts` classes; never name a variable `state`; run the Svelte autofixer on every `.svelte`/`.svelte.ts` file.
- Every link/button ≥ 44×44 px (`min-h-11 min-w-11`, `inline-flex items-center`).
- Locked accounts never see text: every reader checks `isActive`; RLS policy name `activated read`, `to authenticated`, nothing for `anon`.
- Failures are never "no data": a failed load shows an error state in the popup.
- Notice in the popup: "kein rechtsverbindlicher Text"; data is ADR 2025, source ADR 2026-01.
- Any change to the live Supabase project needs the owner's explicit approval (Task 9). The owner commits; never stage or commit.
- Tests ship with each task; rune tests are `*.svelte.test.ts`; server code is called with fabricated events (`tests/helpers/bookEvent.ts`).

## Review Focus

- A book line that merely *mentions* "P 001" inside another instruction's text must not start a new file (split on headings only).
- "P 001" (with space) in the book vs `P001` in Table A: codes are normalised to `P001`.
- A table that continues over three pages is rejoined into one rectangular table.
- A malformed code (`P1`, `p001`, `P001<script>`) → 400, an unknown valid code → 404, a locked account → 403, never a body with text.
- A row with `verified = false` returns no text at all (not just hidden in the UI).
- Cells like `IBC02`, `R001`, `LP01`, ICAO `PI 965` never become buttons.

---

### Task 1: Extractor

**Files:**
- Create: `scripts/packing/extract.ts`
- Test: `tests/packing-extract.test.ts`, fixture `tests/fixtures/book-packing-sample.md`

**Interfaces:**
- Produces: `extractInstructions(lines: string[]): Map<string, string>` — key `P001`, value Markdown; and `PACKING_CODE = /^P\d{3}$/`.

- [ ] **Step 1: Write failing tests** on a fixture with: P 001 spanning a page break (repeated `**P 001 VERPACKUNGSANWEISUNG P 001** (FLÜSSIGE STOFFE) *(Forts.)*` heading and a table split in two), P 002 right after it, and a sentence in P 002 that mentions "P 001". Assertions: keys are exactly `P001`,`P002`; no value contains `(Forts.)` or a second `VERPACKUNGSANWEISUNG` heading; the split table is one table with a single header row (rectangular); P002's text still contains its "P 001" mention; the title line holds the parenthesised subtitle ("Flüssige Stoffe").
- [ ] **Step 2: Run** `pnpm vitest run tests/packing-extract.test.ts` → FAIL (module missing).
- [ ] **Step 3: Implement** `extractInstructions`. Start at a heading line matching `^\*\*P\s?(\d{3})\b.*VERPACKUNGSANWEISUNG`, end at the next such heading with a different code or the first line of section 4.1.4.2; a heading with the same code and "(Forts.)" is dropped and, if the previous non-blank line is a table row and the next is a table row, the tables are joined (drop the repeated header/alignment rows). Pure, no file access.
- [ ] **Step 4: Run** the test → PASS. Also run it against the real book through Task 3's CLI later.

### Task 2: Verifier

**Files:**
- Create: `scripts/packing/verify.ts`
- Test: `tests/packing-verify.test.ts`

**Interfaces:**
- Consumes: Markdown string from Task 1 and the owner's `.txt` content.
- Produces: `verifyInstruction(code: string, md: string, txt: string): { ok: boolean, problems: string[] }`.

- [ ] **Step 1: Write failing tests:** identical content in different layout (Markdown table vs spaced columns, line-break hyphenation like `Verpa-\nckungs-`) → `ok`; each of these → not ok with a problem naming it: one number changed (`400 kg`→`40 kg`), one word lost, two words swapped, a ragged table row, a leftover `(Forts.)`, a second `VERPACKUNGSANWEISUNG` heading, file not starting with its own code.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** per spec "Verification": tokenise both sides (strip Markdown syntax, pipes, whitespace; join hyphenated line breaks; drop the `.txt` header lines up to the `====` rule), compare as multiset and as ordered sequence (similarity threshold constant `MIN_ORDER_SIMILARITY`, set from the first real run and documented), then the structure checks. Report the first differing token in `problems`.
- [ ] **Step 4: Run** → PASS.

### Task 3: Build command and report

**Files:**
- Create: `scripts/build-packing-instructions.ts`; modify `package.json` (`"build:packing": "tsx scripts/build-packing-instructions.ts"`)
- Test: `tests/packing-build.test.ts` (pure part only)

**Interfaces:**
- Consumes: `extractInstructions`, `verifyInstruction`. Reads `ADR_BOOK_PATH` book and `csvbase/verpackungsgruppen/Pxxx.txt`.
- Produces: `data/packing-instructions/Pxxx.md` (all extracted), `data/packing-instructions/_report.json` (`{ code, verified, problems }[]`), console summary "n of 87 verified, m link only" plus the first problem per failure. Exported `buildReport(extracted, txtByCode)` is the tested pure function.

- [ ] **Step 1: Test `buildReport`** with three codes (pass, fails, missing `.txt`) → summary counts and that a missing `.txt` counts as not verified.
- [ ] **Step 2–3: Implement**, run `pnpm build:packing`; if the real run fails many files, fix the extractor/verifier rules (not the threshold) until failures are real differences; record the final threshold in `verify.ts`.
- [ ] **Step 4: Run** `pnpm vitest run tests/packing-build.test.ts` → PASS; state the real summary in `docs/STATUS.md`.

### Task 4: Migration

**Files:**
- Create: `supabase/migrations/20261129120000_packing_instructions.sql`
- Test: `tests/migration-packing-instructions.test.ts` (static, like `migration-launch-signups.test.ts`)

- [ ] **Step 1: Write failing static guard:** table `public.packing_instructions` with `code text primary key check (code ~ '^P[0-9]{3}$')`, `title text not null`, `body_md text not null`, `book_section text not null`, `source text not null`, `verified boolean not null default false`; RLS enabled; exactly one policy `"activated read"` `for select to authenticated using ((select public.is_activated()))`; no grant to `anon`; no insert/update/delete policy.
- [ ] **Step 2: Run** → FAIL. **Step 3: Write the SQL** in the style of `20260904120000_auth_and_entitlement.sql`. **Step 4: Run** → PASS. Not applied yet (Task 9).

### Task 5: Import script

**Files:**
- Create: `scripts/import-packing-instructions.ts`; modify `package.json` (`"import:packing"`)
- Test: `tests/packing-import.test.ts` (pure mapping function with a fake client)

**Interfaces:**
- Produces: `toRows(files: Map<string,string>, report: ReportEntry[]): PackingRow[]` (`title` from the first heading line, `verified` from the report, `book_section: '4.1.4.1'`, `source: 'ADR 2026-01 (BMIMI), Daten ADR 2025'`); the script upserts on `code` with the service-role key like `import-regulations.ts`.

- [ ] **Step 1: Test `toRows`:** unverified stays `verified=false`; a code absent from the report is `false`. **Step 2–4:** implement, run → PASS.

### Task 6: Gated endpoint

**Files:**
- Create: `src/routes/(app)/verpackungsanweisung/[code]/+server.ts`
- Test: `tests/packing-endpoint.test.ts`

**Interfaces:**
- Produces: `GET /verpackungsanweisung/P001` → `200 { code, title, html: string | null, verified: boolean, bookSection }`; `html` is `renderSlice(body_md)` only when `verified`, else `null`. Errors as `{ error }`: 401 unauthenticated, 403 locked (`bookAccessDenied` from `$lib/server/adrBook/access`), 400 malformed code (`PACKING_CODE`), 404 unknown, 500 on a failed query (never an empty 200), 429 via `createRateLimiter` (distinct IP per test).

- [ ] **Step 1: Write failing tests** for every status above, plus: unverified row → `html === null`, hostile Markdown (`<script>`) in `body_md` comes back sanitised. **Step 2:** run → FAIL. **Step 3:** implement with `locals.supabase` (RLS is the backstop). **Step 4:** run → PASS.

### Task 7: Popup (UN page)

**Files:**
- Create: `src/lib/packing/packingInstruction.svelte.ts` (`PackingInstructionState`: `open(code)`, `close()`, `status: 'idle'|'loading'|'ready'|'error'`, `current`, module-level cache like `specialProvisions.svelte.ts`), `src/lib/packing/PackingDialog.svelte`, `src/lib/packing/copy.ts` (German texts, notice)
- Modify: `src/lib/multimodal/MultimodalTool.svelte:323-335` (chip for ADR codes matching `PACKING_CODE` becomes a `<button>` when `!demo` and mode is ADR; other chips unchanged); `src/lib/regulations/BookViewer.svelte` styles if table styles need `.book-window` scope
- Test: `tests/packingInstruction.svelte.test.ts`, `tests/packing-dialog.test.ts`, extend the MultimodalTool test

**Interfaces:**
- Consumes: Task 6 endpoint; `tests/helpers/dialog.ts` for `<dialog>`; pattern of `UpsellModal.svelte`.
- Produces: `PackingInstructionState` used by the dialog and the tool.

- [ ] **Step 1: Write failing tests:** state loads and caches (one fetch for two opens), `error` on non-200 and on network failure (never `ready` with empty html); dialog shows title, notice ("Nur auf Deutsch verfügbar" when the tool language is not `de`) and book link `?section=4.1.4.1`, shows only the link when `html === null`, close button and Escape restore focus; chips: `P001` is a button with `min-h-11`, `IBC02`/`R001`/`LP01` stay plain badges, locked/demo renders no buttons.
- [ ] **Step 2:** run → FAIL. **Step 3:** implement; popup fills the screen below `sm`; table scroll uses the existing `book-table-scroll` wrapper from `renderSlice`. **Step 4:** run → PASS; run autofixer on each new `.svelte`/`.svelte.ts`.
- [ ] **Step 5:** Browser check at 375 and 1024 px with the activated E2E account (clean up after, per CLAUDE.md): open P001 on UN 1203, table scrolls, no horizontal page scroll, 44 px targets.

### Task 8: Comparison cells

**Files:**
- Modify: `src/lib/multimodal/ComparisonCellValue.svelte` (render `PACKING_CODE` tokens of the `packingInstructions` row as the same button), `ComparisonTable.svelte`/`ComparisonCards.svelte` only if they pass the raw string through
- Test: extend the comparison component tests

- [ ] **Step 1:** failing test: in the `packingInstructions` row of an ADR cell, `P001` is a button and `IBC02` is text; other rows and other modes unchanged; the `sr-only` hint stays. **Step 2–4:** implement, run → PASS, autofixer.

### Task 9: Docs, DB apply, deploy (owner approval required)

- [ ] **Step 1:** Update `docs/STATUS.md` (feature, real verification summary), `CLAUDE.md` (Database table, Routes, structure), `docs/README.md` index.
- [ ] **Step 2:** Run `pnpm test`, `pnpm check`, `pnpm build`.
- [ ] **Step 3: Ask the owner** before applying the migration with the Supabase MCP `execute_sql` in one transaction (insert the version row into `supabase_migrations.schema_migrations`), then `pnpm import:packing`.
- [ ] **Step 4:** After approval, `pnpm deploy:test`; smoke test P001 on the live site with the activated account.
