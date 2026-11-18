-- F12: registro de notificaciones (correo, WhatsApp, Telegram), opt-in de WhatsApp y time-lapses
-- ligados a producto, pedido y trabajo de impresión (spec §12, task F12).

create table public.notification_log (
  id uuid primary key default gen_random_uuid(),
  channel text not null check (channel in ('email', 'whatsapp', 'telegram')),
  audience text not null default 'customer' check (audience in ('customer', 'team')),
  event text not null,
  template text,
  recipient text not null,
  order_id uuid,
  status text not null check (status in ('sent', 'failed', 'skipped')),
  provider_message_id text,
  error text,
  payload jsonb not null default '{}'::jsonb,
  -- Evita repetir la misma alerta interna en cada corrida del cron.
  dedupe_key text unique,
  created_at timestamptz not null default now()
);

create index notification_log_order_idx on public.notification_log (order_id);
create index notification_log_created_idx on public.notification_log (created_at desc);

-- Consentimiento explícito para WhatsApp (LFPDPPP + reglas de Meta). Se guarda el texto aceptado.
create table public.notification_optins (
  id uuid primary key default gen_random_uuid(),
  channel text not null default 'whatsapp' check (channel in ('whatsapp')),
  phone text not null check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  profile_id uuid references public.profiles (id) on delete cascade,
  order_id uuid,
  consent_text text not null check (length(trim(consent_text)) > 0),
  source text not null default 'checkout' check (source in ('checkout', 'cuenta', 'admin')),
  opted_in_at timestamptz not null default now(),
  revoked_at timestamptz,
  unique (channel, phone)
);

create index notification_optins_profile_idx on public.notification_optins (profile_id);

alter table public.notification_log enable row level security;
alter table public.notification_optins enable row level security;

-- Escritura solo desde el servidor (service role). El equipo comercial consulta el registro.
create policy "notification_log: owner, admin y ventas leen"
on public.notification_log for select to authenticated
using (public.has_role(array['owner', 'admin', 'ventas']::public.user_role[]));

create policy "notification_optins: el cliente ve los suyos"
on public.notification_optins for select to authenticated
using (profile_id = auth.uid());

create policy "notification_optins: owner, admin y ventas leen"
on public.notification_optins for select to authenticated
using (public.has_role(array['owner', 'admin', 'ventas']::public.user_role[]));

create policy "notification_optins: el cliente revoca el suyo"
on public.notification_optins for update to authenticated
using (profile_id = auth.uid())
with check (profile_id = auth.uid() and revoked_at is not null);

grant select on public.notification_log to authenticated;
grant select, update (revoked_at) on public.notification_optins to authenticated;

-- Time-lapses: se reutiliza product_images con kind = 'timelapse' y se liga al pedido o a la impresión.
alter table public.product_images
  add column order_id uuid,
  add column print_job_id uuid,
  add column mime_type text;

-- Las tablas de pedidos y cola de impresión llegan en otra migración; la llave foránea se agrega si ya existen.
do $$
begin
  if to_regclass('public.orders') is not null then
    alter table public.product_images
      add constraint product_images_order_fk foreign key (order_id) references public.orders (id) on delete set null;
    alter table public.notification_log
      add constraint notification_log_order_fk foreign key (order_id) references public.orders (id) on delete set null;
  end if;
  if to_regclass('public.print_jobs') is not null then
    alter table public.product_images
      add constraint product_images_print_job_fk foreign key (print_job_id) references public.print_jobs (id) on delete set null;
  end if;
end;
$$;

-- Los videos de time-lapse pesan más que una foto. Las fotos siguen limitadas a 10 MB en el servidor.
update storage.buckets set file_size_limit = 52428800 where id = 'store-media';
