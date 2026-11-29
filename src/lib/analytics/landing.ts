import { POSTHOG_HOST, POSTHOG_KEY } from './config'
import { LandingTracker } from './landingTracker'

/** Settings that keep it cookieless and free of personal data; pinned by tests. */
export const POSTHOG_OPTIONS = {
  api_host: POSTHOG_HOST,
  cookieless_mode: 'always',
  autocapture: false,
  capture_pageview: true,
  disable_session_recording: true,
  disable_surveys: true,
  person_profiles: 'never',
} as const

const sectionName = (el: Element) => el.id || (el.getAttribute('aria-labelledby') ?? '').replace(/-heading$/, '')

/** Starts tracking on the landing page; returns a cleanup. Does nothing without a project key. */
export async function startLandingAnalytics(key: string = POSTHOG_KEY): Promise<() => void> {
  if (!key || typeof window === 'undefined') return () => {}
  const { default: posthog } = await import('posthog-js')
  posthog.init(key, { ...POSTHOG_OPTIONS })
  const tracker = new LandingTracker((event, props) => posthog.capture(event, props))

  const onScroll = () => tracker.scrolled(window.scrollY, window.innerHeight, document.documentElement.scrollHeight)
  const onClick = (e: MouseEvent) => {
    const a = (e.target as Element | null)?.closest?.('a[href^="/registrieren"]')
    if (a) tracker.click('cta_click')
  }
  const onToggle = (e: Event) => {
    const d = e.target as HTMLDetailsElement
    if (d.tagName === 'DETAILS' && d.open) tracker.faqOpened([...document.querySelectorAll('#faq details')].indexOf(d))
  }
  const seen = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver((entries) => {
    for (const en of entries) if (en.isIntersecting) { tracker.sectionSeen(sectionName(en.target)); seen?.unobserve(en.target) }
  }, { threshold: 0.4 })
  document.querySelectorAll('main section, section').forEach((s) => seen?.observe(s))

  window.addEventListener('scroll', onScroll, { passive: true })
  document.addEventListener('click', onClick)
  document.addEventListener('toggle', onToggle, true)
  const onHide = () => { if (document.visibilityState === 'hidden') tracker.leave() }
  document.addEventListener('visibilitychange', onHide)
  window.addEventListener('pagehide', () => tracker.leave())
  return () => {
    window.removeEventListener('scroll', onScroll)
    document.removeEventListener('click', onClick)
    document.removeEventListener('toggle', onToggle, true)
    document.removeEventListener('visibilitychange', onHide)
    seen?.disconnect()
    tracker.leave()
  }
}
