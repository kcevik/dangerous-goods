// Landing-page behaviour events, no personal data: scroll depth, sections reached, clicks on named buttons, leaving.
// The capture function is injected so this is testable without PostHog or a browser.

export type Capture = (event: string, props?: Record<string, string | number>) => void

export const SCROLL_MILESTONES = [25, 50, 75, 100] as const

export class LandingTracker {
  private maxDepth = 0
  private lastSection = ''
  private sent = new Set<number>()
  private left = false

  constructor(private capture: Capture) {}

  /** scroll position as a share of the page: reports each milestone once */
  scrolled(scrollTop: number, viewport: number, pageHeight: number) {
    const scrollable = pageHeight - viewport
    const depth = scrollable <= 0 ? 100 : Math.min(100, Math.round(((scrollTop) / scrollable) * 100))
    this.maxDepth = Math.max(this.maxDepth, depth)
    for (const m of SCROLL_MILESTONES) {
      if (depth >= m && !this.sent.has(m)) {
        this.sent.add(m)
        this.capture('scroll_depth', { percent: m })
      }
    }
  }

  /** a section came into view; remembered for the leave event */
  sectionSeen(name: string) {
    if (!name) return
    this.lastSection = name
    this.capture('section_seen', { section: name })
  }

  click(name: string) {
    this.capture(name)
  }

  faqOpened(index: number) {
    this.capture('faq_open', { index })
  }

  /** once per page view */
  leave() {
    if (this.left) return
    this.left = true
    this.capture('landing_leave', { max_depth: this.maxDepth, last_section: this.lastSection })
  }
}
