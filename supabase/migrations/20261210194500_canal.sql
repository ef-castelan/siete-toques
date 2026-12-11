-- Toques multicanal.
alter table public.toques
  add column canal text not null default 'whatsapp'
    check (canal in ('whatsapp', 'llamada', 'correo', 'linkedin', 'presencial')),
  add column asunto text not null default '';
alter table public.contactos add column estado text not null default 'listo';
