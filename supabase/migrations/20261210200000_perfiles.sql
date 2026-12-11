-- El perfil comercial vive también en la base, ligado a la sesión del usuario.
create table public.perfiles (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  datos jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.perfiles enable row level security;
create policy "cada quien su perfil" on public.perfiles
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
