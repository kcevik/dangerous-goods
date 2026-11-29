// @vitest-environment node
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

// jsdom has no layout; the 44 px rule is pinned by classes (measured in Chromium at 375 px, 2026-11-29)
const src = (p: string) => readFileSync(p, 'utf8')

it('book viewer load buttons are 44 px high', () => {
  const s = src('src/lib/regulations/BookViewer.svelte')
  for (const handler of ['loadAdjacent(-1)', 'loadAdjacent(1)', 'loadGapAfter(i)', 'viewer.reset()']) {
    const tag = s.split('\n').find(l => l.includes(handler) && l.includes('<button'))
    expect(tag, handler).toMatch(/min-h-11/)
  }
})

it('points duty references and the Table A section link are 44 px targets', () => {
  expect(src('src/lib/points/AdrRefs.svelte')).toMatch(/min-h-11 min-w-11/)
  expect(src('src/lib/multimodal/MultimodalTool.svelte')).toMatch(/min-h-11 min-w-11 lg:min-h-0/)
})
