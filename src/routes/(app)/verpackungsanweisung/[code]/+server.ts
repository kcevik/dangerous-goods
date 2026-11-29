import { json } from '@sveltejs/kit'
import { PACKING_CODE } from '$lib/packing/code'
import { bookAccessDenied } from '$lib/server/adrBook/access'
import { renderSlice } from '$lib/server/adrBook/render'
import { collapseEmptyCells } from '$lib/server/packing/collapseEmptyCells'
import { createRateLimiter } from '$lib/server/rateLimit'
import type { RequestHandler } from './$types'

const limiter = createRateLimiter({ max: 60, windowMs: 60 * 1000 })

/**
 * Packing-instruction text for the popup. The isActive check IS the gate (RLS is the backstop);
 * the text is rendered only for verified rows, otherwise body_md never leaves the server.
 */
export const GET: RequestHandler = async ({ params, locals, getClientAddress }) => {
  if (!limiter.check(getClientAddress())) return json({ error: 'rateLimited' }, { status: 429 })

  const denied = await bookAccessDenied(locals)
  if (denied) return denied

  const { code } = params
  if (!PACKING_CODE.test(code)) return json({ error: 'badRequest' }, { status: 400 })

  try {
    const { data, error } = await locals.supabase
      .from('packing_instructions')
      .select('code, title, body_md, book_section, verified')
      .eq('code', code)
      .maybeSingle()
    if (error) return json({ error: 'loadFailed' }, { status: 500 })
    if (!data) return json({ error: 'notFound' }, { status: 404 })

    const verified = data.verified === true
    const body = data.body_md
    const html = verified && typeof body === 'string' && body.trim().length > 0 ? collapseEmptyCells(renderSlice(body)) : null
    return json(
      { code: data.code, title: data.title, html, verified, bookSection: data.book_section },
      { headers: { 'Cache-Control': 'private, no-store' } },
    )
  } catch {
    return json({ error: 'loadFailed' }, { status: 500 })
  }
}
