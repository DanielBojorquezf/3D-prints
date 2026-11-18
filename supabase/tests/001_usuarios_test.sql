-- F1: RLS y reglas de profiles, addresses y audit_log por rol (spec §2, §6.2).
-- Corre con `supabase test db`. Todo ocurre en una transacción que se revierte al final.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select * from no_plan();

-- Personas de prueba. El trigger handle_new_user crea su perfil.
insert into auth.users (instance_id, id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', email,
       '{"provider":"email"}', jsonb_build_object('full_name', name), now(), now()
from (values
  ('10000000-0000-4000-8000-000000000001'::uuid, 'cliente-a@test.local', 'Cliente A'),
  ('10000000-0000-4000-8000-000000000002'::uuid, 'cliente-b@test.local', 'Cliente B'),
  ('10000000-0000-4000-8000-000000000003'::uuid, 'ventas@test.local', 'Ventas'),
  ('10000000-0000-4000-8000-000000000004'::uuid, 'lab@test.local', 'Lab'),
  ('10000000-0000-4000-8000-000000000005'::uuid, 'admin@test.local', 'Admin'),
  ('10000000-0000-4000-8000-000000000006'::uuid, 'owner@test.local', 'Owner')
) as people (id, email, name);

-- Para probar "último owner", los owners que ya existan en la base local pasan a admin dentro de la transacción.
alter table public.profiles disable trigger profiles_guard;
update public.profiles set role = 'admin' where role = 'owner';
alter table public.profiles enable trigger profiles_guard;

update public.profiles set role = 'ventas' where id = '10000000-0000-4000-8000-000000000003';
update public.profiles set role = 'lab' where id = '10000000-0000-4000-8000-000000000004';
update public.profiles set role = 'admin' where id = '10000000-0000-4000-8000-000000000005';
update public.profiles set role = 'owner' where id = '10000000-0000-4000-8000-000000000006';

insert into public.addresses (profile_id, street, ext_number, neighborhood, city, state, zip)
values ('10000000-0000-4000-8000-000000000002', 'Reforma', '10', 'Centro', 'CDMX', 'CDMX', '06000');

select is(
  (select role::text from public.profiles where id = '10000000-0000-4000-8000-000000000001'),
  'cliente',
  'El trigger crea el perfil con rol cliente'
);

select is(
  (public.custom_access_token_hook(jsonb_build_object(
    'user_id', '10000000-0000-4000-8000-000000000004',
    'claims', jsonb_build_object('sub', '10000000-0000-4000-8000-000000000004')
  )) -> 'claims' ->> 'user_role'),
  'lab',
  'El hook agrega user_role al JWT'
);

create function pg_temp.login(uid uuid, user_role text) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', uid, 'role', 'authenticated', 'user_role', user_role, 'aal', 'aal1')::text, true);
$$;

-- anon
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is((select count(*)::int from public.profiles), 0, 'anon no ve perfiles');
select is((select count(*)::int from public.addresses), 0, 'anon no ve direcciones');
select is((select count(*)::int from public.audit_log), 0, 'anon no ve la bitácora');
reset role;

-- cliente A
select pg_temp.login('10000000-0000-4000-8000-000000000001', 'cliente');
set local role authenticated;
select is((select count(*)::int from public.profiles), 1, 'cliente solo ve su propio perfil');
select is((select count(*)::int from public.addresses), 0, 'cliente no ve direcciones ajenas');
select is((select count(*)::int from public.audit_log), 0, 'cliente no ve la bitácora');
select lives_ok(
  $$insert into public.addresses (profile_id, street, ext_number, neighborhood, city, state, zip)
    values ('10000000-0000-4000-8000-000000000001', 'Juárez', '5', 'Centro', 'Guadalajara', 'Jalisco', '44100')$$,
  'cliente agrega una dirección propia'
);
select throws_ok(
  $$insert into public.addresses (profile_id, street, ext_number, neighborhood, city, state, zip)
    values ('10000000-0000-4000-8000-000000000002', 'X', '1', 'Y', 'Z', 'W', '01000')$$,
  '42501', null,
  'cliente no agrega direcciones a otra cuenta'
);
update public.profiles set full_name = 'Hackeado' where id = '10000000-0000-4000-8000-000000000002';
select throws_ok(
  $$update public.profiles set role = 'owner' where id = '10000000-0000-4000-8000-000000000001'$$,
  'P0001', 'No puedes cambiar tu propio rol. Pide a otro owner o admin que lo haga.',
  'cliente no puede subirse de rol'
);
update public.profiles set full_name = 'Cliente A editado' where id = '10000000-0000-4000-8000-000000000001';
delete from public.addresses where profile_id = '10000000-0000-4000-8000-000000000002';
reset role;

select is(
  (select full_name from public.profiles where id = '10000000-0000-4000-8000-000000000002'),
  'Cliente B',
  'cliente no edita perfiles ajenos'
);
select is(
  (select role::text || '|' || full_name from public.profiles where id = '10000000-0000-4000-8000-000000000001'),
  'cliente|Cliente A editado',
  'cliente edita su nombre y conserva su rol'
);
select is(
  (select count(*)::int from public.addresses where profile_id = '10000000-0000-4000-8000-000000000002'),
  1,
  'cliente no borra direcciones ajenas'
);

-- ventas y lab: ven perfiles (equipo), no editan otros ni leen la bitácora
select pg_temp.login('10000000-0000-4000-8000-000000000003', 'ventas');
set local role authenticated;
select ok((select count(*) from public.profiles) >= 6, 'ventas ve todos los perfiles');
select is((select count(*)::int from public.audit_log), 0, 'ventas no ve la bitácora');
update public.profiles set role = 'admin' where id = '10000000-0000-4000-8000-000000000001';
reset role;
select is(
  (select role::text from public.profiles where id = '10000000-0000-4000-8000-000000000001'),
  'cliente',
  'ventas no cambia roles'
);

select pg_temp.login('10000000-0000-4000-8000-000000000004', 'lab');
set local role authenticated;
select ok((select count(*) from public.addresses) >= 1, 'lab ve direcciones (equipo)');
select is((select count(*)::int from public.audit_log), 0, 'lab no ve la bitácora');
update public.addresses set street = 'Cambiada';
reset role;
select is(
  (select count(*)::int from public.addresses where street = 'Cambiada'),
  0,
  'lab no edita direcciones de clientes'
);

-- admin: cambia roles, no puede dar owner, no cambia el suyo
select pg_temp.login('10000000-0000-4000-8000-000000000005', 'admin');
set local role authenticated;
select lives_ok(
  $$update public.profiles set role = 'lab' where id = '10000000-0000-4000-8000-000000000001'$$,
  'admin cambia el rol de otra persona'
);
select throws_ok(
  $$update public.profiles set role = 'owner' where id = '10000000-0000-4000-8000-000000000003'$$,
  'P0001', 'Solo un owner puede asignar el rol owner.',
  'admin no puede asignar owner'
);
select throws_ok(
  $$update public.profiles set role = 'ventas' where id = '10000000-0000-4000-8000-000000000005'$$,
  'P0001', 'No puedes cambiar tu propio rol. Pide a otro owner o admin que lo haga.',
  'nadie cambia su propio rol'
);
select throws_ok(
  $$update public.profiles set role = 'admin' where id = '10000000-0000-4000-8000-000000000006'$$,
  'P0001', 'No se puede quitar el rol al último owner. Asigna otro owner primero.',
  'no se quita el rol al último owner'
);
select throws_ok(
  $$update public.profiles set is_active = false where id = '10000000-0000-4000-8000-000000000006'$$,
  'P0001', 'No se puede desactivar al último owner.',
  'no se desactiva al último owner'
);
select ok((select count(*) from public.audit_log) >= 1, 'admin ve la bitácora');
reset role;

select is(
  (select diff -> 'role' from public.audit_log
   where entity = 'profiles' and entity_id = '10000000-0000-4000-8000-000000000001' and action = 'role_change'
   order by id desc limit 1),
  '["cliente", "lab"]'::jsonb,
  'el cambio de rol queda en audit_log con antes y después'
);

-- owner: asigna otro owner; ya con dos, se puede degradar a uno
select pg_temp.login('10000000-0000-4000-8000-000000000006', 'owner');
set local role authenticated;
select lives_ok(
  $$update public.profiles set role = 'owner' where id = '10000000-0000-4000-8000-000000000005'$$,
  'owner asigna el rol owner'
);
reset role;
select pg_temp.login('10000000-0000-4000-8000-000000000005', 'owner');
set local role authenticated;
select lives_ok(
  $$update public.profiles set role = 'admin' where id = '10000000-0000-4000-8000-000000000006'$$,
  'con dos owners, uno puede quitarle el rol al otro'
);
reset role;

-- Funciones de servicio: solo la service role
select ok(
  not has_function_privilege('authenticated', 'public.anonymize_account(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.anonymize_account(uuid)', 'execute'),
  'anonymize_account no se ejecuta desde el navegador'
);
select ok(
  not has_function_privilege('authenticated', 'public.force_sign_out(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'public.rate_limit_take(text, integer, integer, integer)', 'execute')
  and not has_function_privilege('authenticated', 'public.user_activity(uuid)', 'execute'),
  'force_sign_out, rate_limit_take y user_activity son solo del servidor'
);

-- Borrar cuenta: anonimiza perfil y borra direcciones
select public.anonymize_account('10000000-0000-4000-8000-000000000002');
select is(
  (select coalesce(email, '') || '|' || full_name || '|' || is_active::text
   from public.profiles where id = '10000000-0000-4000-8000-000000000002')
  || '|' || (select count(*) from public.addresses where profile_id = '10000000-0000-4000-8000-000000000002')::text,
  '|Cuenta borrada|false|0',
  'anonymize_account borra datos de contacto y direcciones'
);

select * from finish();
rollback;
