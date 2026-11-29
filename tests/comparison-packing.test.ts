import { fireEvent, render, screen } from '@testing-library/svelte'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import ComparisonView from '$lib/multimodal/ComparisonView.svelte'
import type { Entry } from '$lib/multimodal/types'
import { clearPackingCache } from '$lib/packing/packingInstruction.svelte'
import { polyfillDialog } from './helpers/dialog'

beforeAll(polyfillDialog)
beforeEach(clearPackingCache)
afterEach(() => vi.unstubAllGlobals())

const e = (partial: Partial<Entry>): Entry => ({ unNumber: '1203', sequenceNumber: 1, ...partial })
const data = {
  ADR: [e({ packingInstructions: 'P001, IBC02', specialProvisions: 'P001' })],
  RID: [e({ packingInstructions: 'P001, IBC02' })],
  IMDG: [e({ packingInstructions: 'P001, IBC02' })],
  ICAO: [e({ packingInstructions: 'P001' })],
}
const reference = [e({ packingInstructions: 'P001' })]
const cell = (c: HTMLElement, field: string, mode: string) => c.querySelector(`tr[data-field="${field}"] td[data-mode="${mode}"]`)!
const body = { code: 'P001', title: 'P001', html: '<p>Text</p>', verified: true, bookSection: '4.1.4.1' }

describe('comparison: packing instruction buttons', () => {
  it('ADR cell: P001 is a 44 px button, IBC02 stays text, separators stay', () => {
    const { container } = render(ComparisonView, { props: { unNumber: '1203', data, reference } })
    const td = cell(container, 'packingInstructions', 'ADR')
    const button = td.querySelector('button')!
    expect(td.querySelectorAll('button')).toHaveLength(1)
    expect(button).toHaveTextContent('P001')
    expect(button).toHaveAccessibleName('Verpackungsanweisung P001 öffnen')
    expect(button).toHaveClass('min-h-11', 'min-w-11')
    expect(button).toHaveClass('-my-3', 'decoration-orange-500') // keeps the row slim, visibly clickable
    expect(button.querySelector('svg')).not.toBeNull()
    expect(td.textContent).toContain('P001, IBC02')
  })

  it('other modes, the UN reference and other rows stay plain text', () => {
    const { container } = render(ComparisonView, { props: { unNumber: '1203', data, reference } })
    for (const mode of ['RID', 'IMDG', 'ICAO', 'UN']) expect(cell(container, 'packingInstructions', mode).querySelector('button')).toBeNull()
    expect(cell(container, 'specialProvisions', 'ADR').querySelector('button')).toBeNull()
  })

  it('click opens the dialog with the title and fetches the instruction', async () => {
    const f = vi.fn(() => Promise.resolve(new Response(JSON.stringify(body))))
    vi.stubGlobal('fetch', f)
    const { container } = render(ComparisonView, { props: { unNumber: '1203', data, reference } })
    await fireEvent.click(cell(container, 'packingInstructions', 'ADR').querySelector('button')!)
    expect(await screen.findByText('Verpackungsanweisung P001', { selector: 'h2, h3, [id]' })).toBeInTheDocument()
    expect(f).toHaveBeenCalledWith('/verpackungsanweisung/P001')
  })

  it('demo (locked): plain text, no dialog, no request', () => {
    const f = vi.fn()
    vi.stubGlobal('fetch', f)
    const { container } = render(ComparisonView, { props: { unNumber: '1203', data, reference, demo: true } })
    expect(cell(container, 'packingInstructions', 'ADR').querySelector('button')).toBeNull()
    expect(container.querySelector('dialog')).toBeNull()
    expect(f).not.toHaveBeenCalled()
  })

  it('keeps the deviation hint and the comparison status', () => {
    const dev = { ...data, ADR: [e({ packingInstructions: 'P002' })] }
    const { container } = render(ComparisonView, { props: { unNumber: '1203', data: dev, reference } })
    const td = cell(container, 'packingInstructions', 'ADR')
    expect(td.querySelector('button')).toHaveTextContent('P002')
    expect(td.querySelector('[data-hint]')).not.toBeNull()
    expect(container.querySelector('tr[data-field="packingInstructions"]')).toHaveAttribute('data-status', 'differs')
  })
})
