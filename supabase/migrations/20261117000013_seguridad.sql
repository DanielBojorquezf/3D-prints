-- F1 + F13: rate limit, cierre de sesión forzado, eliminación de usuarios sin actividad y
-- anonimización de cuentas (spec §6.1, §6.2, §13; docs/decisiones/0003-rate-limit.md).

-- Token bucket por llave (por ejemplo "login:ip:1.2.3.4"). Solo el servidor lo usa con la service role.
create table public.rate_limits (
  key text primary key,
  tokens double precision not null,
  updated_at timestamptz not null default now()
);

alter table public.rate_limits enable row level security;
revoke all on public.rate_limits from anon, authenticated;

create or replace function public.rate_limit_take(
  p_key text,
  p_capacity integer,
  p_refill_seconds integer,
  p_cost integer default 1
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  available double precision;
  last_at timestamptz;
  per_second double precision := p_capacity::double precision / greatest(p_refill_seconds, 1);
begin
  insert into public.rate_limits (key, tokens, updated_at)
  values (p_key, p_capacity, clock_timestamp())
  on conflict (key) do nothing;

  select tokens, updated_at into available, last_at
  from public.rate_limits where key = p_key for update;

  available := least(p_capacity, available + extract(epoch from clock_timestamp() - last_at) * per_second);
  if available < p_cost then
    update public.rate_limits set tokens = available, updated_at = clock_timestamp() where key = p_key;
    return false;
  end if;

  update public.rate_limits set tokens = available - p_cost, updated_at = clock_timestamp() where key = p_key;
  return true;
end;
$$;

revoke execute on function public.rate_limit_take(text, integer, integer, integer) from public, anon, authenticated;
grant execute on function public.rate_limit_take(text, integer, integer, integer) to service_role;

-- Cierra todas las sesiones de un usuario: sus refresh tokens dejan de servir.
-- El access token vigente expira solo (jwt_expiry).
create or replace function public.force_sign_out(target uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  removed integer;
begin
  delete from auth.sessions where user_id = target;
  get diagnostics removed = row_count;
  return removed;
end;
$$;

revoke execute on function public.force_sign_out(uuid) from public, anon, authenticated;
grant execute on function public.force_sign_out(uuid) to service_role;

-- Actividad que impide borrar un usuario (§6.2): acciones en la bitácora, pedidos, versiones o jobs.
create or replace function public.user_activity(target uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  result jsonb := jsonb_build_object(
    'audit_log', (select count(*) from public.audit_log where actor_id = target),
    'model_versions', (select count(*) from public.model_versions where created_by = target)
  );
  owner_column text;
  total bigint;
begin
  if to_regclass('public.jobs') is not null then
    execute 'select count(*) from public.jobs where created_by = $1' into total using target;
    result := result || jsonb_build_object('jobs', total);
  end if;

  if to_regclass('public.orders') is not null then
    select column_name into owner_column
    from information_schema.columns
    where table_schema = 'public' and table_name = 'orders'
      and column_name in ('profile_id', 'customer_id', 'user_id')
    order by array_position(array['profile_id', 'customer_id', 'user_id'], column_name::text)
    limit 1;
    if owner_column is not null then
      execute format('select count(*) from public.orders where %I = $1', owner_column) into total using target;
      result := result || jsonb_build_object('orders', total);
    end if;
  end if;

  return result;
end;
$$;

revoke execute on function public.user_activity(uuid) from public, anon, authenticated;
grant execute on function public.user_activity(uuid) to service_role;

-- Borrar cuenta (§6.1): se anonimiza el perfil y los datos de contacto de sus pedidos; los pedidos se quedan.
create or replace function public.anonymize_account(target uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner_column text;
  col record;
begin
  if (select role from public.profiles where id = target) in ('owner', 'admin', 'lab', 'ventas') then
    raise exception 'Las cuentas del equipo no se borran desde Mi cuenta. Pide a un owner o admin que la desactive.';
  end if;

  update public.profiles
  set full_name = 'Cuenta borrada', phone = null, email = null, is_active = false
  where id = target;

  delete from public.addresses where profile_id = target;
  delete from public.notification_optins where profile_id = target;

  if to_regclass('public.orders') is not null then
    select column_name into owner_column
    from information_schema.columns
    where table_schema = 'public' and table_name = 'orders'
      and column_name in ('profile_id', 'customer_id', 'user_id')
    order by array_position(array['profile_id', 'customer_id', 'user_id'], column_name::text)
    limit 1;

    if owner_column is not null then
      for col in
        select column_name, data_type, is_nullable
        from information_schema.columns
        where table_schema = 'public' and table_name = 'orders'
          and (column_name ~ '(email|phone|name|address|contact|whatsapp)')
          and column_name not in ('id', 'number', 'order_number')
      loop
        begin
          execute format(
            'update public.orders set %I = %s where %I = $1',
            col.column_name,
            case
              when col.is_nullable = 'YES' then 'null'
              when col.data_type = 'jsonb' then '''{}''::jsonb'
              when col.column_name ~ 'email' then quote_literal('borrada-' || target || '@cuentas.invalid')
              else quote_literal('Anonimizado')
            end,
            owner_column
          ) using target;
        exception when others then
          raise notice 'No se anonimizó orders.%: %', col.column_name, sqlerrm;
        end;
      end loop;
    end if;
  end if;

  insert into public.audit_log (actor_id, action, entity, entity_id, diff)
  values (null, 'account_anonymized', 'profiles', target::text, '{}'::jsonb);
end;
$$;

revoke execute on function public.anonymize_account(uuid) from public, anon, authenticated;
grant execute on function public.anonymize_account(uuid) to service_role;
