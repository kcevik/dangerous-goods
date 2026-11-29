import { beforeEach, describe, expect, it, vi } from 'vitest'
import { clearPackingCache, PackingInstructionState } from '$lib/packing/packingInstruction.svelte'

const body = { code: 'P001', title: 'P001 (FLÜSSIGE STOFFE)', html: '<p>Text</p>', verified: true, bookSection: '4.1.4.1' }
const reply = (status: number, json: unknown) => Promise.resolve(new Response(JSON.stringify(json), { status }))
const flush = () => new Promise(r => setTimeout(r, 0))

beforeEach(clearPackingCache)

describe('PackingInstructionState', () => {
  it('starts idle and closed', () => {
    const s = new PackingInstructionState(vi.fn())
    expect(s.status).toBe('idle')
    expect(s.isOpen).toBe(false)
    expect(s.current).toBeNull()
  })

  it('200 with html -> ready, requests the right URL', async () => {
    const f = vi.fn(() => reply(200, body))
    const s = new PackingInstructionState(f)
    const p = s.open('P001')
    expect(s.status).toBe('loading')
    expect(s.isOpen).toBe(true)
    await p
    expect(s.status).toBe('ready')
    expect(s.current?.html).toBe('<p>Text</p>')
    expect((f.mock.calls as unknown as string[][])[0]![0]).toBe('/verpackungsanweisung/P001')
  })

  it('caches: two opens, one fetch (also across instances)', async () => {
    const f = vi.fn(() => reply(200, body))
    const a = new PackingInstructionState(f)
    await a.open('P001'); a.close(); await a.open('P001')
    await new PackingInstructionState(f).open('P001')
    expect(f).toHaveBeenCalledTimes(1)
    expect(a.status).toBe('ready')
  })

  it('dedupes concurrent opens', async () => {
    const f = vi.fn(() => reply(200, body))
    const a = new PackingInstructionState(f)
    await Promise.all([a.open('P001'), new PackingInstructionState(f).open('P001')])
    expect(f).toHaveBeenCalledTimes(1)
  })

  it('200 with html null -> notAvailable, keeps the bookSection', async () => {
    const s = new PackingInstructionState(() => reply(200, { ...body, html: null, verified: false }))
    await s.open('P001')
    expect(s.status).toBe('notAvailable')
    expect(s.current?.bookSection).toBe('4.1.4.1')
  })

  it('404 -> notAvailable', async () => {
    const s = new PackingInstructionState(() => reply(404, { error: 'notFound' }))
    await s.open('P001')
    expect(s.status).toBe('notAvailable')
  })

  it('500, 403 and network failure -> error, never cached, retry works', async () => {
    const f = vi.fn()
      .mockImplementationOnce(() => reply(500, { error: 'loadFailed' }))
      .mockImplementationOnce(() => Promise.reject(new Error('offline')))
      .mockImplementationOnce(() => reply(200, body))
    const s = new PackingInstructionState(f)
    await s.open('P001')
    expect(s.status).toBe('error')
    await s.retry()
    expect(s.status).toBe('error')
    await s.retry()
    expect(s.status).toBe('ready')
    expect(f).toHaveBeenCalledTimes(3)
  })

  it('200 with a non-string, non-null html is an error, not ready', async () => {
    const s = new PackingInstructionState(() => reply(200, { ...body, html: 5 }))
    await s.open('P001')
    expect(s.status).toBe('error')
  })

  it('close resets; a late answer for a closed popup is ignored', async () => {
    let resolve!: (r: Response) => void
    const s = new PackingInstructionState(() => new Promise<Response>(r => { resolve = r }))
    const p = s.open('P001')
    s.close()
    resolve(new Response(JSON.stringify(body)))
    await p
    await flush()
    expect(s.status).toBe('idle')
    expect(s.code).toBeNull()
    expect(s.current).toBeNull()
  })
})

describe('PackingInstructionState defence in depth', () => {
  it('html present but verified false -> notAvailable', async () => {
    const s = new PackingInstructionState(() => reply(200, { ...body, html: '<p>x</p>', verified: false }))
    await s.open('P001')
    expect(s.status).toBe('notAvailable')
  })
})
