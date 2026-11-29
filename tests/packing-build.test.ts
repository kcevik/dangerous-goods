// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { buildReport, fileContent, sha256 } from '../scripts/build-packing-instructions';

const HEADER = 'P001 - VERPACKUNGSANWEISUNG\nQuelle: x\n\n==========\n';
const md = '## P 001\n\nDie Verpackungen müssen dicht sein und nicht mehr als 400 kg wiegen.';
const txt = HEADER + 'Die Verpackungen müssen dicht sein und nicht mehr als 400 kg wiegen.';

describe('buildReport', () => {
	it('passes a good pair, fails a changed number, and never verifies a code without .txt', () => {
		const extracted = new Map([
			['P001', md],
			['P002', md.replace('P 001', 'P 002').replace('400 kg', '40 kg')],
			['P003', md.replace('P 001', 'P 003')]
		]);
		const txts = new Map([
			['P001', txt],
			['P002', txt.replace('P001', 'P002')]
		]);
		const r = buildReport(extracted, txts);
		expect(r.report.map((x) => [x.code, x.verified])).toEqual([['P001', true], ['P002', false], ['P003', false]]);
		expect(r.report[0].problems).toEqual([]);
		expect(r.report[1].problems[0]).toMatch(/multiset/);
		expect(r.report[2].problems).toEqual(['no .txt working copy for P003']);
		expect(r.report.every((x) => x.sha256 === sha256(fileContent(extracted.get(x.code)!)))).toBe(true);
		expect(r.verified).toBe(1);
		expect(r.total).toBe(3);
	});
});
