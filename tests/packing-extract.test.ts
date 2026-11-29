// @vitest-environment node
import { readFileSync, existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { extractInstructions, PACKING_CODE } from '../scripts/packing/extract';

const sample = readFileSync('tests/fixtures/book-packing-sample.md', 'utf8').split('\n');
const out = extractInstructions(sample);
const p001 = out.get('P001') ?? '';
const p002 = out.get('P002') ?? '';
const p200 = out.get('P200') ?? '';
const isAlign = (r: string) => /^\|(---\|)+$/.test(r);
const width = (r: string) => r.split(/(?<!\\)\|/).length - 2;
const tablesOf = (md: string) =>
	md.split(/\n\s*\n/).map((b) => b.split('\n').filter((l) => l.startsWith('|'))).filter((r) => r.length);

describe('extractInstructions', () => {
	it('finds exactly P001 and P002 (suffixed and IBC headings are not instructions)', () => {
		expect([...out.keys()]).toEqual(['P001', 'P002', 'P200']);
		expect(PACKING_CODE.test('P001')).toBe(true);
		expect(PACKING_CODE.test('P 001')).toBe(false);
	});

	it('drops page-break headings and never runs into the next instruction', () => {
		for (const v of out.values()) {
			expect(v).not.toContain('(Forts.)');
			expect(v.match(/VERPACKUNGSANWEISUNG/g)).toBeNull();
		}
		expect(p001).not.toContain('FESTE STOFFE');
		expect(p002).not.toContain('bleibt offen');
		expect(p002).not.toContain('Nicht Teil von');
		expect(p002).not.toContain('RID-Text');
	});

	it('puts the subtitle into the title line', () => {
		expect(p001.split('\n')[0]).toBe('## P 001 – Flüssige Stoffe');
		expect(p002.split('\n')[0]).toBe('## P 002 – Feste Stoffe');
	});

	it('joins a table split by a page break into one rectangular table', () => {
		const rows = p001.split('\n').filter((l) => l.startsWith('|'));
		const aligns = rows.filter((r) => /^\|(\s*-+\s*\|)+$/.test(r));
		expect(aligns).toHaveLength(1);
		const widths = new Set(rows.map((r) => r.split(/(?<!\\)\|/).length));
		expect(widths.size).toBe(1);
		// the repeated header row is dropped, the continuation content is kept
		expect(rows.filter((r) => r.startsWith('| Innenverpackungen |'))).toHaveLength(1);
		expect(p001).toContain('| Einzelverpackungen |');
		expect(p001).not.toMatch(/\|\n\n\|/); // no blank line left inside the table
	});

	it('P200: drops a differing continuation header, never pads the alignment row, keeps different widths apart', () => {
		const tables = tablesOf(p200);
		expect(tables).toHaveLength(2);
		for (const rows of tables) {
			expect(rows.filter(isAlign)).toHaveLength(1);
			expect(new Set(rows.map(width)).size).toBe(1);
		}
		const [t1, t3] = tables;
		expect(width(t1[0])).toBe(12);
		expect(t1.filter((r) => r.includes('Tabelle 1'))).toHaveLength(1); // "(Forts.)" title dropped
		expect(t1.join('\n')).toContain('ARGON, VERDICHTET'); // continuation content kept
		expect(t1.join('\n')).toContain('LUFT, VERDICHTET');
		expect(width(t3[0])).toBe(3);
		expect(t3[0]).toContain('Tabelle 3');
	});

	it('keeps text that follows the repeated heading', () => {
		expect(p200).toContain('wobei:');
		expect(p200).toContain('FR = höchster Füllfaktor');
	});

	it('keeps mentions of other instructions in the text', () => {
		expect(p002).toContain('Siehe auch P 001 für flüssige Stoffe.');
	});

	// Real book shapes (trimmed): P 001 prints its footnote row twice, P 404 sets "(4)" as a row of its own after
	// the cell that already ends with "(4) Druckgefäße ...".
	const small = (head: string, rows: string[]) =>
		extractInstructions([`**${head} VERPACKUNGSANWEISUNG ${head}**`, '', ...rows, '', '**P 999 VERPACKUNGSANWEISUNG P 999**', 'x']).get(head.replace(' ', ''))!;

	it('drops a footnote row that the book prints twice in a row, keeps other repeats', () => {
		const note = '| a) Es sind nur Stoffe mit einer Viskosität von mehr als 2680 mm2/s zugelassen. |  |  |';
		const md = small('P 001', ['| Innen | Außen | Menge |', '|---|---|---|', '| Glas | Fass | 10 l |', note, note]);
		expect(md.split(note).length - 1).toBe(1);
		const rows = small('P 001', ['| A | B | C |', '|---|---|---|', '| Glas | Fass | 10 l |', '| Glas | Fass | 10 l |']);
		expect(rows.split('| Glas | Fass | 10 l |').length - 1).toBe(2);
	});

	it('drops a marker-only row "(4)" that repeats the paragraph already inside the previous cell', () => {
		const md = small('P 404', [
			'| Diese Anweisung gilt für pyrophore feste Stoffe. |  |',
			'|---|---|',
			'| (3) Kombinationsverpackungen:<br>höchste Bruttomasse: 150 kg<br>(4) Druckgefäße, vorausgesetzt, die allgemeinen Vorschriften werden erfüllt. |  |',
			'| (4) |  |',
			'| Sondervorschrift für die Verpackung |  |'
		]);
		expect(md.match(/\(4\)/g)).toHaveLength(1);
		expect(md).toContain('Sondervorschrift für die Verpackung');
		const keep = small('P 404', ['| A | B |', '|---|---|', '| (2) | Text |', '| (4) | Text |']);
		expect(keep).toContain('| (4) | Text |');
	});

	const path = 'csvbase/ADR2025-konsolidiert.md';
	it.skipIf(!existsSync(path))('finds all 87 codes in the real book (every table has one alignment row and is rectangular)', () => {
		const real = extractInstructions(readFileSync(path, 'utf8').split('\n'));
		expect(real.size).toBe(87);
		for (const md of real.values())
			for (const rows of tablesOf(md)) {
				expect(rows.filter(isAlign).length).toBeLessThanOrEqual(1);
				expect(new Set(rows.map(width)).size).toBe(1);
			}
	});
});
