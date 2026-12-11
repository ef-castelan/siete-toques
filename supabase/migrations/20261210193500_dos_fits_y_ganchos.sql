-- Dos calificaciones (empresa y contacto), recomendación accionable y datos relacionales.
alter table public.contactos
  add column fit_empresa int not null default 50 check (fit_empresa between 0 and 100),
  add column fit_contacto int not null default 50 check (fit_contacto between 0 and 100),
  add column recomendacion text not null default '',
  add column ganchos jsonb not null default '[]'::jsonb;
