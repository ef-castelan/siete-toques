-- Pulso de la sala: feed público y anónimo (solo puesto y % de oportunidad, nunca nombres ni empresas).
create table public.actividad (
  id bigserial primary key,
  puesto text not null default '',
  fit int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.actividad enable row level security;
create policy "todos ven el pulso" on public.actividad
  for select to anon, authenticated using (true);

create function public.registrar_actividad() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.estado = 'analizando' and new.estado in ('investigando', 'listo') then
    insert into public.actividad (puesto, fit) values (left(new.puesto, 60), new.fit);
  end if;
  return new;
end;
$$;
revoke execute on function public.registrar_actividad() from public, anon, authenticated;

create trigger contactos_registrar_actividad
  after update of estado on public.contactos
  for each row execute function public.registrar_actividad();

alter publication supabase_realtime add table public.actividad;
