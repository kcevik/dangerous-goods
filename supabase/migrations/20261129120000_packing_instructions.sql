-- Packing instructions (ADR 4.1.4.1, P001..P99x): texts extracted from the ADR book.
-- Read-only reference data for activated accounts, same gate as the regulation tables.
-- Written only with the service-role key by the import script (bypasses RLS).

create table public.packing_instructions (
  code         text primary key check (code ~ '^P[0-9]{3}$'),
  title        text not null,
  body_md      text not null,
  book_section text not null,
  source       text not null,
  verified     boolean not null default false
);

alter table public.packing_instructions enable row level security;

create policy "activated read" on public.packing_instructions
  for select to authenticated
  using ((select public.is_activated()));

-- No insert/update/delete policy; privileges: nothing for public/anon, SELECT only for authenticated.
revoke all on table public.packing_instructions from public, anon, authenticated;
grant select on table public.packing_instructions to authenticated;
