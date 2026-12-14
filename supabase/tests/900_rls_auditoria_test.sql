-- F13: auditoría de RLS. Intenta leer y escribir todas las tablas de `public` como anon, cliente,
-- ventas, lab, admin y owner. Una tabla nueva sin clasificar en `audit` hace fallar la prueba.
-- Cada intento corre en una subtransacción que se revierte, así que no deja cambios.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select * from no_plan();

insert into auth.users (instance_id, id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', email,
       '{"provider":"email"}', jsonb_build_object('full_name', name), now(), now()
from (values
  ('20000000-0000-4000-8000-000000000001'::uuid, 'audit-cliente-a@test.local', 'Auditoría A'),
  ('20000000-0000-4000-8000-000000000002'::uuid, 'audit-cliente-b@test.local', 'Auditoría B'),
  ('20000000-0000-4000-8000-000000000003'::uuid, 'audit-ventas@test.local', 'Auditoría ventas'),
  ('20000000-0000-4000-8000-000000000004'::uuid, 'audit-lab@test.local', 'Auditoría lab'),
  ('20000000-0000-4000-8000-000000000005'::uuid, 'audit-admin@test.local', 'Auditoría admin'),
  ('20000000-0000-4000-8000-000000000006'::uuid, 'audit-owner@test.local', 'Auditoría owner')
) as people (id, email, name);

update public.profiles set role = 'ventas' where id = '20000000-0000-4000-8000-000000000003';
update public.profiles set role = 'lab' where id = '20000000-0000-4000-8000-000000000004';
update public.profiles set role = 'admin' where id = '20000000-0000-4000-8000-000000000005';
update public.profiles set role = 'owner' where id = '20000000-0000-4000-8000-000000000006';

-- Datos de la cliente B y de uso interno, para que "no ve nada" signifique algo.
insert into public.addresses (profile_id, street, ext_number, neighborhood, city, state, zip)
values ('20000000-0000-4000-8000-000000000002', 'Insurgentes', '1', 'Roma', 'CDMX', 'CDMX', '06700');
insert into public.carts (id, profile_id)
values ('20000000-0000-4000-8000-0000000000c1', '20000000-0000-4000-8000-000000000002');
insert into public.orders (id, profile_id, subtotal_cents, total_cents)
values ('20000000-0000-4000-8000-0000000000a1', '20000000-0000-4000-8000-000000000002', 25000, 25000);
insert into public.order_items (id, order_id, product_name, qty, unit_price_cents)
values ('20000000-0000-4000-8000-0000000000b1', '20000000-0000-4000-8000-0000000000a1', 'Llavero auditoría', 1, 25000);
insert into public.order_item_costs (order_item_id, unit_cost_cents)
values ('20000000-0000-4000-8000-0000000000b1', 9000);
insert into public.payments (order_id, provider, amount_cents)
values ('20000000-0000-4000-8000-0000000000a1', 'mercadopago', 25000);
insert into public.order_events (order_id, kind) values ('20000000-0000-4000-8000-0000000000a1', 'note');
insert into public.notification_optins (channel, phone, profile_id, consent_text, source)
values ('whatsapp', '+525500000001', '20000000-0000-4000-8000-000000000002', 'Acepto avisos', 'cuenta');
insert into public.notification_log (channel, audience, event, recipient, status)
values ('email', 'team', 'audit', 'equipo@test.local', 'sent');
insert into public.audit_log (action, entity) values ('audit_fixture', 'audit');
insert into public.settings (key, value) values ('audit.fixture', '{"ok":true}');
insert into public.leads (contact, description) values ('audit@test.local', 'Pedido especial de prueba');
insert into public.models (name, slug, source_type) values ('Modelo auditoría', 'modelo-auditoria-rls', 'parametric');
insert into public.blog_categories (id, name, slug)
values ('20000000-0000-4000-8000-0000000000d1', 'Datos auditoría', 'datos-auditoria');
insert into public.blog_posts (category_id, title, slug, body, status)
values
  ('20000000-0000-4000-8000-0000000000d1', 'Nota auditoría', 'nota-auditoria', 'Texto de prueba', 'published'),
  ('20000000-0000-4000-8000-0000000000d1', 'Borrador auditoría', 'borrador-auditoria', 'No publicar', 'draft');
insert into public.products (name, slug) values ('Producto auditoría', 'producto-auditoria-rls');
insert into public.rate_limits (key, tokens) values ('audit:fixture', 1);
insert into public.webhook_events (provider, event_key) values ('audit', 'audit-fixture');

-- Clasificación de cada tabla:
--   public  la tienda puede leer filas publicadas; nadie de fuera escribe.
--   own     la persona cliente ve y a veces edita solo lo suyo (others = filas que no son suyas).
--   staff   uso interno; anon y cliente no ven ni escriben nada.
--   server  solo el servidor con service role; ningún rol de la API la toca.
create temp table audit (tbl text primary key, kind text not null, others text not null default 'true');
insert into audit (tbl, kind, others) values
  ('categories', 'public', 'true'),
  ('collections', 'public', 'true'),
  ('products', 'public', 'true'),
  ('product_collections', 'public', 'true'),
  ('product_images', 'public', 'true'),
  ('variants', 'public', 'true'),
  ('site_content', 'public', 'true'),
  ('blog_categories', 'public', 'true'),
  ('blog_posts', 'public', 'true'),
  ('profiles', 'own', 'id <> ''20000000-0000-4000-8000-000000000001'''),
  ('addresses', 'own', 'profile_id <> ''20000000-0000-4000-8000-000000000001'''),
  ('carts', 'own', 'profile_id is distinct from ''20000000-0000-4000-8000-000000000001'''),
  ('cart_items', 'own', 'cart_id not in (select id from public.carts where profile_id = ''20000000-0000-4000-8000-000000000001'')'),
  ('orders', 'own', 'profile_id is distinct from ''20000000-0000-4000-8000-000000000001'''),
  ('order_items', 'own', 'order_id not in (select id from public.orders where profile_id = ''20000000-0000-4000-8000-000000000001'')'),
  ('payments', 'own', 'order_id not in (select id from public.orders where profile_id = ''20000000-0000-4000-8000-000000000001'')'),
  ('order_events', 'own', 'order_id not in (select id from public.orders where profile_id = ''20000000-0000-4000-8000-000000000001'')'),
  ('notification_optins', 'own', 'profile_id is distinct from ''20000000-0000-4000-8000-000000000001'''),
  ('audit_log', 'staff', 'true'),
  ('filaments', 'staff', 'true'),
  ('inventory_movements', 'staff', 'true'),
  ('jobs', 'staff', 'true'),
  ('lab_messages', 'staff', 'true'),
  ('lab_threads', 'staff', 'true'),
  ('leads', 'staff', 'true'),
  ('model_drafts', 'staff', 'true'),
  ('model_versions', 'staff', 'true'),
  ('models', 'staff', 'true'),
  ('notification_log', 'staff', 'true'),
  ('order_item_costs', 'staff', 'true'),
  ('print_jobs', 'staff', 'true'),
  ('print_profiles', 'staff', 'true'),
  ('settings', 'staff', 'true'),
  ('slice_results', 'staff', 'true'),
  ('spools', 'staff', 'true'),
  ('stock_items', 'staff', 'true'),
  ('rate_limits', 'server', 'true'),
  ('webhook_events', 'server', 'true');

-- Ejecuta `query` como `who` y devuelve el número de filas (leídas con count o afectadas),
-- 'denied' si no hay permiso o la política lo rechaza, o 'error <sqlstate>: <mensaje>'.
create function pg_temp.probe(who text, query text) returns text language plpgsql as $$
declare
  n bigint;
  uid text;
begin
  uid := case who
    when 'cliente' then '20000000-0000-4000-8000-000000000001'
    when 'ventas' then '20000000-0000-4000-8000-000000000003'
    when 'lab' then '20000000-0000-4000-8000-000000000004'
    when 'admin' then '20000000-0000-4000-8000-000000000005'
    when 'owner' then '20000000-0000-4000-8000-000000000006'
  end;
  begin
    if who = 'anon' then
      perform set_config('request.jwt.claims', '{"role":"anon"}', true);
      set local role anon;
    else
      perform set_config('request.jwt.claims',
        json_build_object('sub', uid, 'role', 'authenticated', 'user_role', who, 'aal', 'aal2')::text, true);
      set local role authenticated;
    end if;
    if query ~* '^\s*select' then
      execute query into n;
    else
      execute query;
      get diagnostics n = row_count;
    end if;
    raise exception using errcode = 'P0099', message = n::text;
  exception
    when sqlstate 'P0099' then return sqlerrm;
    when insufficient_privilege then return 'denied';
    when others then return 'error ' || sqlstate || ': ' || sqlerrm;
  end;
end;
$$;

create function pg_temp.blocked(result text) returns boolean language sql immutable as $$
  select result in ('0', 'denied');
$$;

-- Columna que se puede reasignar a sí misma para probar UPDATE sin cambiar datos.
create function pg_temp.first_col(tbl text) returns text language sql stable as $$
  select attname::text from pg_attribute
  where attrelid = ('public.' || quote_ident(tbl))::regclass
    and attnum > 0 and not attisdropped and attidentity = '' and attgenerated = ''
  order by attnum limit 1;
$$;

-- Estructura
select is(
  (select array_agg(c.relname::text order by c.relname) from pg_class c
   where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and not c.relrowsecurity),
  null,
  'Todas las tablas de public tienen RLS activado'
);
select is(
  (select array_agg(c.relname::text order by c.relname) from pg_class c
   where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
     and c.relname not in (select tbl from audit)),
  null,
  'Todas las tablas de public están clasificadas en la auditoría (agrega la nueva a `audit`)'
);

-- anon
select ok(pg_temp.blocked(r), format('anon no lee %s (%s)', tbl, r))
from audit, lateral pg_temp.probe('anon', format('select count(*) from public.%I', tbl)) r
where kind <> 'public';

select ok(pg_temp.blocked(r), format('anon no actualiza %s (%s)', tbl, r))
from audit, lateral pg_temp.probe('anon', format('update public.%I set %I = %2$I', tbl, pg_temp.first_col(tbl))) r;

select ok(pg_temp.blocked(r), format('anon no borra %s (%s)', tbl, r))
from audit, lateral pg_temp.probe('anon', format('delete from public.%I', tbl)) r;

select ok(pg_temp.blocked(r), format('anon no escribe en settings (%s)', r))
from pg_temp.probe('anon', $$insert into public.settings (key, value) values ('audit.anon', '1')$$) r;

select ok(pg_temp.blocked(r), format('anon no crea productos (%s)', r))
from pg_temp.probe('anon', $$insert into public.products (name, slug) values ('Anon', 'anon-rls')$$) r;

select is(
  pg_temp.probe('anon', $$insert into public.leads (contact, description) values ('anon@test.local', 'Quiero un llavero')$$),
  '1',
  'anon puede dejar un pedido especial (lead)'
);

-- cliente: nada ajeno ni interno
select ok(pg_temp.blocked(r), format('cliente no lee filas ajenas o internas de %s (%s)', tbl, r))
from audit, lateral pg_temp.probe('cliente', format('select count(*) from public.%I where %s', tbl, others)) r
where kind <> 'public';

select ok(pg_temp.blocked(r), format('cliente no actualiza filas ajenas o internas de %s (%s)', tbl, r))
from audit, lateral pg_temp.probe('cliente',
  format('update public.%I set %I = %2$I where %s', tbl, pg_temp.first_col(tbl), others)) r;

select ok(pg_temp.blocked(r), format('cliente no borra filas ajenas o internas de %s (%s)', tbl, r))
from audit, lateral pg_temp.probe('cliente', format('delete from public.%I where %s', tbl, others)) r;

select ok(pg_temp.blocked(r), format('cliente no escribe en settings (%s)', r))
from pg_temp.probe('cliente', $$insert into public.settings (key, value) values ('audit.cliente', '1')$$) r;

select ok(pg_temp.blocked(r), format('cliente no escribe en la bitácora (%s)', r))
from pg_temp.probe('cliente', $$insert into public.audit_log (action, entity) values ('fake', 'audit')$$) r;

select ok(pg_temp.blocked(r), format('cliente no crea pedidos directo en la tabla (%s)', r))
from pg_temp.probe('cliente',
  $$insert into public.orders (profile_id, subtotal_cents, total_cents) values ('20000000-0000-4000-8000-000000000001', 1, 1)$$) r;

select ok(pg_temp.blocked(r), format('cliente no registra pagos (%s)', r))
from pg_temp.probe('cliente',
  $$insert into public.payments (order_id, provider, amount_cents) values ('20000000-0000-4000-8000-0000000000a1', 'cash', 25000)$$) r;

select ok(pg_temp.blocked(r), format('cliente no crea modelos (%s)', r))
from pg_temp.probe('cliente', $$insert into public.models (name, slug, source_type) values ('X', 'x-rls', 'parametric')$$) r;

-- Ningún rol de la API toca las tablas del servidor
select ok(pg_temp.blocked(r), format('%s no lee %s (%s)', who, tbl, r))
from audit, unnest(array['ventas', 'lab', 'admin', 'owner']) who,
     lateral pg_temp.probe(who, format('select count(*) from public.%I', tbl)) r
where kind = 'server';

select ok(pg_temp.blocked(r), format('%s no borra %s (%s)', who, tbl, r))
from audit, unnest(array['ventas', 'lab', 'admin', 'owner']) who,
     lateral pg_temp.probe(who, format('delete from public.%I', tbl)) r
where kind = 'server';

-- Personal: lo que cada rol ve (spec §2)
select ok(pg_temp.blocked(r), format('%s no lee la bitácora (%s)', who, r))
from unnest(array['ventas', 'lab']) who, lateral pg_temp.probe(who, 'select count(*) from public.audit_log') r;

select ok(r ~ '^[1-9]', format('%s lee la bitácora (%s)', who, r))
from unnest(array['admin', 'owner']) who, lateral pg_temp.probe(who, 'select count(*) from public.audit_log') r;

select ok(pg_temp.blocked(r), format('ventas no ve costos internos de pedidos (%s)', r))
from pg_temp.probe('ventas', 'select count(*) from public.order_item_costs') r;

select ok(pg_temp.blocked(r), format('ventas no ve rebanados con costos (%s)', r))
from pg_temp.probe('ventas', 'select count(*) from public.slice_results') r;

select ok(r ~ '^[1-9]', format('%s ve costos internos de pedidos (%s)', who, r))
from unnest(array['lab', 'admin', 'owner']) who, lateral pg_temp.probe(who, 'select count(*) from public.order_item_costs') r;

select ok(pg_temp.blocked(r), format('lab no ve el registro de notificaciones (%s)', r))
from pg_temp.probe('lab', 'select count(*) from public.notification_log') r;

select ok(r ~ '^[1-9]', format('ventas ve pedidos (%s)', r))
from pg_temp.probe('ventas', 'select count(*) from public.orders') r;

select ok(r ~ '^[1-9]', format('lab ve pedidos (%s)', r))
from pg_temp.probe('lab', 'select count(*) from public.orders') r;

select todo_start('spec §2: lab ve pedidos sin datos de pago; hoy payments usa can_see_order, que incluye a todo el personal');
select ok(pg_temp.blocked(r), format('lab no ve pagos (%s)', r))
from pg_temp.probe('lab', 'select count(*) from public.payments') r;
select todo_end();

-- Personal: lo que cada rol edita
select ok(pg_temp.blocked(r), format('%s no cambia la configuración (%s)', who, r))
from unnest(array['ventas', 'lab']) who, lateral pg_temp.probe(who, 'update public.settings set value = value') r;

select ok(r ~ '^[1-9]', format('admin cambia la configuración (%s)', r))
from pg_temp.probe('admin', 'update public.settings set value = value') r;

select ok(pg_temp.blocked(r), format('lab no edita productos (%s)', r))
from pg_temp.probe('lab', 'update public.products set name = name') r;

select ok(r ~ '^[1-9]', format('ventas edita productos (%s)', r))
from pg_temp.probe('ventas', 'update public.products set name = name') r;

select ok(pg_temp.blocked(r), format('anon no lee borradores del blog (%s)', r))
from pg_temp.probe('anon', $$select count(*) from public.blog_posts where slug = 'borrador-auditoria'$$) r;

select ok(r ~ '^[1-9]', format('anon lee notas publicadas del blog (%s)', r))
from pg_temp.probe('anon', $$select count(*) from public.blog_posts where slug = 'nota-auditoria'$$) r;

select ok(pg_temp.blocked(r), format('lab no edita notas del blog (%s)', r))
from pg_temp.probe('lab', 'update public.blog_posts set title = title') r;

select ok(r ~ '^[1-9]', format('ventas edita notas del blog (%s)', r))
from pg_temp.probe('ventas', 'update public.blog_posts set title = title') r;

select ok(pg_temp.blocked(r), format('lab no edita secciones del blog (%s)', r))
from pg_temp.probe('lab', 'update public.blog_categories set name = name') r;

select ok(r ~ '^[1-9]', format('ventas edita secciones del blog (%s)', r))
from pg_temp.probe('ventas', 'update public.blog_categories set name = name') r;

select ok(pg_temp.blocked(r), format('ventas no edita modelos (%s)', r))
from pg_temp.probe('ventas', 'update public.models set name = name') r;

select ok(r ~ '^[1-9]', format('lab edita modelos (%s)', r))
from pg_temp.probe('lab', 'update public.models set name = name') r;

select ok(pg_temp.blocked(r), format('%s no edita perfiles ajenos (%s)', who, r))
from unnest(array['ventas', 'lab']) who,
     lateral pg_temp.probe(who, $$update public.profiles set full_name = full_name where id = '20000000-0000-4000-8000-000000000002'$$) r;

select ok(r ~ '^[1-9]', format('admin edita perfiles (%s)', r))
from pg_temp.probe('admin', $$update public.profiles set full_name = full_name where id = '20000000-0000-4000-8000-000000000002'$$) r;

select ok(pg_temp.blocked(r), format('lab no edita pedidos especiales (%s)', r))
from pg_temp.probe('lab', 'update public.leads set status = status') r;

select ok(r ~ '^[1-9]', format('ventas edita pedidos especiales (%s)', r))
from pg_temp.probe('ventas', 'update public.leads set status = status') r;

select ok(pg_temp.blocked(r), format('lab no cambia pedidos (%s)', r))
from pg_temp.probe('lab', 'update public.orders set notes = notes') r;

select ok(pg_temp.blocked(r), format('%s no cambia perfiles de impresión (%s)', who, r))
from unnest(array['ventas', 'lab']) who, lateral pg_temp.probe(who, 'update public.print_profiles set name = name') r;

-- Reglas que ni el owner rompe por la API
select ok(pg_temp.blocked(r), format('owner no borra la bitácora (%s)', r))
from pg_temp.probe('owner', 'delete from public.audit_log') r;

select ok(pg_temp.blocked(r), format('owner no reescribe la bitácora (%s)', r))
from pg_temp.probe('owner', 'update public.audit_log set action = action') r;

select ok(pg_temp.blocked(r), format('owner no borra pedidos (%s)', r))
from pg_temp.probe('owner', 'delete from public.orders') r;

select ok(pg_temp.blocked(r), format('owner no borra pagos (%s)', r))
from pg_temp.probe('owner', 'delete from public.payments') r;

select ok(pg_temp.blocked(r), format('owner no escribe movimientos de inventario directo (%s)', r))
from pg_temp.probe('owner', $$insert into public.inventory_movements (kind) values ('adjust')$$) r;

select ok(pg_temp.blocked(r), format('owner no reescribe movimientos de inventario (%s)', r))
from pg_temp.probe('owner', 'update public.inventory_movements set kind = kind') r;

select ok(pg_temp.blocked(r), format('owner no cambia el estado de un pedido sin transition_order (%s)', r))
from pg_temp.probe('owner', 'update public.orders set status = status') r;

select ok(pg_temp.blocked(r), format('owner no borra perfiles por la API (%s)', r))
from pg_temp.probe('owner', 'delete from public.profiles') r;

select * from finish();
rollback;
