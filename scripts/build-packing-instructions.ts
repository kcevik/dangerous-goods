// Builds data/packing-instructions/Pxxx.md (all extracted instructions) and _report.json (verified or link only).
// Reads the ADR book (ADR_BOOK_PATH, else csvbase/ADR2025-konsolidiert.md) and csvbase/verpackungsgruppen/Pxxx.txt.
import 'dotenv/config';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { extractInstructions, PACKING_CODE } from './packing/extract';
import { verifyInstruction } from './packing/verify';

export type ReportEntry = { code: string; verified: boolean; problems: string[]; sha256?: string };

// Exactly what is written to Pxxx.md; the import re-hashes the file and trusts "verified" only if it still matches.
export const fileContent = (md: string) => md + '\n';
export const sha256 = (text: string) => createHash('sha256').update(text).digest('hex');

// A code without a .txt copy cannot be checked, so it is never verified.
export function buildReport(extracted: Map<string, string>, txtByCode: Map<string, string>) {
	const report: ReportEntry[] = [...extracted].map(([code, md]) => {
		const txt = txtByCode.get(code);
		const sha = sha256(fileContent(md));
		if (txt === undefined) return { code, verified: false, problems: [`no .txt working copy for ${code}`], sha256: sha };
		const r = verifyInstruction(code, md, txt);
		return { code, verified: r.ok, problems: r.problems, sha256: sha };
	});
	return { report, verified: report.filter((r) => r.verified).length, total: report.length };
}

function main() {
	const bookPath = process.env.ADR_BOOK_PATH || 'csvbase/ADR2025-konsolidiert.md';
	const txtDir = 'csvbase/verpackungsgruppen';
	const outDir = 'data/packing-instructions';
	if (!existsSync(bookPath) || !existsSync(txtDir)) throw new Error(`missing ${bookPath} or ${txtDir}`);
	const extracted = extractInstructions(readFileSync(bookPath, 'utf8').split('\n'));
	const txtByCode = new Map(
		readdirSync(txtDir)
			.filter((f) => /^P\d{3}\.txt$/.test(f))
			.map((f) => [f.slice(0, 4), readFileSync(join(txtDir, f), 'utf8')] as const)
	);
	const { report, verified, total } = buildReport(extracted, txtByCode);
	mkdirSync(outDir, { recursive: true });
	for (const [code, md] of extracted) if (PACKING_CODE.test(code)) writeFileSync(join(outDir, `${code}.md`), fileContent(md));
	writeFileSync(join(outDir, '_report.json'), JSON.stringify(report, null, 2) + '\n');
	console.log(`${verified} of ${total} verified, ${total - verified} link only`);
	for (const r of report) if (!r.verified) console.log(`  ${r.code}: ${r.problems[0]}`);
}

if (process.argv[1]?.endsWith('build-packing-instructions.ts')) main();
