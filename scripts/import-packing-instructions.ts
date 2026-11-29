// Upserts data/packing-instructions/Pxxx.md into public.packing_instructions (service-role key from .env).
// Unverified texts are stored with an empty body: a text that failed verification never reaches the database.
import 'dotenv/config';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { sha256, type ReportEntry } from './build-packing-instructions';

export type PackingRow = {
	code: string;
	title: string;
	body_md: string;
	book_section: '4.1.4.1';
	source: string;
	verified: boolean;
};

const SOURCE = 'ADR 2026-01 (BMIMI), Daten ADR 2025';

// "## **P 002 VERPACKUNGSANWEISUNG<br>(FEST)**" -> "P002 VERPACKUNGSANWEISUNG (FEST)"
function titleOf(code: string, md: string): string {
	const first = md.split('\n').find((l) => l.trim()) ?? '';
	const t = first
		.replace(/<br\s*\/?>/gi, ' ')
		.replace(/<[^>]*>/g, '')
		.replace(/[#*_]/g, '')
		.replace(/\s+/g, ' ')
		.trim()
		.replace(/^P\s?(\d{3})/, 'P$1');
	return t.startsWith(code) ? t : code;
}

export function toRows(files: Map<string, string>, report: ReportEntry[]): PackingRow[] {
	// Fail-closed: every entry for the code must be strictly `true` AND carry the hash of the file as it is now
	// (a hand edit after build:packing, or a missing hash, keeps the body out).
	const verified = new Set<string>();
	for (const code of new Set(report.map((r) => r.code))) {
		const text = files.get(code);
		if (text !== undefined && report.filter((r) => r.code === code).every((r) => r.verified === true && r.sha256 === sha256(text))) verified.add(code);
	}
	return [...files].map(([code, md]) => {
		const ok = verified.has(code);
		return { code, title: titleOf(code, md), body_md: ok ? md : '', book_section: '4.1.4.1', source: SOURCE, verified: ok };
	});
}

export function missingVerifiedFiles(files: Map<string, string>, report: ReportEntry[]): string[] {
	return [...new Set(report.filter((r) => r.verified === true && !files.has(r.code)).map((r) => r.code))];
}

type Upserter = { from(t: string): { upsert(rows: PackingRow[], o: { onConflict: string }): PromiseLike<{ error: { message: string } | null }> } };

export async function upsertRows(client: Upserter, rows: PackingRow[], batch = 100) {
	for (let i = 0; i < rows.length; i += batch) {
		const { error } = await client.from('packing_instructions').upsert(rows.slice(i, i + batch), { onConflict: 'code' });
		if (error) throw new Error(`upsert failed: ${error.message}`);
	}
}

async function main() {
	const dir = 'data/packing-instructions';
	const fail = (m: string): never => (console.error(m), process.exit(1));
	if (!existsSync(join(dir, '_report.json'))) fail(`${dir}/_report.json missing - run pnpm build:packing first`);
	const url = process.env.PUBLIC_SUPABASE_URL;
	const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
	if (!url || !key) fail('Missing PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env');
	const report: ReportEntry[] = JSON.parse(readFileSync(join(dir, '_report.json'), 'utf8'));
	const files = new Map(
		readdirSync(dir)
			.filter((f) => /^P\d{3}\.md$/.test(f))
			.map((f) => [f.slice(0, 4), readFileSync(join(dir, f), 'utf8')] as const)
	);
	const rows = toRows(files, report);
	if (!rows.length) fail('no Pxxx.md files in ' + dir);
	for (const c of missingVerifiedFiles(files, report)) console.warn(`warning: ${c} is verified in the report but has no file`);
	await upsertRows(createClient(url!, key!), rows);
	const v = rows.filter((r) => r.verified).length;
	console.log(`upserted ${rows.length} rows (${v} verified, ${rows.length - v} without text)`);
}

if (process.argv[1]?.endsWith('import-packing-instructions.ts')) main().catch((e) => (console.error(e.message), process.exit(1)));
