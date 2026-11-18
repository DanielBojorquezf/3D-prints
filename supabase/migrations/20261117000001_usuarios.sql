-- F1: usuarios, roles, direcciones y bitácora (spec §2, §4.1, §6).

create extension if not exists pgcrypto with schema extensions;

create type public.user_role as enum ('owner', 'admin', 'lab', 'ventas', 'cliente');

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text,
  phone text,
  role public.user_role not null default 'cliente',
  is_active boolean not null default true,
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_updated_at before update on public.profiles
for each row execute function public.set_updated_at();

create table public.addresses (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  label text not null default 'Casa',
  street text not null,
  ext_number text not null,
  int_number text,
  neighborhood text not null,
  city text not null,
  state text not null,
  zip text not null check (zip ~ '^[0-9]{5}$'),
  "references" text,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index addresses_profile_idx on public.addresses (profile_id);

create trigger addresses_updated_at before update on public.addresses
for each row execute function public.set_updated_at();

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  entity text not null,
  entity_id text,
  diff jsonb not null default '{}'::jsonb,
  ip inet,
  created_at timestamptz not null default now()
);

create index audit_log_entity_idx on public.audit_log (entity, entity_id);

-- Rol actual leído del JWT (lo pone el custom access token hook). Sin sesión: null.
create or replace function public.auth_role()
returns public.user_role
language sql
stable
as $$
  select nullif(auth.jwt() ->> 'user_role', '')::public.user_role
$$;

create or replace function public.is_staff()
returns boolean
language sql
stable
as $$
  select coalesce(public.auth_role() in ('owner', 'admin', 'lab', 'ventas'), false)
$$;

create or replace function public.has_role(roles public.user_role[])
returns boolean
language sql
stable
as $$
  select coalesce(public.auth_role() = any (roles), false)
$$;

-- Perfil automático al crear el usuario en auth.users.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce((new.raw_app_meta_data ->> 'invited_role')::public.user_role, 'cliente')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- Custom access token hook: agrega user_role y is_active al JWT.
create or replace function public.custom_access_token_hook(event jsonb)
returns jsonb
language plpgsql
stable
as $$
declare
  claims jsonb;
  profile_role public.user_role;
  profile_active boolean;
begin
  select role, is_active into profile_role, profile_active
  from public.profiles
  where id = (event ->> 'user_id')::uuid;

  claims := event -> 'claims';
  if profile_active is false then
    claims := jsonb_set(claims, '{user_role}', 'null');
  else
    claims := jsonb_set(claims, '{user_role}', to_jsonb(coalesce(profile_role, 'cliente')));
  end if;
  claims := jsonb_set(claims, '{is_active}', to_jsonb(coalesce(profile_active, true)));

  return jsonb_set(event, '{claims}', claims);
end;
$$;

grant usage on schema public to supabase_auth_admin;
grant execute on function public.custom_access_token_hook to supabase_auth_admin;
revoke execute on function public.custom_access_token_hook from authenticated, anon, public;
grant select on table public.profiles to supabase_auth_admin;

create policy "auth admin reads profiles for the token hook"
on public.profiles as permissive for select
to supabase_auth_admin
using (true);

-- Reglas del §6.2: no quitar al último owner y nadie cambia su propio rol.
create or replace function public.guard_profile_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role is distinct from old.role then
    if auth.uid() = old.id then
      raise exception 'No puedes cambiar tu propio rol. Pide a otro owner o admin que lo haga.';
    end if;
    if old.role = 'owner' and new.role <> 'owner'
       and (select count(*) from public.profiles where role = 'owner' and is_active) <= 1 then
      raise exception 'No se puede quitar el rol al último owner. Asigna otro owner primero.';
    end if;
    if new.role = 'owner' and coalesce(public.auth_role() <> 'owner', true) and auth.uid() is not null then
      raise exception 'Solo un owner puede asignar el rol owner.';
    end if;
  end if;

  if old.role = 'owner' and new.is_active is false and old.is_active
     and (select count(*) from public.profiles where role = 'owner' and is_active) <= 1 then
    raise exception 'No se puede desactivar al último owner.';
  end if;

  if new.role is distinct from old.role or new.is_active is distinct from old.is_active then
    insert into public.audit_log (actor_id, action, entity, entity_id, diff)
    values (
      auth.uid(),
      case when new.role is distinct from old.role then 'role_change' else 'status_change' end,
      'profiles',
      old.id::text,
      jsonb_build_object(
        'role', jsonb_build_array(old.role, new.role),
        'is_active', jsonb_build_array(old.is_active, new.is_active)
      )
    );
  end if;
  return new;
end;
$$;

create trigger profiles_guard before update on public.profiles
for each row execute function public.guard_profile_changes();

-- RLS
alter table public.profiles enable row level security;
alter table public.addresses enable row level security;
alter table public.audit_log enable row level security;

create policy "profiles: el usuario ve el suyo"
on public.profiles for select to authenticated
using (id = auth.uid());

create policy "profiles: el equipo ve todos"
on public.profiles for select to authenticated
using (public.is_staff());

create policy "profiles: el usuario edita su nombre y teléfono"
on public.profiles for update to authenticated
using (id = auth.uid())
with check (id = auth.uid());

create policy "profiles: owner y admin editan a todos"
on public.profiles for update to authenticated
using (public.has_role(array['owner', 'admin']::public.user_role[]))
with check (public.has_role(array['owner', 'admin']::public.user_role[]));

-- Un cliente no puede subirse de rol editando su propio perfil.
create or replace function public.guard_self_role()
returns trigger
language plpgsql
as $$
begin
  if auth.uid() = old.id and not public.has_role(array['owner', 'admin']::public.user_role[]) then
    new.role := old.role;
    new.is_active := old.is_active;
    new.email := old.email;
  end if;
  return new;
end;
$$;

create trigger profiles_self_role before update on public.profiles
for each row execute function public.guard_self_role();

create policy "addresses: el dueño las administra"
on public.addresses for all to authenticated
using (profile_id = auth.uid())
with check (profile_id = auth.uid());

create policy "addresses: el equipo las ve"
on public.addresses for select to authenticated
using (public.is_staff());

create policy "audit_log: owner y admin la leen"
on public.audit_log for select to authenticated
using (public.has_role(array['owner', 'admin']::public.user_role[]));

grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.addresses to authenticated;
grant select on public.audit_log to authenticated;
