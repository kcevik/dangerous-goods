// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { collapseEmptyCells } from '$lib/server/packing/collapseEmptyCells'

const table = (...rows: string[]) => `<table><tbody>${rows.join('')}</tbody></table>`

describe('collapseEmptyCells (display only: a boxed paragraph spans the full width)', () => {
  it('lets the first cell span a row whose other cells are all empty', () => {
    const html = table('<tr><td>Folgende Verpackungen<br />sind zugelassen</td>\n<td></td>\n</tr>')
    expect(collapseEmptyCells(html)).toBe(table('<tr><td colspan="2">Folgende Verpackungen<br />sind zugelassen</td></tr>'))
  })

  it('spans over several empty cells and keeps th as th (title row of P208)', () => {
    const html = table('<tr><th>Tabelle 1: Adsorbierte Gase</th><th></th><th></th><th></th><th></th></tr>')
    expect(collapseEmptyCells(html)).toBe(table('<tr><th colspan="5">Tabelle 1: Adsorbierte Gase</th></tr>'))
  })

  it('leaves rows that use more than one column alone ("PP 86 | text", matrix rows)', () => {
    const html = table('<tr><td>PP 86</td><td>Für die UN-Nummern 1381</td></tr>', '<tr><td>3510</td><td>X</td><td></td></tr>')
    expect(collapseEmptyCells(html)).toBe(html)
  })

  it('leaves a row whose first cell is empty and a later cell is not', () => {
    const html = table('<tr><td></td><td>text</td></tr>')
    expect(collapseEmptyCells(html)).toBe(html)
  })

  it('treats whitespace-only cells as empty but never cells with markup or text', () => {
    expect(collapseEmptyCells(table('<tr><td>A</td><td> \n </td></tr>'))).toContain('colspan="2"')
    expect(collapseEmptyCells(table('<tr><td>A</td><td><br /></td></tr>'))).not.toContain('colspan')
    expect(collapseEmptyCells(table('<tr><td>A</td><td>0</td></tr>'))).not.toContain('colspan')
  })

  it('changes only structure: the visible text of the table is identical', () => {
    const html = table('<tr><td>A b</td><td></td></tr>', '<tr><td>PP 1</td><td>c</td></tr>')
    const text = (h: string) => h.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ')
    expect(text(collapseEmptyCells(html))).toBe(text(html))
  })

  it('does not touch a single-cell row, existing colspans, or html without tables', () => {
    expect(collapseEmptyCells(table('<tr><td>A</td></tr>'))).toBe(table('<tr><td>A</td></tr>'))
    const spanned = table('<tr><td colspan="2">A</td><td></td></tr>')
    expect(collapseEmptyCells(spanned)).toBe(spanned)
    expect(collapseEmptyCells('<p>Text</p>')).toBe('<p>Text</p>')
    expect(collapseEmptyCells('')).toBe('')
  })
})
