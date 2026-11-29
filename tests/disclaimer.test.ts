// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { ADR_OUTLOOK } from '$lib/landing/siteFacts'
import { INFO_DISCLAIMER } from '$lib/disclaimer'

describe('INFO_DISCLAIMER', () => {
  it('says what the owner requires, with the data version and the shared outlook sentence', () => {
    expect(INFO_DISCLAIMER).toMatch(/nur zur Information/i)
    for (const s of ['kein rechtsverbindlicher Text', 'geändert haben', 'keine Gewähr', 'ADR 2025', ADR_OUTLOOK]) {
      expect(INFO_DISCLAIMER).toContain(s)
    }
  })
  it('makes no forbidden claims', () => {
    for (const s of ['rechtssicher', 'immer aktuell', 'amtlich']) expect(INFO_DISCLAIMER.toLowerCase()).not.toContain(s)
  })
})
