# Packing-instruction texts (P001–P912) — design

Date: 2026-11-29 · Status: **draft, waiting for the owner's approval** · Size: a project (script + migration + UI)

## Intent

On the UN page and in the comparison, the packing-instruction column shows only codes (`P001`, `IBC02`, `R001`).
A Gefahrgutbeauftragter has to open the ADR book to read what P001 allows. The owner wants the code to be
clickable and to open the full instruction — text and real tables — in a popup, like the special provisions
open their text.

## Goals

- Every ADR P-code (87 instructions, P001–P912) in the column opens a popup with title, full text and real tables.
- The popup links to the instruction in the ADR book viewer ("Im ADR-Buch öffnen").
- The texts are `.md` files with correct tables, stored in a new database table, readable only by activated accounts.
- Works on a phone (popup fills the screen) and meets the 44 px rule.

## Non-goals (my call, say so if wrong)

- IBC (IBC01…), LP (large packagings) and R (R001–R004) codes: separate sets, a possible second round.
- RID, IMDG, ICAO: their instruction texts differ or are not in our source. Only ADR cells get the popup;
  the RID column keeps plain codes until its own source is checked.
- Translations: German only (the ADR source is German). Other languages show the German text with a note
  "Nur auf Deutsch verfügbar", like the English-only special provisions.
- No editing UI; texts change only through the yearly book update.

## Anti-goals

- A table that is wrong or half missing. A wrong table in a regulatory tool is worse than a link to the book.
  If an instruction cannot be verified, its popup shows the book link only.
- Presenting the text as legally binding. The popup shows the shared information-only disclaimer (CLAUDE.md, owner 2026-11-29): we only display data, not binding, the source may have changed, no guarantee, information only.
- (earlier wording) Presenting the text as legally binding. The popup carries the same "kein rechtsverbindlicher Text" notice as the viewer.

## Constraints

- Source: the converted ADR book (`csvbase/ADR2025-konsolidiert.md`, ADR 2026-01 PDF), section 4.1.4.1. The data is ADR 2025; say so in the notice.
- RLS: same policy as the other regulation tables (`activated read`). Locked accounts never see the text and the codes stay plain.
- Any change to the live Supabase project needs the owner's explicit approval; the migration is applied by hand (CLAUDE.md "Applying migrations").
- Owner's `.txt` working copies (`csvbase/verpackungsgruppen/`) are the check, not the source.

## Approaches

- **A. Cut from the book, clean, import, verify automatically (chosen direction).** A local script splits 4.1.4.1 into one `.md` per P-number, removes the
  page-break leftovers ("(Forts.)" headings, repeated headers), joins tables split across pages, and checks every file against the
  owner's `.txt` files by machine (see Verification). Files → table → popup. No manual comparison by the owner.
- **B. Convert the `.txt` files.** Tables are spaced text, would need rebuilding by hand; rejected.
- **C. No table, render the section from the book on request.** Cheapest and always identical to the book, but gives no `.md` files or table the owner asked for.

## Verification (owner decision 2026-11-29: no manual comparison)

The owner does not compare texts by hand. Two independent extractions of the same instruction — the book Markdown and the owner's `.txt` —
must agree, checked by the script:

1. **Tokens:** after dropping Markdown syntax, whitespace and line-break hyphenation, the words and numbers of the `.md` equal those of the `.txt`
   as a multiset (nothing lost, doubled or changed) and in the same order (similarity ≥ the threshold set from the first run; any deviation listed).
2. **Structure:** no "(Forts.)" or repeated page headers left; every table is rectangular (same cell count per row); the file starts with its own P-number and
   contains no other P-instruction heading.
3. **Result:** a file passes only if all checks pass. Only passing files are imported with `verified = true`. A failing file is **not shown**: its popup offers
   the book link only. The run ends with a summary ("n of 87 verified, m link only") and a list of the failures with the first difference each.

Known limit: a cell sitting in the wrong column with all words intact and in order is not caught. Mitigation: tables come from the converter's
cell structure, not from spacing, so this is unlikely; a spot check of the largest tables (P001, P002, P200) is optional, not required.

## Design

**Data.** Table `packing_instructions`: `code` (PK, `P001`), `title` (e.g. "Flüssige Stoffe"), `body_md` (Markdown with pipe tables),
`book_section` (`4.1.4.1`, for the link), `source` (edition), `verified` (boolean; the popup shows text only where true). RLS on; one policy `activated read` to `authenticated`; nothing for `anon`.
Migration + a `pnpm import:packing` script (service-role key, like `import:regulations`) that reads the `.md` files.

**Files.** `data/packing-instructions/P001.md …` in the repo (they are our own cleaned text, small, versioned), produced by
`scripts/extract-packing-instructions.ts` from the book plus a check report (`words differing vs the .txt`, per file).

**UI.** In ADR cells of the packing-instruction field, tokens matching `^P\d{3}$` render as buttons (44 px) instead of plain text.
A click loads the row (cached in memory, like `specialProvisions.svelte.ts`) and opens a `<dialog>` popup (the upsell modal's pattern):
title, rendered Markdown (server-side `marked` + `sanitize-html` is not available on the client, so the row is fetched from a small
`+server.ts` endpoint that returns already-sanitised HTML and checks `isActive`), notice, book link, close. Locked accounts keep plain codes.

**Errors.** A failed load shows an error in the popup, never an empty text.

## Left to the builder

Exact cleanup rules for the book (found by running the script), the similarity threshold, the popup's styling, whether the popup also opens from the
1000-Punkte or search pages (not planned), test fixtures.

## Tests

Extractor on a fixture of the book with "(Forts.)" breaks; table joining; verification (a deliberately altered number, a lost word, a swapped word order and a ragged table must each fail); check report; migration static guard (RLS, no anon);
endpoint (`isActive`, unknown code, sanitising); popup state class and component (open/close/focus/error); only `^P\d{3}$` tokens become buttons.
