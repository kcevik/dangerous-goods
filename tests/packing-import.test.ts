// @vitest-environment node
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { sha256 } from '../scripts/build-packing-instructions';
import { missingVerifiedFiles, toRows, upsertRows } from '../scripts/import-packing-instructions';

const dir = 'data/packing-instructions';
const files = new Map([
	['P001', '## P 001 – Flüssige Stoffe\n\ntext one\n'],
	['P002', '## **P 002 VERPACKUNGSANWEISUNG<br>(FEST)**\n\ntext two\n'],
	['P003', '## P 003\n\nfailed text\n'],
	['P004', '## P 004\n\nnot in report\n']
]);
const report = [
	{ code: 'P001', verified: true, problems: [], sha256: sha256(files.get('P001')!) },
	{ code: 'P002', verified: true, problems: [], sha256: sha256(files.get('P002')!) },
	{ code: 'P003', verified: false, problems: ['x'], sha256: sha256(files.get('P003')!) },
	{ code: 'P999', verified: true, problems: [] }
];

describe('toRows', () => {
	const rows = toRows(files, report);
	const by = (c: string) => rows.find((r) => r.code === c)!;
	it('keeps the body only for verified codes', () => {
		expect(by('P001')).toMatchObject({ verified: true, body_md: files.get('P001') });
		expect(by('P003')).toMatchObject({ verified: false, body_md: '' });
	});
	it('a code absent from the report is unverified with empty body', () => {
		expect(by('P004')).toMatchObject({ verified: false, body_md: '' });
	});
	it('a code without file gets no row', () => {
		expect(rows.map((r) => r.code)).toEqual(['P001', 'P002', 'P003', 'P004']);
	});
	it('derives titles and constants', () => {
		expect(by('P001').title).toBe('P001 – Flüssige Stoffe');
		expect(by('P002').title).toBe('P002 VERPACKUNGSANWEISUNG (FEST)');
		expect(by('P004').title).toBe('P004');
		expect(by('P001')).toMatchObject({ book_section: '4.1.4.1', source: 'ADR 2026-01 (BMIMI), Daten ADR 2025' });
	});
	it.skipIf(!existsSync(dir))('real files all get non-empty titles', () => {
		const m = new Map(readdirSync(dir).filter((f) => /^P\d{3}\.md$/.test(f)).map((f) => [f.slice(0, 4), readFileSync(`${dir}/${f}`, 'utf8')]));
		const real = toRows(m, JSON.parse(readFileSync(`${dir}/_report.json`, 'utf8')));
		expect(real).toHaveLength(m.size);
		for (const r of real) expect(r.title.startsWith(r.code) && r.title.length >= 4).toBe(true);
	});
});

describe('toRows hash check', () => {
	const text = '## P 001\n\ntext\n';
	const e = (sha?: string) => [{ code: 'P001', verified: true, problems: [], ...(sha ? { sha256: sha } : {}) }];
	it('an unchanged file stays verified', () => {
		expect(toRows(new Map([['P001', text]]), e(sha256(text)))[0]).toMatchObject({ verified: true, body_md: text });
	});
	it('one changed character makes it unverified with an empty body', () => {
		expect(toRows(new Map([['P001', text.replace('text', 'texT')]]), e(sha256(text)))[0]).toMatchObject({ verified: false, body_md: '' });
	});
	it('a missing hash is unverified', () => {
		expect(toRows(new Map([['P001', text]]), e())[0]).toMatchObject({ verified: false, body_md: '' });
	});
});

describe('toRows fail-closed', () => {
	const one = new Map([['P001', '## P 001\n\ntext\n']]);
	const entry = (verified: unknown, code = 'P001') => ({ code, verified, problems: [], sha256: sha256('## P 001\n\ntext\n') }) as never;
	const run = (...r: unknown[]) => toRows(one, r as never)[0];
	it.each([
		['[false,true]', [entry(false), entry(true)]],
		['[true,false]', [entry(true), entry(false)]],
		['"yes"', [entry('yes')]],
		['1', [entry(1)]],
		['"true"', [entry('true')]],
		['code case variant', [entry(true, 'p001')]],
		['code whitespace variant', [entry(true, 'P001 ')]]
	])('%s stays unverified with empty body', (_n, r) => {
		expect(run(...r)).toMatchObject({ verified: false, body_md: '' });
	});
	it('duplicate true entries stay verified', () => {
		expect(run(entry(true), entry(true))).toMatchObject({ verified: true });
	});
	it('reports verified codes without a file', () => {
		expect(toRows(one, [entry(true), entry(true, 'P002'), entry(false, 'P003')])).toHaveLength(1);
		expect(missingVerifiedFiles(one, [entry(true), entry(true, 'P002'), entry(false, 'P003')])).toEqual(['P002']);
	});
});

describe('upsertRows', () => {
	it('upserts in batches on code into packing_instructions', async () => {
		const calls: { table: string; rows: unknown[]; opts: unknown }[] = [];
		const client = {
			from: (table: string) => ({
				upsert: async (rows: unknown[], opts: unknown) => (calls.push({ table, rows, opts }), { error: null })
			})
		};
		const rows = toRows(files, report);
		await upsertRows(client, rows, 3);
		expect(calls.map((c) => c.rows.length)).toEqual([3, 1]);
		expect(calls[0]).toMatchObject({ table: 'packing_instructions', opts: { onConflict: 'code' } });
		expect(calls[0].rows[0]).toEqual(rows[0]);
	});
	it('throws on a Supabase error', async () => {
		const client = { from: () => ({ upsert: async () => ({ error: { message: 'boom' } }) }) };
		await expect(upsertRows(client, toRows(files, report))).rejects.toThrow('boom');
	});
});
