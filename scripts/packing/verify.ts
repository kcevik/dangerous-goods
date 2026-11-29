// Machine check of one extracted packing instruction (book Markdown) against the owner's
// independent working copy (.txt, PDF text layer). Spec: "Verification" — a file that fails is never shown.

// Whole-text order similarity = LCS(book, .txt) / longer length. First run over the 87 real pairs: every file that passes the
// multiset check scores >= 0.79 (the floor, P142, is a table the book lists column by column and the .txt row by row),
// so 0.75 keeps those. It is a gross-scramble guard only: single swaps are caught by the paragraph-order check.
export const MIN_ORDER_SIMILARITY = 0.75;

const PAGE_HEADING = /VERPACKUNGSANWEISUNG/;

// Footnote marks ("a)", "<sup>b</sup>", glued "Kunststoffa)" or set apart) become their own "§a" token on both sides;
// the identity of the mark is checked, the way each source sets it is not.
const MARK = /^(.+?)([a-z]\)(?:,[a-z]\))*)\)*$/;
function marks(raw: string): string[] {
	const t = raw.replace(/[,.;:]+$/, ''); // shortcut: sentence punctuation is not compared, only the words and numbers
	if (!t) return [];
	if (/^(?:[a-e]\)(?:,[a-e]\))*|[a-e])$/.test(t)) return t.match(/[a-e]/g)!.map((c) => '§' + c);
	const m = MARK.exec(t);
	return m ? [m[1], ...m[2].match(/[a-z]/g)!.map((c) => '§' + c)] : [t];
}

// Same cleanup on both sides: Markdown/HTML syntax out, "5 l" = "5l", lower case, split at whitespace and hyphens.
function words(s: string): string[] {
	return s
		.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
		.replace(/<br>/g, ' ')
		.replace(/<sup>([a-z](?:\)?,[a-z])*)(\)?)<\/sup>/g, ' $1) ')
		.replace(/<\/?su[bp]>/g, '')
		.replace(/[*|\\#]/g, ' ')
		.replace(/\s+([,.;:])/g, '$1')
		.replace(/(\d) (?=(?:l|kg|g|ml|mm|cm|m|bar|kpa|mpa|%|°c)(?![\p{L}]))/giu, '$1')
		.replace(/\b(LC|EC) ?(50)\b/g, '$1$2')
		.split(/\s+/)
		.flatMap(marks)
		.flatMap((t) => (t.startsWith('§') ? [t] : t.toLowerCase().replace(/[()]/g, '').split('-')))
		.filter(Boolean);
}

// Stretches of prose that must stay in reading order: every paragraph, and every cell that is the only
// real content of its table row (headed notes like "PP 16 | long text"). Cells of columnar tables are
// excluded: the book lists them column by column, the .txt row by row, so only the multiset covers them.
export function proseRuns(md: string): string[] {
	const runs: string[] = [];
	for (const line of md.split('\n').slice(1)) {
		if (!line.startsWith('|')) {
			if (line.trim()) runs.push(line);
			continue;
		}
		const cells = line.split(/(?<!\\)\|/).slice(1, -1);
		if (/^\|(\s*:?-+:?\s*\|)+$/.test(line)) continue;
		const big = cells.filter((c) => words(c).length > 12);
		if (big.length === 1 && cells.every((c) => c === big[0] || words(c).length <= 3)) runs.push(big[0]);
	}
	return runs.map((r) => words(r).join(' ')).filter((r) => r.split(' ').length >= 5);
}

export function tokenizeMd(md: string): string[] {
	return words(md.replace(/^## P\s?\d{3}(\s*[–-]\s*)?/, ''));
}

// The .txt wraps words at line ends ("zusammen-\nsetzte"), but also keeps real compound hyphens
// ("UN-Kryo-\nBehälter") and stacks table headers ("Verpa-  Verpa-" / "ckungs-  ckungs-"). A prose
// line ending in a hyphen is joined to the next line only if the joined word exists in the book text.
export function tokenizeTxtCols(txt: string, known: Set<string>): { tokens: string[]; col: boolean[] } {
	const lines = txt.split(/\r?\n/);
	const at = lines.findIndex((l) => /^=+\s*$/.test(l));
	// the PDF text layer keeps the page-break marker; it is no content of the instruction
	const body = (at === -1 ? lines : lines.slice(at + 1)).map((l) => l.replace(/\(Forts\.\)/g, ' '));
	const out: string[] = [];
	const col: boolean[] = [];
	for (let i = 0; i < body.length; i++) {
		const line = body[i];
		const prose = !/\S {3,}\S/.test(line.replace(/^\s*(?:[A-Z]{1,3} \d+[a-z]?|[a-z]\)|\(\d+\)|\d+\.)\s+/, '')); // a label ("PP 16", "a)") is no column
		const flag = () => { while (col.length < out.length) col.push(!prose); };
		const m = /([^\s-]+)-$/.exec(line.trimEnd());
		const next = body[i + 1]?.trim().split(/[\s]+/)[0];
		if (prose && m && next && /^[a-zäöüß]/i.test(next)) {
			const head = words(line.trimEnd().slice(0, -1));
			const last = head.pop();
			const rest = words(next);
			const joined = last && rest[0] ? last + rest[0] : '';
			out.push(...head);
			if (joined && known.has(joined)) {
				out.push(joined);
				body[i + 1] = body[i + 1].replace(next, '');
			} else if (last) out.push(last);
			flag();
			continue;
		}
		out.push(...words(line));
		flag();
	}
	return { tokens: out, col };
}

export const tokenizeTxt = (txt: string, known: Set<string>) => tokenizeTxtCols(txt, known).tokens;

// A run that is no contiguous stretch of the .txt may still be a table the book wrote as text while the .txt
// has it in columns (quantities in between): accept it only as an in-order subsequence over columnar lines.
function inColumns(run: string[], tokens: string[], col: boolean[]): boolean {
	for (let s = tokens.indexOf(run[0]); s !== -1; s = tokens.indexOf(run[0], s + 1)) {
		let e = s;
		let k = 1;
		while (k < run.length && e + 1 < tokens.length && e - s <= 3 * run.length + 10) if (tokens[++e] === run[k]) k++;
		if (k === run.length && col.slice(s, e + 1).some(Boolean)) return true;
	}
	return false;
}

export function lcsPairs(a: string[], b: string[]): number {
	let prev = new Uint16Array(b.length + 1);
	let cur = new Uint16Array(b.length + 1);
	for (let i = 1; i <= a.length; i++) {
		for (let j = 1; j <= b.length; j++) cur[j] = a[i - 1] === b[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]);
		[prev, cur] = [cur, prev];
	}
	return prev[b.length];
}

// The .txt of some instructions also carries their suffixed siblings (P 110a, P 112a-c) or the next family (R 001),
// which are deliberately not stored. Everything from the first heading of ANOTHER instruction on is cut; a repeat of
// the same code stays and is flagged by the structure check.
function cutForeign(code: string, txt: string): string {
	const lines = txt.split(/\r?\n/);
	const rule = lines.findIndex((l) => /^=+\s*$/.test(l));
	const at = lines.findIndex((l, i) => {
		const m = i > rule && rule !== -1 && /^\s*([A-Z]{1,3}\s?\d{3}[a-z]?)\s+VERPACKUNGSANWEISUNG\b/.exec(l);
		return !!m && m[1].replace(/\s/g, '') !== code;
	});
	return at === -1 ? txt : lines.slice(0, at).join('\n');
}

// Structure of the Markdown (what the app will render) and of the .txt (what it is compared with).
function structureProblems(code: string, md: string, txt: string): string[] {
	const problems: string[] = [];
	const mdLines = md.split('\n');
	const head = /^## P\s?(\d{3})\b/.exec(mdLines[0]);
	if (head?.[1] !== code.slice(1)) problems.push(`Markdown does not start with its own code ${code}: "${mdLines[0].slice(0, 40)}"`);
	const txtLines = txt.split(/\r?\n/);
	if (!txtLines[0].trim().startsWith(code + ' ')) problems.push(`.txt does not start with its own code ${code}: "${txtLines[0].trim().slice(0, 40)}"`);
	const rule = txtLines.findIndex((l) => /^=+\s*$/.test(l));
	if (rule === -1) problems.push('.txt has no ==== rule after its header');
	const txtBody = rule === -1 ? txtLines.slice(1) : txtLines.slice(rule + 1);
	if (mdLines.slice(1).join('\n').includes('(Forts.)')) problems.push('Markdown still contains "(Forts.)"');
	if (mdLines.slice(1).some((l) => PAGE_HEADING.test(l))) problems.push('Markdown contains a further VERPACKUNGSANWEISUNG heading');
	if (txtBody.some((l) => PAGE_HEADING.test(l))) problems.push('.txt contains a further VERPACKUNGSANWEISUNG heading (another instruction or a page header)');
	let width = -1;
	for (const l of mdLines) {
		if (!l.startsWith('|')) width = -1;
		else {
			const w = l.split(/(?<!\\)\|/).length - 2;
			if (width !== -1 && w !== width) problems.push(`ragged table row (${w} cells, table has ${width}): ${l.slice(0, 50)}`);
			if (width === -1) width = w;
		}
	}
	problems.push(...tableProblems(mdLines, txtBody));
	return problems;
}

// A column layout in the source with no pipe table in the extract means the matrix was flattened into prose
// (words present, pairing lost). In a table, the converter puts a group into one cell with <br>; a group header that
// only the description cell has shifts every quantity by a line, so cells of one row must have equal line counts.
// Exempt: header rows (first row of a table, the row before the alignment row, a cell of short stacked fragments "Verpa-<br>ckungs-") and
// "label | text" rows (single short label cell). Everything else uneven fails: err on the side of failing.
const isAlignRow = (l: string | undefined) => !!l && /^\|(\s*:?-+:?\s*\|)+$/.test(l);
const heightOf = (c: string) => c.trim().replace(/(<br>\s*)+$/, '').split('<br>').length;
// 3+ quantity tokens in a row ("0,5 0,5 / 10 5 5", "0,5 – 5 – 30", optional footnote mark) never occur in running prose;
// they are a matrix whose columns were poured into a paragraph (P520), so the pairing is lost.
const QTY = /^(?:\d+(?:,\d+)?|–)(?:<sup>[a-z]\)<\/sup>|[a-z]\))?$/;
function flattened(line: string): boolean {
	let run = 0;
	for (const t of line.replace(/\*\*/g, '').split(/\s+/)) {
		if (t === '/') continue;
		run = QTY.test(t) ? run + 1 : 0;
		if (run >= 3) return true;
	}
	return false;
}

// shortcut: values swapped between ROWS of a real matrix (two LC50 values, two UN numbers in P208) are not detected;
// P208 was compared row by row by hand. Tighten with a row-wise comparison against the .txt if more matrices are added.
function tableProblems(mdLines: string[], txtBody: string[]): string[] {
	const problems: string[] = [];
	const columnar = txtBody.filter((l) => /\S {3,}\S/.test(l.replace(/^\s*(?:[A-Z]{1,3} \d+[a-z]?|[a-z]\)|\(\d+\)|\d+\.)\s+/, '').trim())).length;
	if (columnar >= 2 && !mdLines.some((l) => l.startsWith('|')))
		problems.push(`column layout in the source (${columnar} lines) but no table in the extract`);
	mdLines.forEach((l, i) => {
		if (!l.startsWith('|') && flattened(l)) problems.push(`flattened column matrix in prose (line ${i + 1})`);
		if (!l.startsWith('|') || isAlignRow(l) || !mdLines[i - 1]?.startsWith('|') || isAlignRow(mdLines[i + 1])) return;
		const cs = l.split(/(?<!\\)\|/).slice(1, -1).map((c) => c.trim()).filter(Boolean);
		const stacked = (c: string) => c.includes('-<br>') && c.split('<br>').every((p) => p.length <= 12); // "Verpa-<br>ckungs-<br>gruppe I"
		const header = isAlignRow(mdLines[i - 1]); // P208: title row, alignment row, then the stacked header row
		if ((header && cs.some(stacked)) || cs.length < 2 || new Set(cs.map(heightOf)).size < 2) return;
		const label = cs.length === 2 && /^[A-Z]{1,3} \d+/.test(cs[0]) && heightOf(cs[0]) === 1 && cs[0].length <= 12; // "PP 89 | text"
		if (!label) problems.push(`cells of unequal height: row ${i + 1} (${cs.map(heightOf).join('/')} lines)`);
	});
	return problems.slice(0, 3);
}

// Multiset: first words/numbers that were lost, doubled or changed. Order: prose in reading order, whole text by similarity.
export function verifyInstruction(code: string, md: string, rawTxt: string): { ok: boolean; problems: string[] } {
	const txt = cutForeign(code, rawTxt);
	const problems = structureProblems(code, md, txt);

	const a = tokenizeMd(md);
	const { tokens: b, col } = tokenizeTxtCols(txt, new Set(a));
	const count = new Map<string, number>();
	for (const t of a) count.set(t, (count.get(t) ?? 0) + 1);
	for (const t of b) count.set(t, (count.get(t) ?? 0) - 1);
	const diff = [...count].filter(([, c]) => c !== 0);
	if (diff.length)
		problems.push(
			'token multiset differs: ' +
				diff.slice(0, 8).map(([t, c]) => `"${t}" ${c > 0 ? `only in book (+${c})` : `only in .txt (+${-c})`}`).join(', ')
		);

	const hay = ' ' + b.join(' ') + ' ';
	let cursor = 0;
	for (const run of proseRuns(md)) {
		const at = hay.indexOf(' ' + run + ' ', cursor);
		if (at !== -1) cursor = at + run.length;
		else if (!inColumns(run.split(' '), b, col)) {
			const t = run.split(' ');
			const earlier = hay.includes(' ' + run + ' ');
			problems.push(`token order differs ${earlier ? '(paragraph out of order)' : 'in paragraph'} "${t.slice(0, 8).join(' ')} ..."`);
			break;
		}
	}
	const sim = lcsPairs(a, b) / Math.max(a.length, b.length, 1);
	if (sim < MIN_ORDER_SIMILARITY) problems.push(`token order differs: similarity ${sim.toFixed(3)} < ${MIN_ORDER_SIMILARITY}`);
	return { ok: problems.length === 0, problems };
}
