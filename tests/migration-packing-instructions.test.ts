// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/** Static guard for the packing-instruction texts: read-only for activated users, nothing for anon. */
const path = fileURLToPath(new URL('../supabase/migrations/20261129120000_packing_instructions.sql', import.meta.url))
const SQL = (existsSync(path) ? readFileSync(path, 'utf-8') : '').toLowerCase()

describe('packing_instructions migration', () => {
  it('creates the table with its constrained columns', () => {
    expect(SQL).toMatch(/create table public\.packing_instructions/)
    expect(SQL).toMatch(/code\s+text primary key check \(code ~ '\^p\[0-9\]\{3\}\$'\)/)
    expect(SQL).toMatch(/title\s+text not null/)
    expect(SQL).toMatch(/body_md\s+text not null/)
    expect(SQL).toMatch(/book_section\s+text not null/)
    expect(SQL).toMatch(/source\s+text not null/)
    expect(SQL).toMatch(/verified\s+boolean not null default false/)
  })

  it('enables RLS', () => {
    expect(SQL).toMatch(/alter table public\.packing_instructions enable row level security/)
  })

  it('has exactly one policy: activated read for authenticated', () => {
    expect(SQL.match(/create policy/g)).toHaveLength(1)
    expect(SQL).toMatch(
      /create policy "activated read" on public\.packing_instructions\s+for select to authenticated\s+using \(\(select public\.is_activated\(\)\)\)/,
    )
  })

  it('defines no write policy; revokes everything, then grants SELECT to authenticated only', () => {
    expect(SQL).not.toMatch(/for (insert|update|delete|all)/)
    expect(SQL).toMatch(/revoke all on table public\.packing_instructions from public, anon, authenticated;/)
    const grants = [...SQL.matchAll(/grant ([^;]*?) on [^;]*?to ([^;]*);/g)]
    expect(grants.map((g) => [g[1].trim(), g[2].trim()])).toEqual([['select', 'authenticated']])
    expect(SQL.indexOf('revoke all')).toBeLessThan(SQL.indexOf('grant select'))
  })

  it('the grant check would catch a grant to public or anon', () => {
    const bad = 'grant select on table public.packing_instructions to public;'
    expect([...bad.matchAll(/grant ([^;]*?) on [^;]*?to ([^;]*);/g)][0][2]).toBe('public')
  })
})
