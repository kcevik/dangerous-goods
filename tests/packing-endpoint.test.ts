// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { freshIp, makeBookEvent } from './helpers/bookEvent'

const renderFail = vi.hoisted(() => ({ on: false }))
vi.mock('$lib/server/adrBook/render', async (importOriginal) => {
  const actual = await importOriginal<typeof import('$lib/server/adrBook/render')>()
  return { ...actual, renderSlice: (md: string) => { if (renderFail.on) throw new Error('render secret'); return actual.renderSlice(md) } }
})

const { PACKING_CODE } = await import('$lib/packing/code')
const { PACKING_CODE: SCRIPT_CODE } = await import('../scripts/packing/extract')
const { GET } = await import('../src/routes/(app)/verpackungsanweisung/[code]/+server')

type Row = { code: string; title: string; body_md: string | null; book_section: string | null; verified: boolean }
const row = (o: Partial<Row> = {}): Row => ({
  code: 'P001', title: 'P001', body_md: 'Secret **body** text', book_section: '4.1.4.1', verified: true, ...o,
})

function fakeClient(result: { data: Row | null; error: unknown }) {
  const calls = { table: '', select: '', eq: [] as unknown[] }
  const q = {
    select: (c: string) => { calls.select = c; return q },
    eq: (...a: unknown[]) => { calls.eq = a; return q },
    maybeSingle: async () => result,
  }
  return { calls, supabase: { from: (t: string) => { calls.table = t; return q } } }
}

async function call(code: string, result: { data: Row | null; error: unknown } = { data: row(), error: null }, opts: Parameters<typeof makeBookEvent>[0] = {}) {
  const c = fakeClient(result)
  const ev = makeBookEvent({ path: `/verpackungsanweisung/${code}`, ...opts })
  Object.assign(ev.locals, { supabase: c.supabase })
  ;(ev as unknown as { params: unknown }).params = { code }
  const res = await GET(ev as never)
  return { res, text: await res.text(), c }
}

describe('GET /verpackungsanweisung/[code]', () => {
  it('401 without session, 403 when locked, no query', async () => {
    const a = await call('P001', undefined, { session: false })
    expect(a.res.status).toBe(401)
    expect(JSON.parse(a.text)).toEqual({ error: 'unauthenticated' })
    const b = await call('P001', undefined, { isActive: false })
    expect(b.res.status).toBe(403)
    expect(JSON.parse(b.text)).toEqual({ error: 'locked' })
    expect(a.c.calls.table + b.c.calls.table).toBe('')
  })

  it('429 after 60 requests from one IP', async () => {
    const ip = freshIp()
    for (let i = 0; i < 60; i++) expect((await call('P001', undefined, { ip })).res.status).toBe(200)
    const r = await call('P001', undefined, { ip })
    expect(r.res.status).toBe(429)
    expect(JSON.parse(r.text)).toEqual({ error: 'rateLimited' })
  })

  it.each(['P1', 'p001', 'P001<script>', 'P0010'])('400 for %s', async (code) => {
    const r = await call(code)
    expect(r.res.status).toBe(400)
    expect(JSON.parse(r.text)).toEqual({ error: 'badRequest' })
    expect(r.c.calls.table).toBe('')
  })

  it('404 when no row', async () => {
    const r = await call('P001', { data: null, error: null })
    expect(r.res.status).toBe(404)
    expect(JSON.parse(r.text)).toEqual({ error: 'notFound' })
  })

  it('500 when the query fails, never an empty 200', async () => {
    const r = await call('P001', { data: null, error: { message: 'boom' } })
    expect(r.res.status).toBe(500)
    expect(JSON.parse(r.text)).toEqual({ error: 'loadFailed' })
  })

  it('200 verified: rendered html, private no-store, exact query', async () => {
    const r = await call('P002', { data: row({ code: 'P002' }), error: null })
    expect(r.res.status).toBe(200)
    expect(r.res.headers.get('Cache-Control')).toBe('private, no-store')
    const b = JSON.parse(r.text)
    expect(b).toMatchObject({ code: 'P002', title: 'P001', verified: true, bookSection: '4.1.4.1' })
    expect(b.html).toContain('<strong')
    expect(r.c.calls.table).toBe('packing_instructions')
    expect(r.c.calls.eq).toEqual(['code', 'P002'])
  })

  it('unverified row: html null and the body text is not sent', async () => {
    const r = await call('P001', { data: row({ verified: false }), error: null })
    expect(r.res.status).toBe(200)
    expect(JSON.parse(r.text).html).toBeNull()
    expect(r.text).not.toContain('Secret')
    expect(r.text).not.toContain('body_md')
  })

  it('verified but empty body: html null', async () => {
    const r = await call('P001', { data: row({ body_md: '' }), error: null })
    expect(JSON.parse(r.text).html).toBeNull()
  })

  it('hostile Markdown is sanitised', async () => {
    const md = '<script>alert(1)</script>\n\n<img src=x onerror=alert(2)>\n\n[x](javascript:alert(3))'
    const r = await call('P001', { data: row({ body_md: md }), error: null })
    const html: string = JSON.parse(r.text).html
    expect(html).not.toMatch(/<script|onerror|javascript:/i)
  })

  it('whitespace-only body: html null', async () => {
    const r = await call('P001', { data: row({ body_md: ' \n\t ' }), error: null })
    expect(JSON.parse(r.text).html).toBeNull()
  })

  it.each(['yes', 1])('non-true verified (%s) is treated as unverified', async (v) => {
    const r = await call('P001', { data: row({ verified: v as never }), error: null })
    const b = JSON.parse(r.text)
    expect(b.html).toBeNull()
    expect(b.verified).toBe(false)
    expect(r.text).not.toContain('Secret')
  })

  it('a thrown supabase call answers 500 loadFailed without the message', async () => {
    const ev = makeBookEvent({ path: '/verpackungsanweisung/P001' })
    Object.assign(ev.locals, { supabase: { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => { throw new Error('net secret') } }) }) }) } })
    ;(ev as unknown as { params: unknown }).params = { code: 'P001' }
    const res = await GET(ev as never)
    const text = await res.text()
    expect(res.status).toBe(500)
    expect(JSON.parse(text)).toEqual({ error: 'loadFailed' })
    expect(text).not.toContain('secret')
  })

  it('a throwing renderer answers 500 loadFailed', async () => {
    renderFail.on = true
    try {
      const r = await call('P001')
      expect(r.res.status).toBe(500)
      expect(JSON.parse(r.text)).toEqual({ error: 'loadFailed' })
    } finally { renderFail.on = false }
  })

  it('selects exactly the needed columns', async () => {
    const r = await call('P001')
    expect(r.c.calls.select.split(',').map((c) => c.trim())).toEqual(['code', 'title', 'body_md', 'book_section', 'verified'])
  })

  it('shares the PACKING_CODE pattern with the build script', () => {
    expect(SCRIPT_CODE.source).toBe(PACKING_CODE.source)
    expect(SCRIPT_CODE.flags).toBe(PACKING_CODE.flags)
  })
})
