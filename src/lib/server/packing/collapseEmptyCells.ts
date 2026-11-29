// Display only: a boxed paragraph comes out of the book as a table row whose other cells are all empty.
// Let its first cell span the row so the text uses the full width. Text content never changes.
// shortcut: regex on our own sanitised table HTML (no nesting), rows with an existing colspan are left alone.
const ROW = /<tr>([\s\S]*?)<\/tr>/g
const CELL = /<(t[hd])>([\s\S]*?)<\/\1>/g

export function collapseEmptyCells(html: string): string {
  return html.replace(ROW, (row, inner: string) => {
    const cells = [...inner.matchAll(CELL)]
    if (cells.length < 2) return row
    if (cells.slice(1).some((c) => c[2].trim() !== '')) return row
    if (cells[0][2].trim() === '') return row
    // anything between the cells other than whitespace means a shape we don't know
    if (inner.replace(CELL, '').trim() !== '') return row
    return `<tr><${cells[0][1]} colspan="${cells.length}">${cells[0][2]}</${cells[0][1]}></tr>`
  })
}
