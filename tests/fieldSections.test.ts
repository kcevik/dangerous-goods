// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { classSection, FIELD_SECTIONS, packingCodeSection } from '$lib/multimodal/fieldSections'

describe('classSection', () => {
  it.each([['1', '2.2.1'], ['1.4', '2.2.1'], ['2', '2.2.2'], ['3', '2.2.3'], ['4.1', '2.2.41'], ['4.3', '2.2.43'], ['5.2', '2.2.52'], ['6.1', '2.2.61'], ['7', '2.2.7'], ['8', '2.2.8'], ['9', '2.2.9']])(
    'class %s → %s', (c, s) => expect(classSection(c)).toBe(s))
  it('unknown or empty classes give no link', () => {
    for (const c of [null, undefined, '', 'x', '4', '0']) expect(classSection(c)).toBeNull()
  })
})

describe('packingCodeSection', () => {
  it('IBC, LP and R codes point at where the book defines them; P codes and others do not', () => {
    expect(packingCodeSection('IBC02')).toBe('4.1.4.2')
    expect(packingCodeSection('LP01')).toBe('4.1.4.3')
    expect(packingCodeSection('R001')).toBe('4.1.4.1')
    expect(packingCodeSection('P001')).toBeNull()
    expect(packingCodeSection('P110a')).toBeNull()
  })
})

it('field sections are the ones checked in the book', () => {
  expect(FIELD_SECTIONS).toEqual({ packingGroup: '2.1.1.3', labels: '5.2.2.2', exceptedQty: '3.5.1', limitedQty: '3.4.1', transportCat: '1.1.3.6.3', kemler: '5.3.2.3', tunnelCode: '8.6.3' })
})
