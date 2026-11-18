-- F5/F6: checkout, webhook idempotente, máquina de estados, cola y RLS de pedidos.
begin;
create extension if not exists pgtap with schema extensions;

select plan(41);

select ok((select relrowsecurity from pg_class where oid = 'public.carts'::regclass), 'carts tiene RLS');
select ok((select relrowsecurity from pg_class where oid = 'public.cart_items'::regclass), 'cart_items tiene RLS');
select ok((select relrowsecurity from pg_class where oid = 'public.orders'::regclass), 'orders tiene RLS');
select ok((select relrowsecurity from pg_class where oid = 'public.order_items'::regclass), 'order_items tiene RLS');
select ok((select relrowsecurity from pg_class where oid = 'public.payments'::regclass), 'payments tiene RLS');
select ok((select relrowsecurity from pg_class where oid = 'public.print_jobs'::regclass), 'print_jobs tiene RLS');
select ok((select relrowsecurity from pg_class where oid = 'public.order_item_costs'::regclass), 'order_item_costs tiene RLS');
select ok((select relrowsecurity from pg_class where oid = 'public.webhook_events'::regclass), 'webhook_events tiene RLS');

-- Usuarios: dos clientes y una persona de ventas.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'cliente-uno@test.local'),
  ('00000000-0000-0000-0000-0000000000c2', 'cliente-dos@test.local'),
  ('00000000-0000-0000-0000-0000000000b1', 'ventas@test.local');
update public.profiles set role = 'ventas' where id = '00000000-0000-0000-0000-0000000000b1';

-- Catálogo: una pieza de existencias (2 piezas) y una personalizada que se imprime.
insert into public.categories (id, name, slug) values ('20000000-0000-0000-0000-000000000001', 'Prueba ped', 'prueba-ped');
insert into public.products (id, name, slug, category_id, fulfillment, status, is_visible_in_store) values
  ('20000000-0000-0000-0000-000000000002', 'Maceta prueba', 'maceta-prueba', '20000000-0000-0000-0000-000000000001', 'stock', 'active', true),
  ('20000000-0000-0000-0000-000000000003', 'Llavero prueba', 'llavero-prueba', '20000000-0000-0000-0000-000000000001', 'made_to_order', 'active', true);
insert into public.variants (id, product_id, sku, name, price_cents, customizable) values
  ('20000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000002', 'T-MAC', 'Chica', 25000, false),
  ('20000000-0000-0000-0000-000000000005', '20000000-0000-0000-0000-000000000003', 'T-LLA', 'Un color', 18900, true);
insert into public.stock_items (id, variant_id, label) values ('20000000-0000-0000-0000-000000000006', '20000000-0000-0000-0000-000000000004', 'Gris');
select public.adjust_stock('20000000-0000-0000-0000-000000000006', 2, 'Inventario de prueba');

-- Carrito con precio manipulado: el pedido usa el precio del catálogo.
insert into public.carts (id, profile_id) values ('20000000-0000-0000-0000-000000000007', '00000000-0000-0000-0000-0000000000c1');
insert into public.cart_items (cart_id, variant_id, qty, params, unit_price_cents) values
  ('20000000-0000-0000-0000-000000000007', '20000000-0000-0000-0000-000000000004', 1, '{}', 1),
  ('20000000-0000-0000-0000-000000000007', '20000000-0000-0000-0000-000000000005', 2, '{"text":"Ana","colorName":"Azul"}', 1);

create temp table t_order as
select * from public.place_order('20000000-0000-0000-0000-000000000007', '00000000-0000-0000-0000-0000000000c1',
  '{"name":"Ana","email":"ana@test.local","phone":"5555555555"}', 'pickup', null, null, 0, 'oxxo', '', now() + interval '3 days');
grant select on t_order to authenticated;

select matches((select number from t_order), '^IMP-[0-9]{6}$', 'el número es consecutivo legible');
select is((select subtotal_cents from t_order), 25000 + 2 * 18900, 'el subtotal sale del catálogo, no del carrito');
select is((select count(*)::integer from public.cart_items where cart_id = '20000000-0000-0000-0000-000000000007'), 0, 'el carrito queda vacío');
select is((select qty_reserved from public.stock_items where id = '20000000-0000-0000-0000-000000000006'), 1, 'la pieza de existencias quedó reservada');
select is(
  (select fulfillment::text from public.order_items where order_id = (select id from t_order) and sku = 'T-LLA'),
  'print', 'el personalizado se imprime'
);

-- Transición inválida.
select throws_like(
  $$ select public.transition_order((select id from t_order), 'shipped') $$,
  '%no puede pasar a «Enviado»%', 'pending_payment → shipped se rechaza'
);

-- Webhook: la misma notificación tres veces.
select public.record_provider_payment((select id from t_order), 'ORD1', 'PAY1', 'oxxo', 'pending', 'waiting_payment',
  (select total_cents from t_order), 'https://example.test/ticket', '123', now() + interval '3 days', '{}');
select public.record_provider_payment((select id from t_order), 'ORD1', 'PAY1', 'oxxo', 'approved', 'accredited',
  (select total_cents from t_order), null, null, null, '{}') from generate_series(1, 3);

select is((select count(*)::integer from public.payments where order_id = (select id from t_order)), 1, 'tres webhooks iguales: un solo pago');
select is((select status::text from public.orders where id = (select id from t_order)), 'paid', 'el pago aprobado deja el pedido en pagado');
select is(
  (select count(*)::integer from public.order_events where order_id = (select id from t_order) and to_status = 'paid'),
  1, 'una sola transición a pagado'
);
select is((select count(*)::integer from public.print_jobs where order_id = (select id from t_order)), 1, 'un print_job por artículo impreso');
select is(
  (select count(*)::integer from public.jobs where type = 'order_finalize'
     and order_item_id in (select id from public.order_items where order_id = (select id from t_order))),
  1, 'un job order_finalize por artículo impreso'
);
select is(
  (select count(*)::integer from public.inventory_movements where order_id = (select id from t_order)),
  1, 'los webhooks repetidos no duplican movimientos'
);
select is(
  (select count(*)::integer from public.audit_log where entity = 'orders' and entity_id = (select id::text from t_order)),
  1, 'la transición quedó en audit_log'
);

-- Cola: imprimir y terminar con gramos por carrete.
insert into public.filaments (id, color_name, color_hex) values ('20000000-0000-0000-0000-000000000008', 'Azul prueba', '#1F4FD8');
create temp table t_spool as select * from public.register_spool('20000000-0000-0000-0000-000000000008', 1000, 39900);
select lives_ok(
  $$ select public.start_print_job((select id from public.print_jobs where order_id = (select id from t_order))) $$,
  'empezar a imprimir'
);
select is((select status::text from public.orders where id = (select id from t_order)), 'printing', 'el pedido pasa a imprimiendo');
select lives_ok(
  $$ select public.finish_print_job((select id from public.print_jobs where order_id = (select id from t_order)), 'done',
       jsonb_build_array(jsonb_build_object('spool_id', (select id from t_spool), 'grams', 12.4))) $$,
  'terminar el trabajo con gramos'
);
select is((select remaining_g from public.spools where id = (select id from t_spool)), 987.60::numeric(10, 2), 'se descontaron los gramos del carrete');
select is((select status::text from public.orders where id = (select id from t_order)), 'post_processing', 'todas las impresiones listas: acabado');

select lives_ok($$ select public.transition_order((select id from t_order), 'ready') $$, 'acabado → listo');
select throws_like(
  $$ select public.transition_order((select id from t_order), 'shipped') $$,
  '%recoge en el taller%', 'un pedido para recoger no se marca como enviado'
);
select lives_ok($$ select public.transition_order((select id from t_order), 'picked_up') $$, 'listo → recogido');
select is(
  (select qty_on_hand || '/' || qty_reserved from public.stock_items where id = '20000000-0000-0000-0000-000000000006'),
  '1/0', 'al recoger sale de existencias y de la reserva'
);

-- Vencimiento: un pedido OXXO sin pagar libera su stock.
insert into public.cart_items (cart_id, variant_id, qty, params, unit_price_cents)
values ('20000000-0000-0000-0000-000000000007', '20000000-0000-0000-0000-000000000004', 1, '{}', 25000);
create temp table t_expired as
select * from public.place_order('20000000-0000-0000-0000-000000000007', '00000000-0000-0000-0000-0000000000c2',
  '{"name":"Beto","email":"beto@test.local"}', 'pickup', null, null, 0, 'spei', '', now() - interval '1 minute');
select is((select qty_reserved from public.stock_items where id = '20000000-0000-0000-0000-000000000006'), 1, 'el segundo pedido reservó la última pieza');
select ok((select public.expire_pending_orders()) >= 1, 'expire_pending_orders vence pedidos');
select is((select status::text from public.orders where id = (select id from t_expired)), 'expired', 'el pedido quedó vencido');
select is((select qty_reserved from public.stock_items where id = '20000000-0000-0000-0000-000000000006'), 0, 'el pedido vencido liberó su stock');

-- RLS: cada cliente ve solo sus pedidos; nadie cambia el estado sin transition_order.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated","user_role":"cliente"}';
select is(
  (select array_agg(number order by number) from public.orders),
  array[(select number from t_order)], 'el cliente uno ve solo su pedido'
);
select throws_ok(
  $$ select public.transition_order((select id from t_order), 'delivered') $$,
  '42501', null, 'un cliente no puede cambiar estados'
);
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated","user_role":"ventas"}';
select throws_ok(
  $$ update public.orders set status = 'paid' where id = (select id from t_expired) $$,
  '42501', null, 'ventas no puede escribir el estado directo'
);
select is((select count(*)::integer from public.payments where order_id = (select id from t_order)), 1, 'ventas ve los pagos');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated","user_role":"lab"}';
select is((select count(*)::integer from public.payments), 0, 'lab no ve pagos');
select ok((select count(*) from public.orders) >= 1, 'lab sí ve pedidos');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated","user_role":"cliente"}';
select is((select count(*)::integer from public.payments), 1, 'el cliente ve el pago de su pedido');
reset role;

select * from finish();
rollback;
