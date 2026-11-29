import { ADR_OUTLOOK } from '$lib/landing/siteFacts'

/** Data version named in the information-only disclaimer; bump with every yearly import. */
export const DISCLAIMER_DATA_VERSION = 'ADR 2025'

/** One shared notice for everything that shows regulatory texts from another source (draft, lawyer to check). */
export const INFO_DISCLAIMER = `Nur zur Information: gefahrgut.org stellt diese Angaben lediglich dar. Sie sind kein rechtsverbindlicher Text und keine Rechtsberatung. Die Quellen können sich seit unserem Datenstand (${DISCLAIMER_DATA_VERSION}) geändert haben. ${ADR_OUTLOOK} Wir übernehmen keine Gewähr für Richtigkeit, Vollständigkeit und Aktualität. Maßgeblich ist immer die jeweils veröffentlichte Originalquelle.`
