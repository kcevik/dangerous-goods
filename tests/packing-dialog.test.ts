import { fireEvent, render, screen } from '@testing-library/svelte'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { INFO_DISCLAIMER } from '$lib/disclaimer'
import PackingDialog from '$lib/packing/PackingDialog.svelte'
import { clearPackingCache, PackingInstructionState } from '$lib/packing/packingInstruction.svelte'
import { polyfillDialog } from './helpers/dialog'

beforeAll(polyfillDialog)
beforeEach(clearPackingCache)

const body = { code: 'P001', title: 'P001', html: '<p class="book-x">Zugelassene Verpackungen</p>', verified: true, bookSection: '4.1.4.1' }
const reply = (status: number, json: unknown) => () => Promise.resolve(new Response(JSON.stringify(json), { status }))
const flush = () => new Promise(r => setTimeout(r, 0))

async function open(f: () => Promise<Response>, lang = 'de') {
  const packing = new PackingInstructionState(f)
  const view = render(PackingDialog, { props: { packing, lang } })
  const p = packing.open('P001')
  await flush(); await p; await flush()
  return { packing, ...view, dialog: view.container.querySelector('dialog') as HTMLDialogElement }
}

describe('PackingDialog', () => {
  it('is closed while idle and renders no html', () => {
    const { container } = render(PackingDialog, { props: { packing: new PackingInstructionState(reply(200, body)), lang: 'de' } })
    expect(container.querySelector('dialog')!.open).toBe(false)
    expect(container.querySelector('.book-x')).toBeNull()
  })

  it('ready: labelled title, sanitised html, disclaimer, book link in a new tab', async () => {
    const { dialog, container } = await open(reply(200, body))
    expect(dialog.open).toBe(true)
    const title = container.querySelector(`#${dialog.getAttribute('aria-labelledby')}`)!
    expect(title).toHaveTextContent('Verpackungsanweisung P001')
    expect(container.querySelector('.book-x')).toHaveTextContent('Zugelassene Verpackungen')
    expect(container).toHaveTextContent(INFO_DISCLAIMER)
    const link = screen.getByRole('link', { name: /Im ADR-Buch öffnen/ })
    expect(link.getAttribute('href')).toMatch(/\/regelwerk\/adr\?section=4\.1\.4\.1$/)
    expect(link).toHaveAttribute('target', '_blank')
    expect(link.querySelector('.sr-only')).toHaveTextContent('(öffnet in neuem Tab)')
    expect(link.getAttribute('rel')).toContain('noopener')
    expect(link.className).toContain('min-h-11')
  })

  it('loading: accessible status, no html, disclaimer already there', async () => {
    const packing = new PackingInstructionState(() => new Promise<Response>(() => {}))
    const { container } = render(PackingDialog, { props: { packing, lang: 'de' } })
    void packing.open('P001')
    await flush()
    expect(screen.getByRole('status')).toHaveTextContent('Lade Verpackungsanweisung')
    expect(container.querySelector('.book-x')).toBeNull()
    expect(container).toHaveTextContent(INFO_DISCLAIMER)
  })

  it('notAvailable: only the notice, the book link and the disclaimer', async () => {
    const { container } = await open(reply(200, { ...body, html: null, verified: false }))
    expect(container).toHaveTextContent('Den Text dieser Verpackungsanweisung zeigen wir hier nicht an.')
    expect(screen.getByRole('link', { name: /Im ADR-Buch öffnen/ })).toBeInTheDocument()
    expect(container.querySelector('.book-x')).toBeNull()
    expect(container).toHaveTextContent(INFO_DISCLAIMER)
    expect(screen.queryByRole('button', { name: 'Erneut versuchen' })).toBeNull()
  })

  it('404 is the same notice, falls back to the generic book section', async () => {
    await open(reply(404, { error: 'notFound' }))
    expect(screen.getByRole('link', { name: /Im ADR-Buch öffnen/ }).getAttribute('href')).toMatch(/section=4\.1\.4\.1$/)
  })

  it('error: message, retry button, no html, disclaimer; retry reloads', async () => {
    let n = 0
    const { container } = await open(() => Promise.resolve(++n === 1 ? new Response('{}', { status: 500 }) : new Response(JSON.stringify(body))))
    expect(screen.getByRole('alert')).toHaveTextContent('konnte nicht geladen werden')
    expect(container).toHaveTextContent(INFO_DISCLAIMER)
    const retry = screen.getByRole('button', { name: 'Erneut versuchen' })
    expect(retry.className).toContain('min-h-11')
    await fireEvent.click(retry)
    await flush(); await flush()
    expect(container.querySelector('.book-x')).not.toBeNull()
  })

  it('says "Nur auf Deutsch verfügbar" unless the tool language is de', async () => {
    const en = await open(reply(200, body), 'en')
    expect(en.container).toHaveTextContent('Nur auf Deutsch verfügbar')
    en.unmount()
    clearPackingCache()
    const de = await open(reply(200, body), 'de')
    expect(de.container).not.toHaveTextContent('Nur auf Deutsch verfügbar')
  })

  it('close button (>= 44 px) closes the dialog and resets the state', async () => {
    const { dialog, packing } = await open(reply(200, body))
    const close = screen.getByRole('button', { name: 'Schließen' })
    expect(close.className).toMatch(/min-h-11/)
    expect(close.className).toMatch(/min-w-11/)
    await fireEvent.click(close)
    await flush()
    expect(dialog.open).toBe(false)
    expect(packing.isOpen).toBe(false)
  })

  it('a native close (Escape) resets the state; the browser hands focus back to the trigger', async () => {
    const { dialog, packing } = await open(reply(200, body))
    dialog.removeAttribute('open')
    await fireEvent(dialog, new Event('close'))
    expect(packing.isOpen).toBe(false)
  })

  it('fills the screen below sm', async () => {
    const { dialog } = await open(reply(200, body))
    expect(dialog.className).toContain('max-sm:h-dvh')
    expect(dialog.className).toContain('max-sm:w-full')
  })
})
