-- 7 Toques: contactos y sus toques de seguimiento, privados por usuario.

create table public.contactos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  nombre text not null default '',
  empresa text not null default '',
  puesto text not null default '',
  telefono text,
  notas text not null default '',
  fit int not null default 50 check (fit between 0 and 100),
  fit_razon text not null default '',
  trato text not null default 'usted' check (trato in ('tu', 'usted')),
  resumen text not null default '',
  fuentes jsonb not null default '[]'::jsonb,
  modo text not null default 'plantilla',
  created_at timestamptz not null default now()
);

create table public.toques (
  id uuid primary key default gen_random_uuid(),
  contacto_id uuid not null references public.contactos on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  numero int not null,
  fecha date not null,
  objetivo text not null default '',
  mensaje text not null default '',
  hecho boolean not null default false,
  created_at timestamptz not null default now()
);

create index on public.contactos (user_id, created_at desc);
create index on public.toques (user_id, fecha);
create index on public.toques (contacto_id);

alter table public.contactos enable row level security;
alter table public.toques enable row level security;

create policy "cada quien ve sus contactos" on public.contactos
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "cada quien ve sus toques" on public.toques
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Contador público en vivo: cuántos seguimientos se han creado en total.
create table public.contador (
  id int primary key default 1 check (id = 1),
  total int not null default 0
);
insert into public.contador (id, total) values (1, 0);
alter table public.contador enable row level security;
create policy "todos ven el contador" on public.contador
  for select to anon, authenticated using (true);

create function public.sumar_contador() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.contador set total = total + 1 where id = 1;
  return new;
end;
$$;
revoke execute on function public.sumar_contador() from public, anon, authenticated;

create trigger contactos_sumar_contador
  after insert on public.contactos
  for each row execute function public.sumar_contador();

alter publication supabase_realtime add table public.contador;
