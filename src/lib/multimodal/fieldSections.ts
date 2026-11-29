// ADR sections that explain each main field of the UN page (headings checked in the converted book, 2026-11-29).
// shortcut: whole sections, not the exact paragraph — the viewer jumps to the heading; refine when users ask.

export function classSection(hazardClass: string | null | undefined): string | null {
  const m = /^(\d)(?:\.(\d))?/.exec((hazardClass ?? '').trim())
  if (!m) return null
  const [, major, minor] = m
  if (['4', '5', '6'].includes(major)) return minor ? `2.2.${major}${minor}` : null
  return ['1', '2', '3', '7', '8', '9'].includes(major) ? `2.2.${major}` : null
}

export const FIELD_SECTIONS = {
  packingGroup: '2.1.1.3',
  labels: '5.2.2.2',
  exceptedQty: '3.5.1',
  limitedQty: '3.4.1',
  transportCat: '1.1.3.6.3',
  kemler: '5.3.2.3',
  tunnelCode: '8.6.3',
} as const

/** where a non-P packing instruction code is defined (P codes open the popup instead) */
export function packingCodeSection(code: string): string | null {
  if (/^IBC\d/.test(code)) return '4.1.4.2'
  if (/^LP\d/.test(code)) return '4.1.4.3'
  if (/^R\d/.test(code)) return '4.1.4.1'
  return null
}
