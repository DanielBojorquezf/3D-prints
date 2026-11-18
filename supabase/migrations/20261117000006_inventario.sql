-- F4: inventario como libro mayor (spec §4.3, §5.5, §7.3).
-- Los saldos (qty_on_hand, qty_reserved, remaining_g) solo cambian con las funciones de abajo,
-- y cada cambio deja una fila en inventory_movements con el delta exacto.

create type public.filament_material as enum ('PLA', 'PETG', 'TPU', 'ABS', 'ASA');
create type public.spool_status as enum ('sealed', 'open', 'empty');
create type public.movement_kind as enum (
  'print_consume', 'purchase', 'adjust', 'sale', 'return', 'failed_print', 'reserve', 'release', 'production'
);

-- Clave estable de una combinación de parámetros (colores, texto). Vacía para «sin personalizar».
create or replace function public.params_key(params jsonb)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when params is null or params = '{}'::jsonb then '' else md5(params::text) end
$$;

create table public.stock_items (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null references public.variants (id),
  params jsonb not null default '{}'::jsonb,
  params_hash text generated always as (public.params_key(params)) stored,
  label text not null default '',
  qty_on_hand integer not null default 0 check (qty_on_hand >= 0),
  qty_reserved integer not null default 0 check (qty_reserved >= 0),
  min_qty integer not null default 0 check (min_qty >= 0),
  location text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (qty_reserved <= qty_on_hand),
  unique (variant_id, params_hash)
);

create table public.filaments (
  id uuid primary key default gen_random_uuid(),
  material public.filament_material not null default 'PLA',
  brand text not null default 'Bambu Lab',
  name text not null default 'PLA Basic',
  color_name text not null check (length(trim(color_name)) between 1 and 40),
  color_hex text not null check (color_hex ~ '^#[0-9A-Fa-f]{6}$'),
  density_g_cm3 numeric(4, 2) not null default 1.24 check (density_g_cm3 > 0),
  diameter_mm numeric(3, 2) not null default 1.75,
  cost_per_kg_cents integer not null default 40000 check (cost_per_kg_cents >= 0),
  is_available_for_customers boolean not null default true,
  min_grams numeric(10, 2) not null default 200 check (min_grams >= 0),
  sort integer not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (material, brand, name, color_name)
);

create table public.spools (
  id uuid primary key default gen_random_uuid(),
  filament_id uuid not null references public.filaments (id),
  initial_g numeric(10, 2) not null check (initial_g > 0),
  remaining_g numeric(10, 2) not null check (remaining_g >= 0),
  purchase_cost_cents integer not null check (purchase_cost_cents >= 0),
  purchased_at date not null default current_date,
  ams_slot smallint check (ams_slot between 1 and 4),
  status public.spool_status not null default 'sealed',
  opened_at timestamptz,
  emptied_at timestamptz,
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'empty' or ams_slot is null)
);

-- Una ranura del AMS tiene a lo más un carrete cargado.
create unique index spools_one_per_slot on public.spools (ams_slot) where ams_slot is not null;
create index spools_filament_idx on public.spools (filament_id) where status <> 'empty';

create table public.inventory_movements (
  id bigint generated always as identity primary key,
  kind public.movement_kind not null,
  stock_item_id uuid references public.stock_items (id),
  spool_id uuid references public.spools (id),
  -- Deltas con signo: qty sobre qty_on_hand, reserved_qty sobre qty_reserved, grams sobre remaining_g.
  qty integer not null default 0,
  reserved_qty integer not null default 0,
  grams numeric(10, 2) not null default 0,
  order_id uuid,
  ref_id uuid,
  note text not null default '',
  actor_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  check ((stock_item_id is null) <> (spool_id is null))
);

create index inventory_movements_stock_idx on public.inventory_movements (stock_item_id, created_at desc);
create index inventory_movements_spool_idx on public.inventory_movements (spool_id, created_at desc);
create index inventory_movements_order_idx on public.inventory_movements (order_id);

do $$
declare
  t text;
begin
  foreach t in array array['stock_items', 'filaments', 'spools'] loop
    execute format(
      'create trigger %I before update on public.%I for each row execute function public.set_updated_at()',
      t || '_updated_at', t
    );
  end loop;
end;
$$;

-- Quién puede mover inventario: owner, admin y lab con sesión; o el servidor (service role / sin JWT).
create or replace function public.inventory_actor_ok(roles public.user_role[] default array['owner', 'admin', 'lab']::public.user_role[])
returns boolean
language sql
stable
set search_path = ''
as $$
  select auth.jwt() is null
      or coalesce(auth.jwt() ->> 'role', '') = 'service_role'
      or public.has_role(roles)
$$;

-- Reserva existencias. Bajo concurrencia, el UPDATE condicional bloquea la fila y vuelve a evaluar
-- la condición: de dos reservas del último artículo, la segunda falla con «Agotado».
create or replace function public.reserve_stock(
  p_stock_item_id uuid, p_qty integer, p_order_id uuid default null, p_note text default ''
)
returns public.stock_items
language plpgsql
security definer
set search_path = ''
as $$
declare
  item public.stock_items;
begin
  if not public.inventory_actor_ok(array['owner', 'admin', 'ventas']::public.user_role[]) then
    raise exception 'Tu rol no puede reservar existencias.' using errcode = '42501';
  end if;
  if p_qty is null or p_qty <= 0 then
    raise exception 'La cantidad a reservar debe ser mayor que cero.' using errcode = '22023';
  end if;

  update public.stock_items
  set qty_reserved = qty_reserved + p_qty
  where id = p_stock_item_id and qty_on_hand - qty_reserved >= p_qty
  returning * into item;

  if not found then
    raise exception 'Agotado: no quedan % piezas disponibles de este artículo.', p_qty using errcode = 'P0001';
  end if;

  insert into public.inventory_movements (kind, stock_item_id, reserved_qty, order_id, note, actor_id)
  values ('reserve', p_stock_item_id, p_qty, p_order_id, coalesce(p_note, ''), auth.uid());
  return item;
end;
$$;

create or replace function public.release_stock(
  p_stock_item_id uuid, p_qty integer, p_order_id uuid default null, p_note text default ''
)
returns public.stock_items
language plpgsql
security definer
set search_path = ''
as $$
declare
  item public.stock_items;
begin
  if not public.inventory_actor_ok(array['owner', 'admin', 'ventas']::public.user_role[]) then
    raise exception 'Tu rol no puede liberar existencias.' using errcode = '42501';
  end if;
  if p_qty is null or p_qty <= 0 then
    raise exception 'La cantidad a liberar debe ser mayor que cero.' using errcode = '22023';
  end if;

  update public.stock_items
  set qty_reserved = qty_reserved - p_qty
  where id = p_stock_item_id and qty_reserved >= p_qty
  returning * into item;

  if not found then
    raise exception 'No hay % piezas reservadas para liberar en este artículo.', p_qty using errcode = 'P0001';
  end if;

  insert into public.inventory_movements (kind, stock_item_id, reserved_qty, order_id, note, actor_id)
  values ('release', p_stock_item_id, -p_qty, p_order_id, coalesce(p_note, ''), auth.uid());
  return item;
end;
$$;

-- Entrega de lo reservado: sale de existencias y de la reserva a la vez.
create or replace function public.commit_stock_sale(
  p_stock_item_id uuid, p_qty integer, p_order_id uuid default null, p_note text default ''
)
returns public.stock_items
language plpgsql
security definer
set search_path = ''
as $$
declare
  item public.stock_items;
begin
  if not public.inventory_actor_ok(array['owner', 'admin', 'ventas']::public.user_role[]) then
    raise exception 'Tu rol no puede registrar ventas de existencias.' using errcode = '42501';
  end if;

  update public.stock_items
  set qty_on_hand = qty_on_hand - p_qty, qty_reserved = qty_reserved - p_qty
  where id = p_stock_item_id and qty_reserved >= p_qty and p_qty > 0
  returning * into item;

  if not found then
    raise exception 'No hay % piezas reservadas para entregar en este artículo.', p_qty using errcode = 'P0001';
  end if;

  insert into public.inventory_movements (kind, stock_item_id, qty, reserved_qty, order_id, note, actor_id)
  values ('sale', p_stock_item_id, -p_qty, -p_qty, p_order_id, coalesce(p_note, ''), auth.uid());
  return item;
end;
$$;

-- Ajuste de existencias con motivo: conteo físico, devolución, compra o producción del taller.
create or replace function public.adjust_stock(
  p_stock_item_id uuid, p_delta integer, p_note text, p_kind public.movement_kind default 'adjust', p_ref uuid default null
)
returns public.stock_items
language plpgsql
security definer
set search_path = ''
as $$
declare
  item public.stock_items;
begin
  if not public.inventory_actor_ok(array['owner', 'admin', 'ventas', 'lab']::public.user_role[]) then
    raise exception 'Tu rol no puede ajustar existencias.' using errcode = '42501';
  end if;
  if p_kind not in ('adjust', 'return', 'purchase', 'production') then
    raise exception 'Un ajuste de existencias solo puede ser ajuste, devolución, compra o producción.' using errcode = '22023';
  end if;
  if p_delta is null or p_delta = 0 then
    raise exception 'El ajuste debe sumar o restar al menos una pieza.' using errcode = '22023';
  end if;
  if length(trim(coalesce(p_note, ''))) < 3 then
    raise exception 'Escribe el motivo del ajuste, por ejemplo «Conteo físico del viernes».' using errcode = '22023';
  end if;

  update public.stock_items
  set qty_on_hand = qty_on_hand + p_delta
  where id = p_stock_item_id and qty_on_hand + p_delta >= qty_reserved
  returning * into item;

  if not found then
    raise exception 'El ajuste dejaría menos piezas que las reservadas para pedidos. Libera la reserva primero.'
      using errcode = 'P0001';
  end if;

  insert into public.inventory_movements (kind, stock_item_id, qty, ref_id, note, actor_id)
  values (p_kind, p_stock_item_id, p_delta, p_ref, trim(p_note), auth.uid());

  insert into public.audit_log (actor_id, action, entity, entity_id, diff)
  values (auth.uid(), 'stock_adjust', 'stock_items', p_stock_item_id::text,
    jsonb_build_object('delta', p_delta, 'kind', p_kind, 'note', trim(p_note)));
  return item;
end;
$$;

-- Alta de carrete por compra: el costo por gramo sale del carrete.
create or replace function public.register_spool(
  p_filament_id uuid, p_initial_g numeric, p_cost_cents integer, p_purchased_at date default current_date, p_note text default ''
)
returns public.spools
language plpgsql
security definer
set search_path = ''
as $$
declare
  spool public.spools;
begin
  if not public.inventory_actor_ok() then
    raise exception 'Tu rol no puede dar de alta carretes.' using errcode = '42501';
  end if;
  if p_initial_g is null or p_initial_g <= 0 then
    raise exception 'Escribe los gramos del carrete, por ejemplo 1000.' using errcode = '22023';
  end if;

  insert into public.spools (filament_id, initial_g, remaining_g, purchase_cost_cents, purchased_at, note)
  values (p_filament_id, p_initial_g, p_initial_g, p_cost_cents, coalesce(p_purchased_at, current_date), coalesce(p_note, ''))
  returning * into spool;

  insert into public.inventory_movements (kind, spool_id, grams, note, actor_id)
  values ('purchase', spool.id, p_initial_g, 'Alta por compra', auth.uid());

  insert into public.audit_log (actor_id, action, entity, entity_id, diff)
  values (auth.uid(), 'spool_purchase', 'spools', spool.id::text,
    jsonb_build_object('grams', p_initial_g, 'cost_cents', p_cost_cents));
  return spool;
end;
$$;

-- Descuenta filamento de un carrete. Nunca baja de 0: el movimiento guarda lo que realmente se descontó.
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
  if not public.inventory_actor_ok() then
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

-- Pesaje del carrete: fija los gramos restantes y registra la diferencia.
create or replace function public.set_spool_weight(p_spool_id uuid, p_remaining_g numeric, p_note text default 'Pesaje del carrete')
returns public.spools
language plpgsql
security definer
set search_path = ''
as $$
declare
  spool public.spools;
  diff numeric(10, 2);
begin
  if not public.inventory_actor_ok() then
    raise exception 'Tu rol no puede ajustar carretes.' using errcode = '42501';
  end if;
  if p_remaining_g is null or p_remaining_g < 0 then
    raise exception 'Escribe los gramos que quedan, sin contar el carrete vacío.' using errcode = '22023';
  end if;

  select * into spool from public.spools where id = p_spool_id for update;
  if not found then
    raise exception 'El carrete no existe.' using errcode = 'P0002';
  end if;
  diff := round(p_remaining_g, 2) - spool.remaining_g;
  if diff = 0 then
    return spool;
  end if;

  update public.spools set remaining_g = round(p_remaining_g, 2) where id = p_spool_id returning * into spool;

  insert into public.inventory_movements (kind, spool_id, grams, note, actor_id)
  values ('adjust', p_spool_id, diff, coalesce(nullif(trim(p_note), ''), 'Pesaje del carrete'), auth.uid());
  return spool;
end;
$$;

-- Cambia estado o ranura del AMS. Al marcarlo vacío, el saldo restante sale como ajuste.
create or replace function public.set_spool_state(p_spool_id uuid, p_status public.spool_status, p_ams_slot smallint default null)
returns public.spools
language plpgsql
security definer
set search_path = ''
as $$
declare
  spool public.spools;
begin
  if not public.inventory_actor_ok() then
    raise exception 'Tu rol no puede cambiar carretes.' using errcode = '42501';
  end if;

  select * into spool from public.spools where id = p_spool_id for update;
  if not found then
    raise exception 'El carrete no existe.' using errcode = 'P0002';
  end if;

  if p_status = 'empty' then
    if spool.remaining_g > 0 then
      insert into public.inventory_movements (kind, spool_id, grams, note, actor_id)
      values ('adjust', p_spool_id, -spool.remaining_g, 'Marcado como vacío', auth.uid());
    end if;
    update public.spools
    set status = 'empty', remaining_g = 0, ams_slot = null, emptied_at = now()
    where id = p_spool_id returning * into spool;
    return spool;
  end if;

  if p_ams_slot is not null then
    -- Lo que estaba en esa ranura se descarga.
    update public.spools set ams_slot = null where ams_slot = p_ams_slot and id <> p_spool_id;
  end if;

  update public.spools
  set status = case when p_ams_slot is not null and p_status = 'sealed' then 'open'::public.spool_status else p_status end,
      ams_slot = p_ams_slot,
      opened_at = case when p_status = 'open' or p_ams_slot is not null then coalesce(opened_at, now()) else opened_at end
  where id = p_spool_id returning * into spool;
  return spool;
end;
$$;

-- Conciliación: el saldo de cada fila contra la suma de su libro. `difference` debe ser 0.
create or replace view public.inventory_reconciliation
with (security_invoker = true)
as
select 'stock_item'::text as kind, s.id, s.label as name,
       s.qty_on_hand::numeric as balance, coalesce(sum(m.qty), 0)::numeric as ledger,
       s.qty_on_hand - coalesce(sum(m.qty), 0) as difference,
       s.qty_reserved::numeric as reserved, coalesce(sum(m.reserved_qty), 0)::numeric as ledger_reserved
from public.stock_items s
left join public.inventory_movements m on m.stock_item_id = s.id
group by s.id
union all
select 'spool', sp.id, f.color_name, sp.remaining_g, coalesce(sum(m.grams), 0),
       sp.remaining_g - coalesce(sum(m.grams), 0), 0, 0
from public.spools sp
join public.filaments f on f.id = sp.filament_id
left join public.inventory_movements m on m.spool_id = sp.id
group by sp.id, f.color_name;

-- Lo que la tienda puede saber sin ver el inventario: piezas disponibles por variante...
create or replace function public.store_variant_stock(p_variant_ids uuid[] default null)
returns table (variant_id uuid, available integer)
language sql
stable
security definer
set search_path = ''
as $$
  select s.variant_id, sum(greatest(s.qty_on_hand - s.qty_reserved, 0))::integer
  from public.stock_items s
  join public.variants v on v.id = s.variant_id
  where public.is_product_public(v.product_id)
    and (p_variant_ids is null or s.variant_id = any (p_variant_ids))
  group by s.variant_id
$$;

-- ...y los colores con filamento suficiente para el pedido (gramos de referencia × cantidad).
create or replace function public.customer_colors(p_variant_id uuid default null, p_qty integer default 1)
returns table (filament_id uuid, material public.filament_material, color_name text, color_hex text)
language sql
stable
security definer
set search_path = ''
as $$
  with need as (
    select greatest(coalesce((
      select sr.total_grams
      from public.variants v
      join public.slice_results sr on sr.id = v.slice_result_id
      where v.id = p_variant_id
    ), 0) * greatest(coalesce(p_qty, 1), 1), 1) as grams
  )
  select f.id, f.material, f.color_name, f.color_hex
  from public.filaments f
  join public.spools s on s.filament_id = f.id and s.status <> 'empty'
  where f.is_available_for_customers and f.archived_at is null
  group by f.id
  having sum(s.remaining_g) >= (select grams from need)
  order by f.sort, f.color_name
$$;

-- RLS
alter table public.stock_items enable row level security;
alter table public.filaments enable row level security;
alter table public.spools enable row level security;
alter table public.inventory_movements enable row level security;

create policy "stock_items: el equipo los ve" on public.stock_items for select to authenticated using (public.is_staff());
create policy "stock_items: catálogo los da de alta" on public.stock_items for insert to authenticated
with check (public.has_role(array['owner', 'admin', 'ventas', 'lab']::public.user_role[]) and qty_on_hand = 0 and qty_reserved = 0);
create policy "stock_items: catálogo edita datos" on public.stock_items for update to authenticated
using (public.has_role(array['owner', 'admin', 'ventas', 'lab']::public.user_role[]))
with check (public.has_role(array['owner', 'admin', 'ventas', 'lab']::public.user_role[]));

create policy "filaments: el equipo los ve" on public.filaments for select to authenticated using (public.is_staff());
create policy "filaments: lab y dirección editan" on public.filaments for all to authenticated
using (public.has_role(array['owner', 'admin', 'lab']::public.user_role[]))
with check (public.has_role(array['owner', 'admin', 'lab']::public.user_role[]));

create policy "spools: el equipo los ve" on public.spools for select to authenticated using (public.is_staff());
create policy "spools: lab y dirección editan notas" on public.spools for update to authenticated
using (public.has_role(array['owner', 'admin', 'lab']::public.user_role[]))
with check (public.has_role(array['owner', 'admin', 'lab']::public.user_role[]));

create policy "inventory_movements: el equipo los ve" on public.inventory_movements for select to authenticated
using (public.is_staff());

-- Saldos y ledger solo por funciones: sin INSERT/UPDATE directos en esas columnas.
grant select on public.stock_items, public.filaments, public.spools, public.inventory_movements to authenticated;
grant select on public.inventory_reconciliation to authenticated;
grant insert (variant_id, params, label, min_qty, location) on public.stock_items to authenticated;
grant update (label, min_qty, location) on public.stock_items to authenticated;
grant insert, update, delete on public.filaments to authenticated;
grant update (note, purchased_at, purchase_cost_cents) on public.spools to authenticated;

revoke execute on function public.reserve_stock(uuid, integer, uuid, text) from public, anon;
revoke execute on function public.release_stock(uuid, integer, uuid, text) from public, anon;
revoke execute on function public.commit_stock_sale(uuid, integer, uuid, text) from public, anon;
revoke execute on function public.adjust_stock(uuid, integer, text, public.movement_kind, uuid) from public, anon;
revoke execute on function public.register_spool(uuid, numeric, integer, date, text) from public, anon;
revoke execute on function public.consume_filament(uuid, numeric, public.movement_kind, uuid, uuid, text) from public, anon;
revoke execute on function public.set_spool_weight(uuid, numeric, text) from public, anon;
revoke execute on function public.set_spool_state(uuid, public.spool_status, smallint) from public, anon;
grant execute on function public.reserve_stock(uuid, integer, uuid, text) to authenticated, service_role;
grant execute on function public.release_stock(uuid, integer, uuid, text) to authenticated, service_role;
grant execute on function public.commit_stock_sale(uuid, integer, uuid, text) to authenticated, service_role;
grant execute on function public.adjust_stock(uuid, integer, text, public.movement_kind, uuid) to authenticated, service_role;
grant execute on function public.register_spool(uuid, numeric, integer, date, text) to authenticated, service_role;
grant execute on function public.consume_filament(uuid, numeric, public.movement_kind, uuid, uuid, text) to authenticated, service_role;
grant execute on function public.set_spool_weight(uuid, numeric, text) to authenticated, service_role;
grant execute on function public.set_spool_state(uuid, public.spool_status, smallint) to authenticated, service_role;
grant execute on function public.store_variant_stock(uuid[]) to anon, authenticated, service_role;
grant execute on function public.customer_colors(uuid, integer) to anon, authenticated, service_role;
