// Pulls the ADR packing instructions P001..P912 (section 4.1.4.1) out of the book Markdown.
// Pure: takes the book's lines, returns code -> Markdown. The book is OCR/PDF-converted, so every
// page break repeats the heading ("(Forts.)") and may cut a table in two; both are repaired here.

export const PACKING_CODE = /^P\d{3}$/;

// Suffixed headings (P 110a, P 801a, ...) are no instructions of the 87 but end the previous one.
const HEADING = /^\*\*P\s?(\d{3})([a-z]?)\b.*VERPACKUNGSANWEISUNG/;
// other instruction families (R 001 follows P 912, IBC follows in 4.1.4.2) end the current one
const OTHER_HEADING = /^\*\*(?!P\s?\d)[A-Z]{1,3}\s?\d+[a-z]?\b.*VERPACKUNGSANWEISUNG/;
const SECTION_END = /^#+\s+4\.1\.4\.2\b/;
const FORTS = '\u0000forts';

const isRow = (l: string | undefined) => !!l && l.startsWith('|');
const isAlign = (l: string) => /^\|(\s*:?-+:?\s*\|)+$/.test(l);
const cells = (l: string) => l.split(/(?<!\\)\|/).slice(1, -1);

function subtitle(heading: string): string {
	const s = heading
		.replace(/\*\*|\*\(Forts\.\)\*/g, '')
		.replace(/<br>/g, ' ')
		.replace(/^P\s?\d{3}\s+VERPACKUNGSANWEISUNG\s+P\s?\d{3}/, '')
		.replace(/\s+/g, ' ')
		.trim()
		.replace(/^\((.*)\)$/, '$1');
	if (s !== s.toUpperCase()) return s;
	return s.toLowerCase().replace(/(^|\s)(\S)/g, (_, a, b) => a + b.toUpperCase());
}

const norm = (c: string) => c.replace(/\(Forts\.\)/g, '').replace(/\s+/g, ' ').trim();
// Column count of a table fragment: its alignment row if it has one, else its first row.
const widthOf = (rows: string[]) => cells(rows.filter(isAlign).pop() ?? rows[0]).length;

// The PDF conversion sometimes prints a note twice: a footnote row ("a) ...") twice in a row (P 001), or a marker-only
// row "(4)" whose paragraph already ends the previous cell (P 404). Only these two shapes are dropped.
function dropBookDuplicates(rows: string[]): string[] {
	const out: string[] = [];
	for (const r of rows) {
		const [first, ...rest] = cells(r).map((c) => c.trim());
		const alone = !!first && rest.every((c) => !c);
		const prev = out[out.length - 1];
		const marker = alone && /^\(\d+\)$/.exec(first);
		if (alone && /^[a-e]\) /.test(first) && r === prev) continue;
		if (marker && prev && (prev.includes(`<br>${first} `) || cells(prev)[0]?.trim().startsWith(`${first} `))) continue;
		out.push(r);
	}
	return out;
}

// Joins the tables around each page-break marker, but only when both fragments have the same
// column count (otherwise they are different tables and stay apart). Of the continuation only the
// alignment row and a repeated header row (same column count and same first cell as a row of the
// first fragment, ignoring "(Forts.)") are dropped; every other row is content and is kept.
function joinTables(body: string[]): string[] {
	let i: number;
	while ((i = body.indexOf(FORTS)) !== -1) {
		let a = i - 1;
		while (a >= 0 && body[a].trim() === '') a--;
		let b = i + 1;
		while (b < body.length && body[b].trim() === '') b++;
		body[i] = '';
		if (!(isRow(body[a]) && isRow(body[b]))) continue;
		let start = a;
		while (start > 0 && isRow(body[start - 1])) start--;
		let end = b;
		while (isRow(body[end])) end++;
		const prev = body.slice(start, a + 1);
		const next = body.slice(b, end);
		if (widthOf(prev) !== widthOf(next)) continue;
		const al = next.slice(0, 3).findIndex(isAlign);
		const kept = next.filter((row, k) => {
			if (k === al) return false;
			if (al < 0 || k > al) return true;
			const [first, ...rest] = cells(row).map(norm);
			return !(first && prev.some((p) => cells(p).length === rest.length + 1 && norm(cells(p)[0]) === first));
		});
		body.splice(a + 1, end - a - 1, ...kept);
	}
	// one alignment row per table, rebuilt at the table's width; content rows padded, never the alignment row
	for (let k = 0; k < body.length; k++) {
		if (!isRow(body[k])) continue;
		let e = k;
		while (isRow(body[e])) e++;
		const rows = dropBookDuplicates(body.slice(k, e));
		const content = rows.filter((r) => !isAlign(r));
		const width = Math.max(...content.map((r) => cells(r).length));
		const pad = (r: string) => r + ' |'.repeat(width - cells(r).length);
		let seen = false;
		const rebuilt: string[] = [];
		for (const r of rows) {
			if (!isAlign(r)) rebuilt.push(pad(r));
			else if (!seen) {
				seen = true;
				rebuilt.push(`|${'---|'.repeat(width)}`);
			}
		}
		body.splice(k, e - k, ...rebuilt);
		k += rebuilt.length - 1;
	}
	return body;
}

export function extractInstructions(lines: string[]): Map<string, string> {
	const out = new Map<string, string>();
	let code: string | null = null;
	let body: string[] = [];
	let title = '';

	const flush = () => {
		if (!code) return;
		const text = joinTables(body).join('\n').replace(/\n{3,}/g, '\n\n').trim();
		out.set(code, `${title}\n\n${text}`.trimEnd());
		code = null;
		body = [];
	};

	for (const line of lines) {
		if (SECTION_END.test(line)) {
			if (out.size || code) break;
			continue;
		}
		if (OTHER_HEADING.test(line)) {
			flush();
			continue;
		}
		const m = HEADING.exec(line);
		if (!m) {
			if (code) body.push(line.replace(/\s*\*?\(Forts\.\)\*?/g, '')); // sub-heading page-break marks
			continue;
		}
		const next = `P${m[1]}`;
		if (m[2]) {
			flush();
		} else if (next === code) {
			body.push(FORTS);
			// some continuation headings carry the next sentence after the closing "**P 200**"
			const tail = /\*\*P\s?\d{3}\*\*\s+(?!\*\*VERPACK)(.+)$/.exec(line)?.[1];
			if (tail) body.push(tail);
		} else {
			flush();
			code = next;
			const sub = subtitle(line);
			title = `## P ${m[1]}${sub ? ` – ${sub}` : ''}`;
		}
	}
	flush();
	return out;
}
