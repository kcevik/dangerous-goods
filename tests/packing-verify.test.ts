// @vitest-environment node
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { verifyInstruction, MIN_ORDER_SIMILARITY } from '../scripts/packing/verify';

const HEADER = [
	'P001 - VERPACKUNGSANWEISUNG',
	'Quelle: ADR 4.1.4.1',
	'Zweck: Kompakte Arbeitsfassung.',
	'Hinweis: Diese Datei ersetzt nicht die Prüfung des Originaltexts.',
	'',
	'==============================================================================',
	''
].join('\n');

const md = [
	'## P 001 – Flüssige Stoffe',
	'',
	'| Innenverpackungen | Außenverpackungen | Verpa-<br>ckungs-<br>gruppe I | Verpa-<br>ckungs-<br>gruppe II |',
	'|---|---|---|---|',
	'| | Fässer | | |',
	'| aus Glas 10 l<br>aus Metall 40 l | aus Stahl (1A1, 1A2)<br>aus Pappe (1G)<sup>a)</sup> | 250 kg<br>75 kg | 400 kg<br>400 kg |',
	'| a) Nur für Stoffe mit einer Viskosität von mehr als 2680 mm2/s. |  |  |  |',
	'',
	'Die Verpackungen müssen den allgemeinen Vorschriften genügen und dürfen nicht mehr als 400 kg wiegen, wenn sie dicht sind.',
	'',
	'**PP 1** Zusammengesetzte Verpackungen sind nur zugelassen, wenn das Versandstück gekennzeichnet ist.'
].join('\n');

const txt =
	HEADER +
	[
		'(FLÜSSIGE STOFFE)',
		'                          Verpa-      Verpa-',
		' Innenverpackungen  Außenverpackungen   ckungs-      ckungs-',
		'                                         gruppe I    gruppe II',
		' aus Glas   10 l  Fässer',
		' aus Metall 40 l  aus Stahl (1A1, 1A2)    250 kg      400 kg',
		'                  aus Pappe (1G)a)         75 kg      400 kg',
		'a) Nur für Stoffe mit einer Viskosität von mehr als 2680 mm2/s.',
		'Die Verpackungen müssen den allgemeinen Vorschriften genügen und dürfen nicht mehr als 400 kg wiegen, wenn sie',
		'dicht sind.',
		'PP 1   Zusammengesetzte Verpackungen sind nur zugelassen, wenn das Versandstück ge-',
		'       kennzeichnet ist.'
	].join('\n');

const check = (m = md, t = txt, code = 'P001') => verifyInstruction(code, m, t);
const swap = (s: string, from: string, to: string) => {
	expect(s).toContain(from);
	return s.replace(from, to);
};

describe('verifyInstruction', () => {
	it('accepts the same content in different layout (table vs columns, hyphenation, footnote marks, units)', () => {
		const r = check();
		expect(r.problems).toEqual([]);
		expect(r.ok).toBe(true);
	});

	it('rejects a changed number and names it', () => {
		const r = check(swap(md, 'nicht mehr als 400 kg', 'nicht mehr als 40 kg'));
		expect(r.ok).toBe(false);
		expect(r.problems[0]).toMatch(/multiset/);
		expect(r.problems[0]).toContain('"40kg" only in book (+1)');
		expect(r.problems[0]).toContain('"400kg" only in .txt (+1)');
	});

	it('rejects a lost word (either side)', () => {
		const r = check(swap(md, 'allgemeinen ', ''));
		expect(r.problems[0]).toMatch(/"allgemeinen" only in \.txt/);
		expect(check(md, swap(txt, 'dicht ', '')).problems[0]).toMatch(/"dicht" only in book/);
	});

	it('rejects two swapped words in a paragraph although the multiset is unchanged', () => {
		const r = check(swap(md, 'nur zugelassen,', 'zugelassen, nur'));
		expect(r.ok).toBe(false);
		expect(r.problems.join('|')).not.toMatch(/multiset/);
		expect(r.problems[0]).toMatch(/token order differs in paragraph "pp 1 zusammengesetzte/);
	});

	it('rejects a paragraph that moved (multiset and every paragraph intact)', () => {
		const [p, q] = md.split('\n').slice(-1).concat(md.split('\n')[8]);
		const moved = swap(swap(md, p, '@@'), q, p).replace('@@', q);
		const r = check(moved);
		expect(r.problems.join('|')).toMatch(/paragraph out of order/);
	});

	it('rejects a ragged table row', () => {
		const r = check(swap(md, '| 250 kg<br>75 kg | 400 kg<br>400 kg |', '| 250 kg<br>75 kg |'));
		expect(r.problems.join('|')).toMatch(/ragged table row \(3 cells, table has 4\)/);
	});

	it('rejects a leftover (Forts.) in the Markdown', () => {
		const r = check(swap(md, '**PP 1**', '**PP 1** (Forts.)'));
		expect(r.problems.join('|')).toContain('"(Forts.)"');
	});

	it('does not count a page-break (Forts.) in the .txt as content', () => {
		expect(check(md, swap(txt, 'aus Pappe (1G)a)', 'aus Pappe (1G)a) (Forts.)')).ok).toBe(true);
	});

	it('rejects a second VERPACKUNGSANWEISUNG heading on either side', () => {
		expect(check(md + '\n\n**P 002 VERPACKUNGSANWEISUNG P 002**').problems.join('|')).toMatch(/Markdown contains a further VERPACKUNGSANWEISUNG/);
		expect(check(md, txt + '\nP 001        VERPACKUNGSANWEISUNG        P 001').problems.join('|')).toMatch(/\.txt contains a further VERPACKUNGSANWEISUNG/);
	});

	it('cuts the .txt at the first foreign heading (suffixed sibling, other family) but not at a repeat of its own', () => {
		const foreign = (h: string) => txt + '\n\n' + h + '\nNur Text der anderen Anweisung 77 kg.';
		expect(check(md, foreign(' P 112a      VERPACKUNGSANWEISUNG      P 112a')).problems).toEqual([]);
		expect(check(md, foreign(' R 001      VERPACKUNGSANWEISUNG      R 001')).ok).toBe(true);
		const same = check(md, foreign(' P 001      VERPACKUNGSANWEISUNG      P 001'));
		expect(same.ok).toBe(false);
		expect(same.problems.join('|')).toMatch(/further VERPACKUNGSANWEISUNG/);
	});

	it('rejects files that do not start with their own code', () => {
		expect(check(md, txt, 'P002').problems.join('|')).toMatch(/Markdown does not start.*P002.*\.txt does not start.*P002/);
		expect(check(swap(md, '## P 001', '## Liste'), txt).problems[0]).toMatch(/Markdown does not start/);
	});

	it('rejects a .txt without header rule', () => {
		expect(check(md, txt.replace(/=+/, '')).problems.join('|')).toMatch(/no ==== rule/);
	});

	it('pins the similarity floor under the columnar-table minimum (0.79) and above scrambling', () => {
		expect(MIN_ORDER_SIMILARITY).toBe(0.75);
		const words = Array.from({ length: 40 }, (_, i) => 'wort' + i);
		const body = (w: string[]) => w.join(' ');
		const plain = (w: string[]) => HEADER + w.join(' ');
		const mk = (w: string[]) => '## P 001\n\n' + body(w);
		expect(check(mk(words), plain(words)).problems).toEqual([]);
		// reversed text: same multiset, order score far below the floor
		expect(check(mk(words), plain([...words].reverse())).problems.join('|')).toMatch(/similarity 0\.0\d\d < 0\.75/);
	});

	it('documents limits: punctuation and parentheses are not compared; a word swap inside a columnar table is not detected', () => {
		expect(check(swap(md, 'genügen und', 'genügen; und')).ok).toBe(true);
		expect(check(swap(md, '(1A1, 1A2)', '1A1, 1A2')).ok).toBe(true);
		const long = Array.from({ length: 30 }, (_, i) => 'satz' + i).join(' ');
		const tbl = (a: string, b: string) => '## P 001\n\n| Kopf | Menge |\n|---|---|\n| ' + a + ' | 5 kg |\n| ' + b + ' | 7 kg |\n\n' + long;
		const t = HEADER + 'Kopf  Menge\nalpha   5 kg\nbeta    7 kg\n' + long;
		expect(check(tbl('alpha', 'beta'), t).problems).toEqual([]);
		expect(check(tbl('beta', 'alpha'), t).ok).toBe(true); // shortcut pinned: tighten consciously
	});

	it('keeps a hyphenated compound apart when the joined word is not in the book (UN-Kryo-Behälter)', () => {
		const m = '## P 001\n\nDie UN-Kryo-Behälter sind zugelassen und dicht verschlossen.';
		const t = HEADER + 'Die UN-Kryo-\nBehälter sind zugelassen und dicht verschlossen.';
		expect(check(m, t).problems).toEqual([]);
	});
});

describe('table structure (real shapes: P001/P010 misaligned groups, P002 flattened matrix)', () => {
	// P010 as the converter wrote it: the "Fässer" group header sits only in the description cell, so 5 lines face 4 values.
	const p010 = [
		'## P 010',
		'',
		'| Innenverpackungen | Außenverpackungen | höchste Nettomasse |',
		'|---|---|---|',
		'| aus Glas 1 l | Fässer<br>aus Stahl (1A1, 1A2)<br>aus Kunststoff (1H1, 1H2)<br>aus Sperrholz (1D)<br>aus Pappe (1G) | 400 kg<br>400 kg<br>400 kg<br>400 kg |'
	].join('\n');
	const p010txt =
		HEADER +
		[
			' Innenverpackungen   Außenverpackungen   höchste Nettomasse',
			' aus Glas 1 l        Fässer',
			'                     aus Stahl (1A1, 1A2)        400 kg',
			'                     aus Kunststoff (1H1, 1H2)   400 kg',
			'                     aus Sperrholz (1D)          400 kg',
			'                     aus Pappe (1G)              400 kg'
		].join('\n');

	it('rejects a row whose cells have unequal line counts (words all present, quantities wrongly paired)', () => {
		const r = verifyInstruction('P010', p010, p010txt.replace('P001', 'P010'));
		expect(r.ok).toBe(false);
		expect(r.problems.join('|')).toMatch(/cells of unequal height: row 5/);
	});

	it('accepts equal heights, stacked header rows and "PP n | long text" label rows', () => {
		const m = [
			'## P 010',
			'',
			'| UN-<br>Num-<br>mer | Name |',
			'|---|---|',
			'| aus Glas<br>aus Stahl | 1 kg<br>2 kg |',
			'| PP 16 | Ein langer Text<br>auf mehreren<br>Zeilen |'
		].join('\n');
		const t = HEADER.replace('P001', 'P010') + ' UN-  Name\n Num-\n mer\n aus Glas   1 kg\n aus Stahl   2 kg\nPP 16   Ein langer Text\n auf mehreren\n Zeilen';
		const r = verifyInstruction('P010', m, t);
		expect(r.problems.filter((p) => /unequal/.test(p))).toEqual([]);
	});

	it('a word-wrap hyphen inside a long cell does not exempt a row (P141: 11/1/18 lines)', () => {
		const m = '## P 010\n\n| A | B | C |\n|---|---|---|\n| x |  |  |\n| Horden mit Trenn-<br>wänden<br>aus Holz<br>mehr | nicht erforderlich | Kisten<br>aus Stahl |';
		expect(verifyInstruction('P010', m, HEADER.replace('P001', 'P010') + 'x').problems.join('|')).toMatch(/unequal height: row 6/);
	});

	it('rejects a column layout in the .txt when the extract has no table at all (P002)', () => {
		const m = '## P 002\n\nAußenverpackungen Fässer aus Stahl 400 kg aus Pappe 400 kg Kisten aus Holz 250 kg';
		const t = HEADER.replace('P001', 'P002') + 'Außenverpackungen\n Fässer\n aus Stahl (1A1)         400 kg\n aus Pappe (1G)          400 kg\n Kisten\n aus Holz (4C1)         250 kg';
		const r = verifyInstruction('P002', m.replace('(1A1)', '').replace('(1G)', ''), t.replace('(1A1)', '').replace('(1G)', '').replace('(4C1)', ''));
		expect(r.problems.join('|')).toMatch(/column layout in the source \(\d+ lines\) but no table in the extract/);
	});

	it('does not demand a table when the .txt has only prose and label gaps', () => {
		expect(check().problems.join('|')).not.toMatch(/column layout/);
		const prose = '## P 002\n\nPP 1 Ein Satz mit genug Wörtern hier.';
		const t = HEADER.replace('P001', 'P002') + 'PP 1     Ein Satz mit genug Wörtern hier.';
		expect(verifyInstruction('P002', prose, t).problems).toEqual([]);
	});
});

describe('flattened matrices in prose and narrowed exemptions (P520, P141)', () => {
	const P520 = [
		'## P 520',
		'',
		'Die höchstzulässigen Mengen je Verpackung/Versandstück für die Verpackungsmethoden OP1 bis OP8 sind:',
		'',
		'höchstzulässige Nettomasse (kg) für 0,5 0,5 / 10 5 5 / 25 25 50 50 400<sup>b)</sup> feste Stoffe und für zusammengesetzte Verpackungen',
		'',
		'höchstzulässiger Inhalt in Litern für 0,5 – 5 – 30 60 60 225<sup>d)</sup> flüssige Stoffe<sup>c)</sup>'
	].join('\n');
	const t520 = HEADER.replace('P001', 'P520');
	const quantity = (m: string) => verifyInstruction('P520', m, t520 + m.replace(/<[^>]+>/g, '')).problems.join('|');

	it('rejects a quantity matrix flattened into prose (real P520 lines)', () => {
		expect(quantity(P520)).toMatch(/flattened column matrix in prose \(line 5\)/);
		expect(quantity(P520)).toMatch(/line 7/);
	});

	it('accepts prose with a few numbers and a clean table', () => {
		const m = '## P 520\n\nDie Menge beträgt mindestens 10 kg, höchstens 25 kg; siehe 4.1.1.2 und 4.1.3.6 sowie Absatz 5 und 6.\n\n| A | B |\n|---|---|\n| 0,5 | 5 |\n| 10 | 25 |';
		expect(quantity(m)).not.toMatch(/flattened/);
	});

	it('stacked header cells exempt only the row before the alignment row, never a data row', () => {
		const tbl = (row: string) => '## P 010\n\n| A | B |\n|---|---|\n| x | y |\n' + row;
		const t = HEADER.replace('P001', 'P010') + 'x';
		const run = (row: string) => verifyInstruction('P010', tbl(row), t).problems.join('|');
		expect(run('| Kisten<br>aus Stahl-<br>blech | 1 kg |')).toMatch(/unequal height/);
		const header = '## P 010\n\n| Verpa-<br>ckungs-<br>gruppe | Name |\n|---|---|\n| x | y |';
		expect(verifyInstruction('P010', header, t).problems.join('|')).not.toMatch(/unequal/);
	});

	it('label rows need a code like "PP 89"; a group header in a 2-cell row is not exempt', () => {
		const t = HEADER.replace('P001', 'P010') + 'x';
		const run = (row: string) => verifyInstruction('P010', '## P 010\n\n| A | B |\n|---|---|\n| x | y |\n' + row, t).problems.join('|');
		expect(run('| Fässer | aus Stahl<br>aus Pappe |')).toMatch(/unequal height/);
		expect(run('| PP 89 | Text<br>über<br>Zeilen |')).not.toMatch(/unequal/);
		expect(run('| RR 6 | Text<br>über<br>Zeilen |')).not.toMatch(/unequal/);
	});

	it('known limit pinned: values swapped between rows of a real matrix are not detected (P208 was audited by hand)', () => {
		const tbl = (a: string, b: string) => '## P 208\n\n| Nr | LC50 |\n|---|---|\n| 3510 | ' + a + ' |\n| 3512 | ' + b + ' |\n\n' + 'satz '.repeat(30).trim();
		const t = HEADER.replace('P001', 'P208') + 'Nr   LC50\n3510    5000\n3512    4000\n' + 'satz '.repeat(30).trim();
		expect(verifyInstruction('P208', tbl('5000', '4000'), t).problems).toEqual([]);
		expect(verifyInstruction('P208', tbl('4000', '5000'), t).ok).toBe(true); // shortcut pinned: tighten consciously
	});
});

const DIR = 'csvbase/verpackungsgruppen';
const BOOK = 'csvbase/ADR2025-konsolidiert.md';
describe.skipIf(!existsSync(BOOK) || !existsSync(DIR))('real data (csvbase is gitignored)', () => {
	it('verifies a clean pair; P111 passes the foreign-heading cut but is refused for its flattened matrix', async () => {
		const { extractInstructions } = await import('../scripts/packing/extract');
		const book = extractInstructions(readFileSync(BOOK, 'utf8').split('\n'));
		const run = (c: string) => verifyInstruction(c, book.get(c)!, readFileSync(`${DIR}/${c}.txt`, 'utf8'));
		expect(run('P006').problems).toEqual([]);
		expect(run('P111').problems.join('|')).toMatch(/column layout in the source/); // flattened matrix: link only
		expect(run('P111').problems.join('|')).not.toMatch(/VERPACKUNGSANWEISUNG|multiset/); // the cut still works
		expect(readdirSync(DIR).filter((f) => /^P\d{3}\.txt$/.test(f))).toHaveLength(87);
	}, 120_000);
});
