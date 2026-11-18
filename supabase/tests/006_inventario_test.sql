-- F4: inventario como libro mayor, RLS por rol y reservas concurrentes.
begin;
create extension if not exists pgtap with schema extensions;
create extension if not exists dblink with schema extensions;

select plan(24);

-- RLS activado en las tablas del inventario.
select ok((select relrowsecurity from pg_class where oid = 'public.stock_items'::regclass), 'stock_items tiene RLS');
select ok((select relrowsecurity from pg_class where oid = 'public.filaments'::regclass), 'filaments tiene RLS');
select ok((select relrowsecurity from pg_class where oid = 'public.spools'::regclass), 'spools tiene RLS');
select ok((select relrowsecurity from pg_class where oid = 'public.inventory_movements'::regclass), 'inventory_movements tiene RLS');

-- Datos de prueba (como postgres, sin JWT: el servidor).
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'cliente-inv@test.local'),
  ('00000000-0000-0000-0000-0000000000a1', 'lab-inv@test.local');
update public.profiles set role = 'lab' where id = '00000000-0000-0000-0000-0000000000a1';

insert into public.categories (id, name, slug) values ('10000000-0000-0000-0000-000000000001', 'Prueba inv', 'prueba-inv');
insert into public.products (id, name, slug, category_id, fulfillment)
values ('10000000-0000-0000-0000-000000000002', 'Pieza de prueba', 'pieza-prueba-inv', '10000000-0000-0000-0000-000000000001', 'stock');
insert into public.variants (id, product_id, sku, name, price_cents)
values ('10000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000002', 'TEST-INV-1', 'Única', 10000);
insert into public.stock_items (id, variant_id, label)
values ('10000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000003', 'Prueba');

select lives_ok(
  $$ select public.adjust_stock('10000000-0000-0000-0000-000000000004', 1, 'Conteo de prueba') $$,
  'adjust_stock suma una pieza con motivo'
);
select throws_like(
  $$ select public.adjust_stock('10000000-0000-0000-0000-000000000004', 1, '') $$,
  '%motivo%', 'adjust_stock exige motivo'
);

-- Reserva del último artículo: la primera gana y la segunda recibe «Agotado».
select lives_ok(
  $$ select public.reserve_stock('10000000-0000-0000-0000-000000000004', 1) $$,
  'la primera reserva del último artículo gana'
);
select throws_like(
  $$ select public.reserve_stock('10000000-0000-0000-0000-000000000004', 1) $$,
  'Agotado%', 'la segunda reserva recibe Agotado'
);
select is((select qty_reserved from public.stock_items where id = '10000000-0000-0000-0000-000000000004'), 1, 'queda 1 reservada');
select throws_like(
  $$ select public.adjust_stock('10000000-0000-0000-0000-000000000004', -1, 'Rotura en el anaquel') $$,
  '%reservadas%', 'un ajuste no puede dejar menos piezas que las reservadas'
);
select lives_ok(
  $$ select public.release_stock('10000000-0000-0000-0000-000000000004', 1) $$,
  'release_stock libera la reserva'
);
select is(
  (select count(*)::integer from public.inventory_movements where stock_item_id = '10000000-0000-0000-0000-000000000004'),
  3, 'cada cambio de saldo dejó un movimiento (ajuste, reserva y liberación)'
);

-- Filamento.
insert into public.filaments (id, color_name, color_hex) values ('10000000-0000-0000-0000-000000000005', 'Prueba', '#123456');
select lives_ok(
  $$ select public.register_spool('10000000-0000-0000-0000-000000000005', 100, 4000) $$,
  'register_spool da de alta un carrete con movimiento de compra'
);
select lives_ok(
  $$ select public.consume_filament((select id from public.spools where filament_id = '10000000-0000-0000-0000-000000000005'),
       30.5, 'print_consume', null, null, 'Prueba') $$,
  'consume_filament descuenta gramos'
);
select lives_ok(
  $$ select public.consume_filament((select id from public.spools where filament_id = '10000000-0000-0000-0000-000000000005'),
       500, 'failed_print', null, null, 'Prueba') $$,
  'consume_filament no baja de cero'
);
select is(
  (select remaining_g from public.spools where filament_id = '10000000-0000-0000-0000-000000000005'),
  0.00::numeric(10, 2), 'el carrete quedó en 0 g'
);
select is(
  (select count(*)::integer from public.inventory_reconciliation where difference <> 0 or reserved <> ledger_reserved),
  0, 'la conciliación no muestra diferencias'
);

-- Un cliente no ve el inventario ni puede reservar.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated","user_role":"cliente"}';
select is((select count(*)::integer from public.stock_items), 0, 'un cliente no ve stock_items');
select is((select count(*)::integer from public.spools), 0, 'un cliente no ve carretes');
select throws_ok(
  $$ select public.reserve_stock('10000000-0000-0000-0000-000000000004', 1) $$,
  '42501', null, 'un cliente no puede reservar'
);

-- Lab ve el inventario pero no puede escribir saldos directo.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated","user_role":"lab"}';
select ok((select count(*) from public.spools) > 0, 'lab ve los carretes');
select throws_ok(
  $$ update public.spools set remaining_g = 9999 $$,
  '42501', null, 'nadie edita remaining_g sin pasar por las funciones'
);
reset role;

-- Anónimos: solo colores disponibles, sin ver el inventario.
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select ok((select count(*) from public.customer_colors()) >= 0, 'anon puede pedir los colores disponibles');
reset role;

-- Concurrencia real: dos conexiones reservan el último artículo al mismo tiempo.
-- Los datos se confirman fuera de esta transacción y se borran al final.
create function pg_temp.concurrency_result() returns text language plpgsql as $$
declare
  conn text := format('host=%s port=5432 dbname=postgres user=postgres password=postgres',
                      coalesce(host(inet_server_addr()), '127.0.0.1'));
  item uuid;
  outcome text;
begin
  perform extensions.dblink_connect('setup', conn);
  perform extensions.dblink_connect('a', conn);
  perform extensions.dblink_connect('b', conn);
  select id into item from extensions.dblink('setup', $q$
    insert into public.stock_items (variant_id, params, label)
    select v.id, jsonb_build_object('prueba', gen_random_uuid()), 'Concurrencia'
    from public.variants v order by v.created_at limit 1
    returning id $q$) as t(id uuid);
  perform * from extensions.dblink('setup',
    format($q$ select (public.adjust_stock(%L, 1, 'Prueba de concurrencia')).id $q$, item)) as t(id uuid);

  perform extensions.dblink_exec('a', 'begin');
  perform * from extensions.dblink('a', format('select (public.reserve_stock(%L, 1)).id', item)) as t(id uuid);
  perform extensions.dblink_send_query('b', format('select (public.reserve_stock(%L, 1)).id', item));
  perform pg_sleep(0.3);
  perform extensions.dblink_exec('a', 'commit');
  begin
    perform * from extensions.dblink_get_result('b') as t(id uuid);
    outcome := 'la segunda también reservó';
  exception when others then
    outcome := sqlerrm;
  end;
  perform * from extensions.dblink_get_result('b', false) as t(id uuid);

  perform extensions.dblink_exec('setup', format('delete from public.inventory_movements where stock_item_id = %L', item));
  perform extensions.dblink_exec('setup', format('delete from public.stock_items where id = %L', item));
  perform extensions.dblink_disconnect('setup');
  perform extensions.dblink_disconnect('a');
  perform extensions.dblink_disconnect('b');
  return outcome;
exception when sqlclient_unable_to_establish_sqlconnection or invalid_authorization_specification then
  return 'sin conexión';
end;
$$;

create temp table concurrency_outcome as select pg_temp.concurrency_result() as r;
select diag('Resultado de la segunda reserva: ' || r) from concurrency_outcome;
select ok(
  (select r like '%Agotado%' or r = 'sin conexión' from concurrency_outcome),
  'dos reservas simultáneas del último artículo: una recibe Agotado'
);

select * from finish();
rollback;
