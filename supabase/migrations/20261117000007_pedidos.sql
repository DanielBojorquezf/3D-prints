-- F5 y F6: carrito, pedidos, pagos, cola de impresión y máquina de estados (spec §4.5, §7.4, §7.5, §11).

create type public.order_status as enum (
  'pending_payment', 'paid', 'in_queue', 'printing', 'post_processing', 'ready',
  'shipped', 'delivered', 'picked_up', 'cancelled', 'refunded', 'expired'
);
create type public.sales_channel as enum ('web', 'whatsapp', 'marketplace', 'mercadolibre', 'presencial');
create type public.shipping_method as enum ('pickup', 'local_delivery', 'parcel');
create type public.item_fulfillment as enum ('from_stock', 'print');
create type public.payment_provider as enum ('mercadopago', 'cash', 'transfer_manual');
create type public.payment_status as enum ('pending', 'in_process', 'approved', 'rejected', 'cancelled', 'expired', 'refunded');
create type public.print_job_status as enum ('queued', 'printing', 'done', 'failed', 'cancelled');

-- Carrito persistente. Los invitados lo encuentran por `token` (cookie httpOnly); al entrar se liga al perfil.
create table public.carts (
  id uuid primary key default gen_random_uuid(),
  token uuid not null unique default gen_random_uuid(),
  profile_id uuid references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index carts_one_per_profile on public.carts (profile_id) where profile_id is not null;

create table public.cart_items (
  id uuid primary key default gen_random_uuid(),
  cart_id uuid not null references public.carts (id) on delete cascade,
  variant_id uuid not null references public.variants (id),
  qty integer not null check (qty between 1 and 20),
  params jsonb not null default '{}'::jsonb,
  params_hash text generated always as (public.params_key(params)) stored,
  preview_png_path text,
  unit_price_cents integer not null check (unit_price_cents >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (cart_id, variant_id, params_hash)
);

create sequence public.order_number_seq start 1;

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  number text not null unique default ('IMP-' || lpad(nextval('public.order_number_seq')::text, 6, '0')),
  profile_id uuid references public.profiles (id) on delete set null,
  contact_name text not null default '',
  guest_email text,
  guest_phone text,
  status public.order_status not null default 'pending_payment',
  channel public.sales_channel not null default 'web',
  subtotal_cents integer not null check (subtotal_cents >= 0),
  shipping_cents integer not null default 0 check (shipping_cents >= 0),
  discount_cents integer not null default 0 check (discount_cents >= 0),
  total_cents integer not null check (total_cents >= 0),
  shipping_method public.shipping_method not null default 'pickup',
  shipping_zone text,
  shipping_address jsonb,
  tracking_code text,
  notes text not null default '',
  internal_notes text not null default '',
  payment_method text not null default 'manual' check (payment_method in ('card', 'oxxo', 'spei', 'manual')),
  public_token text not null default encode(extensions.gen_random_bytes(18), 'hex'),
  expires_at timestamptz,
  paid_at timestamptz,
  needs_review boolean not null default false,
  review_reason text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (total_cents = subtotal_cents + shipping_cents - discount_cents)
);

create index orders_status_idx on public.orders (status, created_at desc);
create index orders_profile_idx on public.orders (profile_id, created_at desc);
create index orders_paid_idx on public.orders (paid_at);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id),
  variant_id uuid references public.variants (id),
  product_name text not null,
  variant_name text not null default '',
  sku text not null default '',
  qty integer not null check (qty between 1 and 100),
  params jsonb not null default '{}'::jsonb,
  preview_path text,
  final_3mf_path text,
  model_version_id uuid references public.model_versions (id),
  slice_result_id uuid references public.slice_results (id),
  unit_price_cents integer not null check (unit_price_cents >= 0),
  fulfillment public.item_fulfillment not null default 'print',
  stock_item_id uuid references public.stock_items (id),
  reserved_qty integer not null default 0 check (reserved_qty >= 0),
  created_at timestamptz not null default now()
);

create index order_items_order_idx on public.order_items (order_id);

-- Costo calculado al vender. Tabla aparte para que ventas y clientes no lo vean (F2, criterio 3).
create table public.order_item_costs (
  order_item_id uuid primary key references public.order_items (id),
  unit_cost_cents integer not null check (unit_cost_cents >= 0),
  source text not null default 'reference' check (source in ('reference', 'final', 'manual')),
  computed_at timestamptz not null default now()
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id),
  provider public.payment_provider not null,
  provider_order_id text,
  provider_payment_id text,
  method text not null default '',
  status public.payment_status not null default 'pending',
  status_detail text not null default '',
  amount_cents integer not null check (amount_cents >= 0),
  ticket_url text,
  reference text,
  expires_at timestamptz,
  proof_path text,
  note text not null default '',
  raw jsonb not null default '{}'::jsonb,
  recorded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index payments_provider_payment_uq on public.payments (provider, provider_payment_id) where provider_payment_id is not null;
create index payments_order_idx on public.payments (order_id);

-- Línea de tiempo del pedido (la del cliente omite las internas).
create table public.order_events (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders (id),
  kind text not null check (kind in ('status', 'payment', 'note', 'notification')),
  from_status public.order_status,
  to_status public.order_status,
  message text not null default '',
  is_internal boolean not null default false,
  actor_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index order_events_order_idx on public.order_events (order_id, created_at);

-- Notificaciones recibidas de proveedores: la llave única hace idempotente el webhook.
create table public.webhook_events (
  id bigint generated always as identity primary key,
  provider text not null,
  event_key text not null,
  topic text not null default '',
  payload jsonb not null default '{}'::jsonb,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  error text,
  unique (provider, event_key)
);

create table public.print_jobs (
  id uuid primary key default gen_random_uuid(),
  order_item_id uuid references public.order_items (id),
  order_id uuid references public.orders (id),
  stock_item_id uuid references public.stock_items (id),
  variant_id uuid references public.variants (id),
  model_version_id uuid references public.model_versions (id),
  slice_result_id uuid references public.slice_results (id),
  title text not null default '',
  qty integer not null default 1 check (qty between 1 and 100),
  status public.print_job_status not null default 'queued',
  priority integer not null default 0,
  estimated_seconds integer,
  colors jsonb not null default '[]'::jsonb,
  spools_used jsonb not null default '[]'::jsonb,
  grams_used numeric(10, 2) not null default 0,
  started_at timestamptz,
  finished_at timestamptz,
  failure_reason text,
  notes text not null default '',
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index print_jobs_status_idx on public.print_jobs (status, priority desc, created_at);
create index print_jobs_order_idx on public.print_jobs (order_id);

do $$
declare
  t text;
begin
  foreach t in array array['carts', 'cart_items', 'orders', 'payments', 'print_jobs'] loop
    execute format(
      'create trigger %I before update on public.%I for each row execute function public.set_updated_at()',
      t || '_updated_at', t
    );
  end loop;
end;
$$;

-- Cualquier persona del equipo puede cerrar un trabajo de la cola, así que ventas también descuenta filamento.
create or replace function public.consume_filament(
  p_spool_id uuid, p_grams numeric, p_reason public.movement_kind default 'print_consume', p_ref uuid default null,
  p_order_id uuid default null, p_note text default ''
)
returns public.spools
language plpgsql
security definer
set search_path = ''
as $$
declare
  spool public.spools;
  taken numeric(10, 2);
begin
  if not public.inventory_actor_ok(array['owner', 'admin', 'lab', 'ventas']::public.user_role[]) then
    raise exception 'Tu rol no puede descontar filamento.' using errcode = '42501';
  end if;
  if p_reason not in ('print_consume', 'failed_print', 'adjust') then
    raise exception 'El consumo de filamento solo puede ser impresión, impresión fallida o ajuste.' using errcode = '22023';
  end if;
  if p_grams is null or p_grams <= 0 then
    raise exception 'Los gramos consumidos deben ser mayores que cero.' using errcode = '22023';
  end if;

  select * into spool from public.spools where id = p_spool_id for update;
  if not found then
    raise exception 'El carrete no existe.' using errcode = 'P0002';
  end if;
  if spool.status = 'empty' then
    raise exception 'El carrete está marcado como vacío. Elige otro carrete.' using errcode = 'P0001';
  end if;

  taken := least(round(p_grams, 2), spool.remaining_g);

  update public.spools
  set remaining_g = remaining_g - taken,
      status = case when status = 'sealed' then 'open'::public.spool_status else status end,
      opened_at = coalesce(opened_at, now())
  where id = p_spool_id
  returning * into spool;

  insert into public.inventory_movements (kind, spool_id, grams, ref_id, order_id, note, actor_id)
  values (p_reason, p_spool_id, -taken, p_ref, p_order_id,
    case when taken < round(p_grams, 2)
      then trim(coalesce(p_note, '') || format(' Se pidieron %s g; el carrete solo tenía %s g.', round(p_grams, 2), taken))
      else coalesce(p_note, '') end,
    auth.uid());
  return spool;
end;
$$;

-- Defaults de envíos (§7.7). El admin los cambia en settings.
insert into public.settings (key, value) values
  ('shipping', '{
    "pickup": {"enabled": true, "label": "Recoger en el taller", "details": "Te mandamos la dirección y el horario cuando tu pedido esté listo."},
    "local_delivery": {"enabled": true, "label": "Entrega local", "zones": [
      {"id": "centro", "name": "Zona centro", "cents": 5000},
      {"id": "norte", "name": "Zona norte", "cents": 7000},
      {"id": "sur", "name": "Zona sur", "cents": 7000}
    ]},
    "parcel": {"enabled": true, "label": "Paquetería a todo México", "cents": 18900, "carrier": "Paquetería nacional"},
    "free_over_cents": null,
    "manual_payment_instructions": "Paga en efectivo al recoger o por transferencia a la cuenta que te enviamos por WhatsApp. Apartamos tu pedido 3 días."
  }'::jsonb)
on conflict (key) do nothing;

-- Costo unitario de referencia (§9.2) con los valores de settings.pricing o los del §9.1.
create or replace function public.estimate_unit_cost(p_variant_id uuid)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  pricing jsonb;
  sr public.slice_results;
  cost_per_g numeric;
begin
  select sr2.* into sr
  from public.variants v join public.slice_results sr2 on sr2.id = v.slice_result_id
  where v.id = p_variant_id;
  if not found then
    return null;
  end if;

  select value into pricing from public.settings where key = 'pricing';
  pricing := coalesce(pricing, '{}'::jsonb);
  select coalesce(avg(cost_per_kg_cents), 40000) / 1000.0 into cost_per_g
  from public.filaments where archived_at is null;

  return round(
    sr.total_grams * cost_per_g * (1 + coalesce((pricing ->> 'waste_pct')::numeric, 8) / 100)
    + (sr.print_seconds / 3600.0) * coalesce((pricing ->> 'machine_rate_cents_per_hour')::numeric, 1000)
    + coalesce((pricing ->> 'default_post_minutes')::numeric, 5) * coalesce((pricing ->> 'labor_rate_cents_per_min')::numeric, 300)
  )::integer;
end;
$$;

-- Transiciones válidas del §7.4. La usan transition_order y las pruebas.
create or replace function public.order_transition_allowed(p_from public.order_status, p_to public.order_status)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select (p_from, p_to) in (
    ('pending_payment'::public.order_status, 'paid'::public.order_status),
    ('pending_payment', 'expired'),
    ('pending_payment', 'cancelled'),
    ('paid', 'in_queue'),
    ('paid', 'ready'),
    ('paid', 'cancelled'),
    ('in_queue', 'printing'),
    ('in_queue', 'cancelled'),
    ('printing', 'in_queue'),
    ('printing', 'post_processing'),
    ('printing', 'cancelled'),
    ('post_processing', 'ready'),
    ('ready', 'shipped'),
    ('ready', 'picked_up'),
    ('shipped', 'delivered'),
    ('cancelled', 'refunded')
  )
$$;

create or replace function public.order_status_label(p public.order_status)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p
    when 'pending_payment' then 'Pendiente de pago'
    when 'paid' then 'Pagado'
    when 'in_queue' then 'En cola'
    when 'printing' then 'Imprimiendo'
    when 'post_processing' then 'Acabado'
    when 'ready' then 'Listo'
    when 'shipped' then 'Enviado'
    when 'delivered' then 'Entregado'
    when 'picked_up' then 'Recogido'
    when 'cancelled' then 'Cancelado'
    when 'refunded' then 'Reembolsado'
    when 'expired' then 'Vencido'
  end
$$;

-- Al pagar: confirma reservas de existencias, genera print_jobs y encola order_finalize.
create or replace function public.order_on_paid(p_order public.orders)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  item record;
  stock public.stock_items;
  sr public.slice_results;
  colors jsonb;
begin
  for item in
    select oi.*, v.customizable, p.fulfillment as product_fulfillment
    from public.order_items oi
    left join public.variants v on v.id = oi.variant_id
    left join public.products p on p.id = v.product_id
    where oi.order_id = p_order.id
    order by oi.created_at
  loop
    if item.fulfillment = 'from_stock' and item.reserved_qty < item.qty then
      stock := null;
      begin
        select * into stock from public.stock_items
        where id = coalesce(item.stock_item_id, (
          select s.id from public.stock_items s
          where s.variant_id = item.variant_id and s.params_hash = public.params_key(item.params)
        ));
        if stock.id is null then
          raise exception 'Agotado' using errcode = 'P0001';
        end if;
        perform public.reserve_stock(stock.id, item.qty - item.reserved_qty, p_order.id, 'Pedido ' || p_order.number);
        update public.order_items set stock_item_id = stock.id, reserved_qty = item.qty where id = item.id;
      exception when sqlstate 'P0001' then
        -- Se agotó mientras pagaban: se imprime y el equipo lo revisa.
        update public.order_items set fulfillment = 'print' where id = item.id;
        update public.orders
        set needs_review = true,
            review_reason = trim(coalesce(review_reason, '') || ' «' || item.product_name || '» se agotó; pasó a impresión.')
        where id = p_order.id;
        item.fulfillment := 'print';
      end;
    end if;

    if item.fulfillment = 'print' then
      sr := null;
      if item.slice_result_id is not null then
        select * into sr from public.slice_results where id = item.slice_result_id;
      end if;
      colors := case
        when item.params ? 'colorName' then jsonb_build_array(jsonb_build_object(
          'color_name', item.params ->> 'colorName',
          'color_hex', (select f.color_hex from public.filaments f
                        where lower(f.color_name) = lower(item.params ->> 'colorName') and f.archived_at is null
                        order by f.sort limit 1),
          'grams', coalesce(sr.total_grams, 0) * item.qty))
        else '[]'::jsonb end;

      insert into public.print_jobs (order_item_id, order_id, variant_id, model_version_id, slice_result_id, title, qty,
        estimated_seconds, colors, created_by)
      values (item.id, p_order.id, item.variant_id, item.model_version_id, item.slice_result_id,
        item.product_name || case when item.variant_name <> '' then ' · ' || item.variant_name else '' end
          || case when item.params ? 'text' then ' «' || (item.params ->> 'text') || '»' else '' end,
        item.qty, case when sr.id is not null then sr.print_seconds * item.qty end, colors, auth.uid());

      insert into public.jobs (type, payload, order_item_id, model_version_id, priority, created_by)
      values ('order_finalize', jsonb_build_object('order_item_id', item.id), item.id, item.model_version_id, 5, auth.uid());
    end if;
  end loop;
end;
$$;

-- Libera lo reservado y cancela los trabajos que no empezaron.
create or replace function public.order_release(p_order public.orders, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  item record;
begin
  for item in
    select * from public.order_items where order_id = p_order.id and reserved_qty > 0 and stock_item_id is not null
  loop
    perform public.release_stock(item.stock_item_id, item.reserved_qty, p_order.id, p_reason || ' ' || p_order.number);
    update public.order_items set reserved_qty = 0 where id = item.id;
  end loop;
  update public.print_jobs set status = 'cancelled', finished_at = now()
  where order_id = p_order.id and status = 'queued';
end;
$$;

-- Única forma de cambiar el estado de un pedido (§7.4).
create or replace function public.transition_order(
  p_order_id uuid, p_to public.order_status, p_actor uuid default null, p_note text default null
)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders;
  item record;
  actor uuid := coalesce(p_actor, auth.uid());
  from_status public.order_status;
begin
  if not (
    auth.jwt() is null
    or coalesce(auth.jwt() ->> 'role', '') = 'service_role'
    or public.has_role(array['owner', 'admin', 'ventas']::public.user_role[])
    or (public.has_role(array['lab']::public.user_role[]) and p_to in ('in_queue', 'printing', 'post_processing', 'ready'))
  ) then
    raise exception 'Tu rol no puede cambiar el pedido a «%».', public.order_status_label(p_to) using errcode = '42501';
  end if;
  -- Con sesión, el actor es quien llama; no se puede firmar a nombre de otro.
  if auth.uid() is not null then
    actor := auth.uid();
  end if;

  select * into o from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'El pedido no existe.' using errcode = 'P0002';
  end if;
  from_status := o.status;

  if from_status = p_to then
    return o;
  end if;
  if not public.order_transition_allowed(from_status, p_to) then
    raise exception 'Un pedido «%» no puede pasar a «%».',
      public.order_status_label(from_status), public.order_status_label(p_to) using errcode = 'P0001';
  end if;
  if p_to = 'picked_up' and o.shipping_method <> 'pickup' then
    raise exception 'Este pedido se envía; márcalo como enviado, no como recogido.' using errcode = 'P0001';
  end if;
  if p_to = 'shipped' and o.shipping_method = 'pickup' then
    raise exception 'Este pedido se recoge en el taller; márcalo como recogido.' using errcode = 'P0001';
  end if;

  update public.orders
  set status = p_to,
      paid_at = case when p_to = 'paid' then coalesce(paid_at, now()) else paid_at end,
      expires_at = case when p_to = 'paid' then null else expires_at end
  where id = o.id
  returning * into o;

  if p_to = 'paid' then
    perform public.order_on_paid(o);
  elsif p_to in ('expired', 'cancelled') then
    perform public.order_release(o, case when p_to = 'expired' then 'Venció el pedido' else 'Se canceló el pedido' end);
  elsif p_to in ('shipped', 'picked_up') then
    for item in
      select * from public.order_items where order_id = o.id and reserved_qty > 0 and stock_item_id is not null
    loop
      perform public.commit_stock_sale(item.stock_item_id, item.reserved_qty, o.id, 'Entrega del pedido ' || o.number);
      update public.order_items set reserved_qty = 0 where id = item.id;
    end loop;
  end if;

  insert into public.order_events (order_id, kind, from_status, to_status, message, actor_id)
  values (o.id, 'status', from_status, p_to, coalesce(p_note, ''), actor);

  insert into public.audit_log (actor_id, action, entity, entity_id, diff)
  values (actor, 'status_change', 'orders', o.id::text,
    jsonb_build_object('status', jsonb_build_array(from_status, p_to), 'note', p_note));

  select * into o from public.orders where id = o.id;
  return o;
end;
$$;

-- Checkout: crea el pedido desde el carrito con precios del catálogo (no los del navegador) y
-- reserva las piezas de existencias. Solo el servidor la llama (service role).
create or replace function public.place_order(
  p_cart_id uuid,
  p_profile_id uuid,
  p_contact jsonb,
  p_shipping_method public.shipping_method,
  p_shipping_zone text,
  p_shipping_address jsonb,
  p_shipping_cents integer,
  p_payment_method text,
  p_notes text default '',
  p_expires_at timestamptz default null
)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders;
  ci record;
  stock public.stock_items;
  subtotal integer := 0;
  new_item_id uuid;
  fulfil public.item_fulfillment;
  unit_cost integer;
begin
  if not (auth.jwt() is null or coalesce(auth.jwt() ->> 'role', '') = 'service_role') then
    raise exception 'El pedido se crea desde el checkout del servidor.' using errcode = '42501';
  end if;

  if not exists (select 1 from public.cart_items where cart_id = p_cart_id) then
    raise exception 'Tu carrito está vacío. Agrega un producto antes de pagar.' using errcode = 'P0001';
  end if;

  for ci in
    select c.*, v.price_cents, v.name as variant_name, v.sku, v.is_active, v.customizable, v.model_version_id,
           v.slice_result_id, p.name as product_name, p.fulfillment, public.is_product_public(p.id) as is_public
    from public.cart_items c
    join public.variants v on v.id = c.variant_id
    join public.products p on p.id = v.product_id
    where c.cart_id = p_cart_id
  loop
    if not ci.is_public or not ci.is_active then
      raise exception '«%» ya no está a la venta. Quítalo del carrito para continuar.', ci.product_name using errcode = 'P0001';
    end if;
    subtotal := subtotal + ci.price_cents * ci.qty;
  end loop;

  insert into public.orders (profile_id, contact_name, guest_email, guest_phone, channel, subtotal_cents, shipping_cents,
    total_cents, shipping_method, shipping_zone, shipping_address, notes, payment_method, expires_at)
  values (p_profile_id, coalesce(p_contact ->> 'name', ''), lower(p_contact ->> 'email'), p_contact ->> 'phone', 'web',
    subtotal, p_shipping_cents, subtotal + p_shipping_cents, p_shipping_method, p_shipping_zone, p_shipping_address,
    coalesce(p_notes, ''), p_payment_method, p_expires_at)
  returning * into o;

  for ci in
    select c.*, v.price_cents, v.name as variant_name, v.sku, v.customizable, v.model_version_id, v.slice_result_id,
           p.name as product_name, p.fulfillment
    from public.cart_items c
    join public.variants v on v.id = c.variant_id
    join public.products p on p.id = v.product_id
    where c.cart_id = p_cart_id
    order by c.created_at
  loop
    stock := null;
    if ci.fulfillment in ('stock', 'both') then
      select * into stock from public.stock_items s
      where s.variant_id = ci.variant_id and s.params_hash = ci.params_hash;
    end if;

    if stock.id is not null and stock.qty_on_hand - stock.qty_reserved >= ci.qty then
      fulfil := 'from_stock';
    elsif ci.fulfillment = 'stock' then
      raise exception 'Agotado: «%» no tiene % piezas listas. Baja la cantidad o elige otro producto.', ci.product_name, ci.qty
        using errcode = 'P0001';
    else
      fulfil := 'print';
    end if;

    insert into public.order_items (order_id, variant_id, product_name, variant_name, sku, qty, params, preview_path,
      model_version_id, slice_result_id, unit_price_cents, fulfillment, stock_item_id)
    values (o.id, ci.variant_id, ci.product_name, ci.variant_name, ci.sku, ci.qty, ci.params, ci.preview_png_path,
      ci.model_version_id, ci.slice_result_id, ci.price_cents, fulfil, stock.id)
    returning id into new_item_id;

    if fulfil = 'from_stock' then
      perform public.reserve_stock(stock.id, ci.qty, o.id, 'Pedido ' || o.number);
      update public.order_items set reserved_qty = ci.qty where id = new_item_id;
    end if;

    unit_cost := public.estimate_unit_cost(ci.variant_id);
    if unit_cost is not null then
      insert into public.order_item_costs (order_item_id, unit_cost_cents) values (new_item_id, unit_cost);
    end if;
  end loop;

  delete from public.cart_items where cart_id = p_cart_id;

  insert into public.order_events (order_id, kind, to_status, message)
  values (o.id, 'status', 'pending_payment', 'Pedido recibido desde la tienda.');
  return o;
end;
$$;

-- Alta manual (WhatsApp, Marketplace, en persona). Precios del catálogo o los que ponga ventas.
create or replace function public.create_manual_order(
  p_channel public.sales_channel,
  p_contact jsonb,
  p_items jsonb,
  p_shipping_method public.shipping_method default 'pickup',
  p_shipping_cents integer default 0,
  p_shipping_address jsonb default null,
  p_notes text default ''
)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders;
  it jsonb;
  v record;
  subtotal integer := 0;
  price integer;
  qty integer;
  new_item_id uuid;
  unit_cost integer;
begin
  if not (auth.jwt() is null or coalesce(auth.jwt() ->> 'role', '') = 'service_role'
          or public.has_role(array['owner', 'admin', 'ventas']::public.user_role[])) then
    raise exception 'Solo ventas, admin u owner registran pedidos manuales.' using errcode = '42501';
  end if;
  if jsonb_array_length(coalesce(p_items, '[]'::jsonb)) = 0 then
    raise exception 'Agrega al menos un artículo al pedido.' using errcode = 'P0001';
  end if;

  insert into public.orders (contact_name, guest_email, guest_phone, channel, subtotal_cents, shipping_cents, total_cents,
    shipping_method, shipping_address, notes, payment_method, created_by)
  values (coalesce(p_contact ->> 'name', ''), nullif(lower(p_contact ->> 'email'), ''), nullif(p_contact ->> 'phone', ''),
    p_channel, 0, coalesce(p_shipping_cents, 0), coalesce(p_shipping_cents, 0), p_shipping_method, p_shipping_address,
    coalesce(p_notes, ''), 'manual', auth.uid())
  returning * into o;

  for it in select * from jsonb_array_elements(p_items) loop
    select vv.*, p.name as product_name, p.fulfillment as product_fulfillment into v
    from public.variants vv join public.products p on p.id = vv.product_id
    where vv.id = (it ->> 'variant_id')::uuid;
    if not found then
      raise exception 'Una variante del pedido no existe.' using errcode = 'P0002';
    end if;
    qty := greatest(coalesce((it ->> 'qty')::integer, 1), 1);
    price := coalesce((it ->> 'unit_price_cents')::integer, v.price_cents);
    subtotal := subtotal + price * qty;

    insert into public.order_items (order_id, variant_id, product_name, variant_name, sku, qty, params, model_version_id,
      slice_result_id, unit_price_cents, fulfillment)
    values (o.id, v.id, v.product_name, v.name, v.sku, qty, coalesce(it -> 'params', '{}'::jsonb), v.model_version_id,
      v.slice_result_id, price,
      case when v.product_fulfillment = 'stock' or (v.product_fulfillment = 'both' and exists (
        select 1 from public.stock_items s
        where s.variant_id = v.id and s.params_hash = public.params_key(coalesce(it -> 'params', '{}'::jsonb))
          and s.qty_on_hand - s.qty_reserved >= qty)) then 'from_stock'::public.item_fulfillment
      else 'print'::public.item_fulfillment end)
    returning id into new_item_id;

    unit_cost := public.estimate_unit_cost(v.id);
    if unit_cost is not null then
      insert into public.order_item_costs (order_item_id, unit_cost_cents) values (new_item_id, unit_cost);
    end if;
  end loop;

  update public.orders set subtotal_cents = subtotal, total_cents = subtotal + shipping_cents - discount_cents
  where id = o.id returning * into o;

  insert into public.order_events (order_id, kind, to_status, message, actor_id)
  values (o.id, 'status', 'pending_payment', 'Pedido manual por ' || p_channel::text || '.', auth.uid());
  return o;
end;
$$;

-- Registra o actualiza un pago de Mercado Pago. Idempotente por provider_payment_id:
-- reenviar la misma notificación no duplica pagos, movimientos ni transiciones.
create or replace function public.record_provider_payment(
  p_order_id uuid,
  p_provider_order_id text,
  p_provider_payment_id text,
  p_method text,
  p_status public.payment_status,
  p_status_detail text,
  p_amount_cents integer,
  p_ticket_url text default null,
  p_reference text default null,
  p_expires_at timestamptz default null,
  p_raw jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  existing public.payments;
  o public.orders;
  changed boolean := false;
  transitioned text := null;
begin
  if not (auth.jwt() is null or coalesce(auth.jwt() ->> 'role', '') = 'service_role') then
    raise exception 'Solo el servidor registra pagos del proveedor.' using errcode = '42501';
  end if;

  select * into o from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'El pedido del pago no existe.' using errcode = 'P0002';
  end if;

  select * into existing from public.payments
  where provider = 'mercadopago' and provider_payment_id = p_provider_payment_id
  for update;

  if not found then
    insert into public.payments (order_id, provider, provider_order_id, provider_payment_id, method, status, status_detail,
      amount_cents, ticket_url, reference, expires_at, raw)
    values (p_order_id, 'mercadopago', p_provider_order_id, p_provider_payment_id, coalesce(p_method, ''), p_status,
      coalesce(p_status_detail, ''), p_amount_cents, p_ticket_url, p_reference, p_expires_at, coalesce(p_raw, '{}'::jsonb));
    changed := true;
  elsif existing.status is distinct from p_status or existing.status_detail is distinct from coalesce(p_status_detail, '') then
    -- Un pago aprobado no retrocede por una notificación vieja que llegó tarde.
    if not (existing.status = 'approved' and p_status in ('pending', 'in_process')) then
      update public.payments
      set status = p_status, status_detail = coalesce(p_status_detail, ''),
          ticket_url = coalesce(p_ticket_url, ticket_url), reference = coalesce(p_reference, reference),
          expires_at = coalesce(p_expires_at, expires_at), raw = coalesce(p_raw, raw)
      where id = existing.id;
      changed := true;
    end if;
  end if;

  if changed then
    insert into public.order_events (order_id, kind, message)
    values (o.id, 'payment', format('Mercado Pago (%s): %s %s', coalesce(p_method, ''), p_status, coalesce(p_status_detail, '')));
  end if;

  if p_status = 'approved' and o.status = 'pending_payment'
     and (select coalesce(sum(amount_cents), 0) from public.payments where order_id = o.id and status = 'approved') >= o.total_cents then
    perform public.transition_order(o.id, 'paid', null, 'Pago confirmado por Mercado Pago.');
    transitioned := 'paid';
  elsif p_status = 'approved' and o.status in ('expired', 'cancelled') then
    -- Pagó después de vencer: lo revisa el equipo (devolver o reactivar).
    update public.orders set needs_review = true,
      review_reason = trim(coalesce(review_reason, '') || ' Llegó un pago aprobado después de vencer o cancelar.')
    where id = o.id;
  end if;

  select * into o from public.orders where id = p_order_id;
  return jsonb_build_object('changed', changed, 'transitioned', transitioned, 'order_status', o.status);
end;
$$;

-- Pago manual (efectivo o transferencia directa) registrado por ventas, admin u owner.
create or replace function public.record_manual_payment(
  p_order_id uuid, p_provider public.payment_provider, p_amount_cents integer, p_note text default '', p_proof_path text default null
)
returns public.orders
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders;
begin
  if not (auth.jwt() is null or coalesce(auth.jwt() ->> 'role', '') = 'service_role'
          or public.has_role(array['owner', 'admin', 'ventas']::public.user_role[])) then
    raise exception 'Solo ventas, admin u owner registran pagos manuales.' using errcode = '42501';
  end if;
  if p_provider = 'mercadopago' then
    raise exception 'Los pagos de Mercado Pago llegan por webhook, no se registran a mano.' using errcode = '22023';
  end if;
  if p_amount_cents is null or p_amount_cents <= 0 then
    raise exception 'Escribe el monto recibido en pesos.' using errcode = '22023';
  end if;

  select * into o from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'El pedido no existe.' using errcode = 'P0002';
  end if;
  if o.status not in ('pending_payment', 'expired') then
    raise exception 'El pedido ya está «%»; no necesita otro pago.', public.order_status_label(o.status) using errcode = 'P0001';
  end if;

  insert into public.payments (order_id, provider, method, status, amount_cents, note, proof_path, recorded_by)
  values (o.id, p_provider, case when p_provider = 'cash' then 'cash' else 'transfer' end, 'approved', p_amount_cents,
    coalesce(p_note, ''), p_proof_path, auth.uid());

  insert into public.order_events (order_id, kind, message, actor_id)
  values (o.id, 'payment', format('Pago manual (%s) de %s centavos. %s', p_provider, p_amount_cents, coalesce(p_note, '')), auth.uid());

  if (select coalesce(sum(amount_cents), 0) from public.payments where order_id = o.id and status = 'approved') >= o.total_cents then
    if o.status = 'expired' then
      raise exception 'El pedido venció y su stock se liberó. Crea un pedido nuevo con el pago.' using errcode = 'P0001';
    end if;
    perform public.transition_order(o.id, 'paid', null, 'Pago manual registrado.');
  end if;

  select * into o from public.orders where id = o.id;
  return o;
end;
$$;

-- Vence los pedidos sin pagar (OXXO, SPEI, manuales) y libera su stock. La llama el cron.
create or replace function public.expire_pending_orders()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  o record;
  n integer := 0;
begin
  if not (auth.jwt() is null or coalesce(auth.jwt() ->> 'role', '') = 'service_role'
          or public.has_role(array['owner', 'admin']::public.user_role[])) then
    raise exception 'Solo el servidor o un admin vence pedidos.' using errcode = '42501';
  end if;
  for o in
    select id from public.orders
    where status = 'pending_payment' and expires_at is not null and expires_at < now()
    for update skip locked
  loop
    perform public.transition_order(o.id, 'expired', null, 'Venció el plazo de pago.');
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- Cola de impresión: empezar.
create or replace function public.start_print_job(p_job_id uuid)
returns public.print_jobs
language plpgsql
security definer
set search_path = ''
as $$
declare
  j public.print_jobs;
  o public.orders;
begin
  if not public.is_staff() and not (auth.jwt() is null or coalesce(auth.jwt() ->> 'role', '') = 'service_role') then
    raise exception 'Solo el equipo maneja la cola.' using errcode = '42501';
  end if;
  update public.print_jobs set status = 'printing', started_at = now(), failure_reason = null
  where id = p_job_id and status in ('queued', 'failed')
  returning * into j;
  if not found then
    raise exception 'Solo un trabajo en cola o fallido puede empezar a imprimirse.' using errcode = 'P0001';
  end if;

  if j.order_id is not null then
    select * into o from public.orders where id = j.order_id;
    if o.status = 'paid' then
      perform public.transition_order(o.id, 'in_queue', null, 'Entró a la cola de impresión.');
      o.status := 'in_queue';
    end if;
    if o.status = 'in_queue' then
      perform public.transition_order(o.id, 'printing', null, 'Empezó la impresión.');
    end if;
  end if;
  return j;
end;
$$;

-- Cola de impresión: terminar o fallar, descontando filamento por carrete (§7.3).
-- p_consumption: [{"spool_id": "...", "grams": 12.4}]
create or replace function public.finish_print_job(
  p_job_id uuid, p_status public.print_job_status, p_consumption jsonb default '[]'::jsonb, p_failure_reason text default null
)
returns public.print_jobs
language plpgsql
security definer
set search_path = ''
as $$
declare
  j public.print_jobs;
  c jsonb;
  total numeric(10, 2) := 0;
  used jsonb := '[]'::jsonb;
  o public.orders;
  grams numeric;
begin
  if not public.is_staff() and not (auth.jwt() is null or coalesce(auth.jwt() ->> 'role', '') = 'service_role') then
    raise exception 'Solo el equipo maneja la cola.' using errcode = '42501';
  end if;
  if p_status not in ('done', 'failed') then
    raise exception 'Un trabajo se termina como hecho o fallido.' using errcode = '22023';
  end if;
  if p_status = 'failed' and length(trim(coalesce(p_failure_reason, ''))) < 3 then
    raise exception 'Escribe qué falló, por ejemplo «Se despegó de la placa en la capa 20».' using errcode = '22023';
  end if;

  select * into j from public.print_jobs where id = p_job_id for update;
  if not found then
    raise exception 'El trabajo no existe.' using errcode = 'P0002';
  end if;
  if j.status <> 'printing' then
    raise exception 'Solo un trabajo que se está imprimiendo se puede terminar.' using errcode = 'P0001';
  end if;

  for c in select * from jsonb_array_elements(coalesce(p_consumption, '[]'::jsonb)) loop
    grams := coalesce((c ->> 'grams')::numeric, 0);
    if grams > 0 then
      perform public.consume_filament((c ->> 'spool_id')::uuid, grams,
        case when p_status = 'done' then 'print_consume'::public.movement_kind else 'failed_print'::public.movement_kind end,
        j.id, j.order_id, j.title);
      total := total + round(grams, 2);
      used := used || jsonb_build_array(jsonb_build_object('spool_id', c ->> 'spool_id', 'grams', round(grams, 2)));
    end if;
  end loop;

  update public.print_jobs
  set status = p_status, finished_at = now(), grams_used = grams_used + total, spools_used = spools_used || used,
      failure_reason = case when p_status = 'failed' then trim(p_failure_reason) else null end
  where id = j.id
  returning * into j;

  if p_status = 'done' and j.stock_item_id is not null then
    perform public.adjust_stock(j.stock_item_id, j.qty, 'Impresión para existencias: ' || j.title, 'production', j.id);
  end if;

  if p_status = 'failed' then
    -- Se reimprime: un trabajo nuevo con los mismos datos vuelve a la cola.
    insert into public.print_jobs (order_item_id, order_id, stock_item_id, variant_id, model_version_id, slice_result_id,
      title, qty, priority, estimated_seconds, colors, notes, created_by)
    values (j.order_item_id, j.order_id, j.stock_item_id, j.variant_id, j.model_version_id, j.slice_result_id,
      j.title, j.qty, j.priority + 1, j.estimated_seconds, j.colors, 'Reimpresión tras falla: ' || trim(p_failure_reason), auth.uid());
  end if;

  if j.order_id is not null then
    select * into o from public.orders where id = j.order_id;
    if p_status = 'done' and o.status = 'printing' and not exists (
      select 1 from public.print_jobs where order_id = o.id and status in ('queued', 'printing')
    ) then
      perform public.transition_order(o.id, 'post_processing', null, 'Terminaron todas las impresiones.');
    elsif p_status = 'failed' and o.status = 'printing' and not exists (
      select 1 from public.print_jobs where order_id = o.id and status = 'printing'
    ) then
      perform public.transition_order(o.id, 'in_queue', null, 'Falló una impresión; vuelve a la cola.');
    end if;
  end if;
  return j;
end;
$$;

-- Seguimiento público con número + token (invitados sin cuenta).
create or replace function public.order_tracking(p_number text, p_token text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', o.id,
    'number', o.number,
    'status', o.status,
    'status_label', public.order_status_label(o.status),
    'created_at', o.created_at,
    'paid_at', o.paid_at,
    'expires_at', o.expires_at,
    'contact_name', o.contact_name,
    'email', o.guest_email,
    'subtotal_cents', o.subtotal_cents,
    'shipping_cents', o.shipping_cents,
    'discount_cents', o.discount_cents,
    'total_cents', o.total_cents,
    'shipping_method', o.shipping_method,
    'shipping_zone', o.shipping_zone,
    'tracking_code', o.tracking_code,
    'payment_method', o.payment_method,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object('product_name', i.product_name, 'variant_name', i.variant_name, 'qty', i.qty,
        'params', i.params, 'unit_price_cents', i.unit_price_cents) order by i.created_at)
      from public.order_items i where i.order_id = o.id), '[]'::jsonb),
    'payments', coalesce((
      select jsonb_agg(jsonb_build_object('method', p.method, 'status', p.status, 'status_detail', p.status_detail,
        'amount_cents', p.amount_cents, 'ticket_url', p.ticket_url, 'reference', p.reference, 'expires_at', p.expires_at)
        order by p.created_at)
      from public.payments p where p.order_id = o.id), '[]'::jsonb),
    'events', coalesce((
      select jsonb_agg(jsonb_build_object('to_status', e.to_status, 'label', public.order_status_label(e.to_status),
        'created_at', e.created_at) order by e.created_at)
      from public.order_events e where e.order_id = o.id and e.kind = 'status' and not e.is_internal), '[]'::jsonb)
  )
  from public.orders o
  where o.number = upper(p_number) and o.public_token = p_token
$$;

-- Días extra por la carga de la cola (§5.5): horas pendientes entre 12 h de impresión al día.
create or replace function public.queue_backlog_days()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select ceil(coalesce(sum(coalesce(estimated_seconds, 3600)), 0) / 3600.0 / 12)::integer
  from public.print_jobs where status in ('queued', 'printing')
$$;

-- Ventas de un periodo: la misma fuente para el dashboard, los reportes y el CSV.
create or replace function public.sales_lines(p_from timestamptz, p_to timestamptz)
returns table (
  order_id uuid, number text, paid_at timestamptz, channel public.sales_channel, status public.order_status,
  payment_method text, product_name text, variant_name text, sku text, qty integer,
  unit_price_cents integer, line_total_cents integer, unit_cost_cents integer,
  order_subtotal_cents integer, order_shipping_cents integer, order_discount_cents integer, order_total_cents integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, o.number, o.paid_at, o.channel, o.status,
         coalesce((select p.method from public.payments p where p.order_id = o.id and p.status = 'approved'
                   order by p.created_at desc limit 1), o.payment_method),
         i.product_name, i.variant_name, i.sku, i.qty, i.unit_price_cents, i.unit_price_cents * i.qty,
         case when public.has_role(array['owner', 'admin']::public.user_role[]) or auth.jwt() is null
              or coalesce(auth.jwt() ->> 'role', '') = 'service_role' then c.unit_cost_cents end,
         o.subtotal_cents, o.shipping_cents, o.discount_cents, o.total_cents
  from public.orders o
  join public.order_items i on i.order_id = o.id
  left join public.order_item_costs c on c.order_item_id = i.id
  where (public.is_staff() or auth.jwt() is null or coalesce(auth.jwt() ->> 'role', '') = 'service_role')
    and o.paid_at >= p_from and o.paid_at < p_to
    and o.status not in ('pending_payment', 'expired', 'cancelled', 'refunded')
  order by o.paid_at, o.number, i.created_at
$$;

-- RLS
alter table public.carts enable row level security;
alter table public.cart_items enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_item_costs enable row level security;
alter table public.payments enable row level security;
alter table public.order_events enable row level security;
alter table public.webhook_events enable row level security;
alter table public.print_jobs enable row level security;

create or replace function public.can_see_order(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_staff() or exists (
    select 1 from public.orders o where o.id = target and o.profile_id = auth.uid() and auth.uid() is not null
  )
$$;

create policy "carts: el dueño ve el suyo" on public.carts for select to authenticated
using (profile_id = auth.uid() or public.is_staff());
create policy "cart_items: el dueño ve los suyos" on public.cart_items for select to authenticated
using (exists (select 1 from public.carts c where c.id = cart_id and (c.profile_id = auth.uid() or public.is_staff())));

create policy "orders: el cliente ve los suyos y el equipo todos" on public.orders for select to authenticated
using ((profile_id = auth.uid()) or public.is_staff());
create policy "orders: ventas edita notas y guía" on public.orders for update to authenticated
using (public.has_role(array['owner', 'admin', 'ventas']::public.user_role[]))
with check (public.has_role(array['owner', 'admin', 'ventas']::public.user_role[]));

create policy "order_items: visibles con su pedido" on public.order_items for select to authenticated
using (public.can_see_order(order_id));
create policy "order_items: lab guarda el 3MF final" on public.order_items for update to authenticated
using (public.has_role(array['owner', 'admin', 'lab']::public.user_role[]))
with check (public.has_role(array['owner', 'admin', 'lab']::public.user_role[]));

create policy "order_item_costs: dirección y lab los ven" on public.order_item_costs for select to authenticated
using (public.has_role(array['owner', 'admin', 'lab']::public.user_role[]));

create policy "payments: visibles con su pedido" on public.payments for select to authenticated
using (public.can_see_order(order_id));

create policy "order_events: el equipo ve todo; el cliente lo público" on public.order_events for select to authenticated
using (public.is_staff() or (not is_internal and public.can_see_order(order_id)));
create policy "order_events: el equipo agrega notas" on public.order_events for insert to authenticated
with check (public.is_staff() and kind = 'note' and actor_id = auth.uid());

create policy "print_jobs: el equipo los ve" on public.print_jobs for select to authenticated using (public.is_staff());
create policy "print_jobs: el equipo agrega para existencias" on public.print_jobs for insert to authenticated
with check (public.is_staff() and status = 'queued' and order_id is null);
create policy "print_jobs: el equipo edita prioridad y notas" on public.print_jobs for update to authenticated
using (public.is_staff()) with check (public.is_staff());

grant select on public.carts, public.cart_items, public.orders, public.order_items, public.payments,
  public.order_events, public.print_jobs, public.order_item_costs to authenticated;
grant update (notes, internal_notes, tracking_code, shipping_address, needs_review, review_reason) on public.orders to authenticated;
grant update (final_3mf_path, preview_path) on public.order_items to authenticated;
grant insert (order_id, kind, message, is_internal, actor_id) on public.order_events to authenticated;
grant insert (stock_item_id, variant_id, model_version_id, slice_result_id, title, qty, priority, estimated_seconds, colors, notes)
  on public.print_jobs to authenticated;
grant update (priority, notes) on public.print_jobs to authenticated;
grant usage on sequence public.order_number_seq to service_role;

revoke execute on function public.order_on_paid(public.orders) from public, anon, authenticated;
revoke execute on function public.order_release(public.orders, text) from public, anon, authenticated;
revoke execute on function public.place_order(uuid, uuid, jsonb, public.shipping_method, text, jsonb, integer, text, text, timestamptz)
  from public, anon, authenticated;
revoke execute on function public.record_provider_payment(uuid, text, text, text, public.payment_status, text, integer, text, text, timestamptz, jsonb)
  from public, anon, authenticated;
revoke execute on function public.transition_order(uuid, public.order_status, uuid, text) from public, anon;
revoke execute on function public.create_manual_order(public.sales_channel, jsonb, jsonb, public.shipping_method, integer, jsonb, text) from public, anon;
revoke execute on function public.record_manual_payment(uuid, public.payment_provider, integer, text, text) from public, anon;
revoke execute on function public.expire_pending_orders() from public, anon;
revoke execute on function public.start_print_job(uuid) from public, anon;
revoke execute on function public.finish_print_job(uuid, public.print_job_status, jsonb, text) from public, anon;
revoke execute on function public.sales_lines(timestamptz, timestamptz) from public, anon;
revoke execute on function public.estimate_unit_cost(uuid) from public, anon, authenticated;

grant execute on function public.place_order(uuid, uuid, jsonb, public.shipping_method, text, jsonb, integer, text, text, timestamptz) to service_role;
grant execute on function public.record_provider_payment(uuid, text, text, text, public.payment_status, text, integer, text, text, timestamptz, jsonb) to service_role;
grant execute on function public.order_on_paid(public.orders) to service_role;
grant execute on function public.order_release(public.orders, text) to service_role;
grant execute on function public.estimate_unit_cost(uuid) to service_role;
grant execute on function public.transition_order(uuid, public.order_status, uuid, text) to authenticated, service_role;
grant execute on function public.create_manual_order(public.sales_channel, jsonb, jsonb, public.shipping_method, integer, jsonb, text) to authenticated, service_role;
grant execute on function public.record_manual_payment(uuid, public.payment_provider, integer, text, text) to authenticated, service_role;
grant execute on function public.expire_pending_orders() to authenticated, service_role;
grant execute on function public.start_print_job(uuid) to authenticated, service_role;
grant execute on function public.finish_print_job(uuid, public.print_job_status, jsonb, text) to authenticated, service_role;
grant execute on function public.sales_lines(timestamptz, timestamptz) to authenticated, service_role;
grant execute on function public.order_tracking(text, text) to anon, authenticated, service_role;
grant execute on function public.queue_backlog_days() to anon, authenticated, service_role;
grant execute on function public.order_transition_allowed(public.order_status, public.order_status) to anon, authenticated, service_role;

alter publication supabase_realtime add table public.orders, public.print_jobs;
