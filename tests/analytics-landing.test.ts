import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { POSTHOG_HOST, POSTHOG_KEY } from '$lib/analytics/config'
import { POSTHOG_OPTIONS, startLandingAnalytics } from '$lib/analytics/landing'
import { LandingTracker } from '$lib/analytics/landingTracker'

const init = vi.fn()
const capture = vi.fn()
vi.mock('posthog-js', () => ({ default: { init: (...a: unknown[]) => init(...a), capture: (...a: unknown[]) => capture(...a) } }))

describe('LandingTracker', () => {
  const make = () => { const calls: [string, unknown?][] = []; return { calls, t: new LandingTracker((e, p) => calls.push([e, p])) } }

  it('reports each scroll milestone once, in order, even when scrolling back', () => {
    const { calls, t } = make()
    t.scrolled(0, 800, 4800)
    t.scrolled(1000, 800, 4800)   // 25 %
    t.scrolled(2000, 800, 4800)   // 50 %
    t.scrolled(500, 800, 4800)
    t.scrolled(1000, 800, 4800)
    t.scrolled(4000, 800, 4800)   // 100 %
    expect(calls.map((c) => (c[1] as { percent: number }).percent)).toEqual([25, 50, 75, 100])
  })

  it('a page that fits the screen counts as fully read', () => {
    const { calls, t } = make()
    t.scrolled(0, 900, 800)
    expect(calls).toHaveLength(4)
  })

  it('leave is sent once with the deepest scroll and the last section', () => {
    const { calls, t } = make()
    t.scrolled(2000, 800, 4800)
    t.sectionSeen('features'); t.sectionSeen('faq'); t.sectionSeen('')
    t.leave(); t.leave()
    const leaves = calls.filter((c) => c[0] === 'landing_leave')
    expect(leaves).toEqual([['landing_leave', { max_depth: 50, last_section: 'faq' }]])
  })

  it('named events carry no free text from the visitor', () => {
    const { calls, t } = make()
    t.click('cta_click'); t.faqOpened(2)
    expect(calls).toEqual([['cta_click', undefined], ['faq_open', { index: 2 }]])
  })
})

describe('startLandingAnalytics', () => {
  it('is a no-op without a key: posthog is never loaded or initialised', async () => {
    init.mockClear()
    const stop = await startLandingAnalytics('')
    expect(init).not.toHaveBeenCalled()
    expect(() => stop()).not.toThrow()
  })

  it('initialises cookieless, without autocapture, recordings or person profiles', async () => {
    init.mockClear()
    const stop = await startLandingAnalytics('phc_test')
    expect(init).toHaveBeenCalledWith('phc_test', expect.objectContaining({
      api_host: 'https://eu.i.posthog.com', cookieless_mode: 'always', autocapture: false,
      disable_session_recording: true, person_profiles: 'never',
    }))
    stop()
  })

  it('keeps the privacy settings pinned and the host in the EU', () => {
    expect(POSTHOG_OPTIONS).toMatchObject({ cookieless_mode: 'always', autocapture: false, disable_session_recording: true, person_profiles: 'never' })
    expect(POSTHOG_HOST).toBe('https://eu.i.posthog.com')
    expect(typeof POSTHOG_KEY).toBe('string')
  })
})

describe('scope: landing page only', () => {
  const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    return statSync(p).isDirectory() ? files(p) : [p]
  })
  it('posthog is referenced only by lib/analytics and the landing page', () => {
    const users = files('src').filter((f) => /\.(ts|svelte)$/.test(f) && /posthog/i.test(readFileSync(f, 'utf8')))
    for (const f of users) expect(f.startsWith(join('src', 'lib', 'analytics')) || f === join('src', 'routes', '+page.svelte') || f === join('src', 'lib', 'legalPages', 'datenschutz.ts')).toBe(true)
  })
})
