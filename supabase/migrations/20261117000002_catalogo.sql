-- F2: catálogo, contenido de la landing, settings y la parte de modelos que el catálogo
-- necesita para el bloqueo de licencias (spec §4.2, §4.4, §5.4, §7.2).

create type public.product_status as enum ('draft', 'active', 'archived');
create type public.fulfillment_kind as enum ('stock', 'made_to_order', 'both');
create type public.image_kind as enum ('photo', 'render', 'timelapse');
create type public.model_source as enum ('parametric', 'mesh_3mf', 'mesh_stl', 'step', 'ai_generated');
create type public.model_license as enum ('own', 'cc0', 'cc_by', 'commercial_purchased', 'nc', 'unknown');

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  sort integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.collections (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description text not null default '',
  hero_image text,
  starts_at timestamptz,
  ends_at timestamptz,
  priority integer not null default 0,
  is_visible boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);

create table public.models (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  source_type public.model_source not null,
  license public.model_license not null default 'unknown',
  license_name text,
  license_url text,
  author text,
  attribution_text text,
  source_url text,
  thumbnail_url text,
  -- Personajes, marcas o logos de terceros: no se venden aunque la licencia del archivo lo permita.
  has_third_party_ip boolean not null default false,
  tags text[] not null default '{}',
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.model_versions (
  id uuid primary key default gen_random_uuid(),
  model_id uuid not null references public.models (id),
  version integer not null,
  parent_version_id uuid references public.model_versions (id),
  manifest jsonb not null default '{}'::jsonb,
  source_path text,
  output_3mf_path text,
  preview_glb_path text,
  render_png_path text,
  bbox_mm jsonb,
  volume_mm3 numeric(14, 2),
  triangle_count integer,
  is_manifold boolean,
  created_by uuid references public.profiles (id),
  change_summary text not null default '',
  created_at timestamptz not null default now(),
  unique (model_id, version)
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description_md text not null default '',
  category_id uuid references public.categories (id),
  status public.product_status not null default 'draft',
  is_visible_in_store boolean not null default false,
  is_featured boolean not null default false,
  featured_sort integer not null default 0,
  seo_title text,
  seo_description text,
  fulfillment public.fulfillment_kind not null default 'made_to_order',
  lead_time_days integer not null default 2 check (lead_time_days between 0 and 60),
  materials text not null default '',
  care text not null default '',
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index products_store_idx on public.products (status, is_visible_in_store, is_featured, featured_sort);

create table public.product_collections (
  product_id uuid not null references public.products (id) on delete cascade,
  collection_id uuid not null references public.collections (id) on delete cascade,
  sort integer not null default 0,
  primary key (product_id, collection_id)
);

create table public.variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id),
  sku text not null unique,
  name text not null,
  price_cents integer not null check (price_cents >= 0),
  compare_at_cents integer check (compare_at_cents is null or compare_at_cents >= 0),
  model_version_id uuid references public.model_versions (id),
  default_params jsonb not null default '{}'::jsonb,
  customizable boolean not null default false,
  slice_result_id uuid,
  is_active boolean not null default true,
  sort integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index variants_product_idx on public.variants (product_id);

create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  variant_id uuid references public.variants (id) on delete set null,
  storage_path text not null,
  alt text not null check (length(trim(alt)) > 0),
  sort integer not null default 0,
  kind public.image_kind not null default 'photo',
  created_at timestamptz not null default now()
);

create index product_images_product_idx on public.product_images (product_id, sort);

create table public.settings (
  key text primary key,
  value jsonb not null,
  updated_by uuid references public.profiles (id),
  updated_at timestamptz not null default now()
);

-- Un bloque por sección de la home (§5.2). Se edita el borrador y se publica.
create table public.site_content (
  section text primary key,
  sort integer not null default 0,
  is_visible boolean not null default true,
  draft jsonb not null default '{}'::jsonb,
  published jsonb not null default '{}'::jsonb,
  published_at timestamptz,
  updated_by uuid references public.profiles (id),
  updated_at timestamptz not null default now()
);

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  contact text not null check (length(trim(contact)) between 3 and 200),
  description text not null check (length(trim(description)) between 5 and 4000),
  attachment_path text,
  status text not null default 'new' check (status in ('new', 'quoted', 'won', 'lost')),
  created_at timestamptz not null default now()
);

do $$
declare
  t text;
begin
  foreach t in array array['categories', 'collections', 'models', 'products', 'variants'] loop
    execute format(
      'create trigger %I before update on public.%I for each row execute function public.set_updated_at()',
      t || '_updated_at', t
    );
  end loop;
end;
$$;

-- Bloqueo de licencias (§7.2): devuelve el motivo o null si se puede publicar.
create or replace function public.product_publish_block(target uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when m.has_third_party_ip then
      format('El modelo «%s» usa un personaje, marca o logo de terceros. No se vende sin permiso del dueño.', m.name)
    when m.license in ('nc', 'unknown') then
      format(
        'El modelo «%s» tiene licencia %s. Registra una licencia comercial comprada al autor para poder publicarlo.',
        m.name,
        coalesce(m.license_name, m.license::text)
      )
  end
  from public.variants v
  join public.model_versions mv on mv.id = v.model_version_id
  join public.models m on m.id = mv.model_id
  where v.product_id = target
    and v.is_active
    and (m.has_third_party_ip or m.license in ('nc', 'unknown'))
  limit 1
$$;

create or replace function public.guard_product_publish()
returns trigger
language plpgsql
as $$
declare
  reason text;
begin
  if new.status = 'active' or new.is_visible_in_store then
    reason := public.product_publish_block(new.id);
    if reason is not null then
      raise exception '%', reason using errcode = 'P0001';
    end if;
  end if;

  if tg_op = 'UPDATE' and (new.status is distinct from old.status) then
    insert into public.audit_log (actor_id, action, entity, entity_id, diff)
    values (auth.uid(), 'status_change', 'products', new.id::text,
      jsonb_build_object('status', jsonb_build_array(old.status, new.status)));
  end if;
  return new;
end;
$$;

create trigger products_publish_guard before insert or update on public.products
for each row execute function public.guard_product_publish();

create or replace function public.guard_variant_link()
returns trigger
language plpgsql
as $$
declare
  reason text;
begin
  if exists (
    select 1 from public.products p
    where p.id = new.product_id and (p.status = 'active' or p.is_visible_in_store)
  ) then
    reason := public.product_publish_block(new.product_id);
    if reason is not null then
      raise exception '%', reason using errcode = 'P0001';
    end if;
  end if;

  if tg_op = 'UPDATE' and new.price_cents is distinct from old.price_cents then
    insert into public.audit_log (actor_id, action, entity, entity_id, diff)
    values (auth.uid(), 'price_change', 'variants', new.id::text,
      jsonb_build_object('price_cents', jsonb_build_array(old.price_cents, new.price_cents)));
  end if;
  return new;
end;
$$;

create trigger variants_link_guard after insert or update on public.variants
for each row execute function public.guard_variant_link();

-- Vista pública de lo que la tienda puede mostrar.
create or replace function public.is_product_public(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.products p
    where p.id = target and p.status = 'active' and p.is_visible_in_store and p.archived_at is null
  )
$$;

-- RLS
alter table public.categories enable row level security;
alter table public.collections enable row level security;
alter table public.models enable row level security;
alter table public.model_versions enable row level security;
alter table public.products enable row level security;
alter table public.product_collections enable row level security;
alter table public.variants enable row level security;
alter table public.product_images enable row level security;
alter table public.settings enable row level security;
alter table public.site_content enable row level security;
alter table public.leads enable row level security;

create policy "categories: lectura pública" on public.categories for select to anon, authenticated using (true);
create policy "categories: catálogo edita" on public.categories for all to authenticated
using (public.has_role(array['owner', 'admin', 'ventas']::public.user_role[]))
with check (public.has_role(array['owner', 'admin', 'ventas']::public.user_role[]));

create policy "collections: lectura pública de visibles" on public.collections for select to anon, authenticated
using (is_visible or public.is_staff());
create policy "collections: catálogo edita" on public.collections for all to authenticated
using (public.has_role(array['owner', 'admin', 'ventas']::public.user_role[]))
with check (public.has_role(array['owner', 'admin', 'ventas']::public.user_role[]));

create policy "products: lectura pública de activos" on public.products for select to anon, authenticated
using ((status = 'active' and is_visible_in_store and archived_at is null) or public.is_staff());
create policy "products: catálogo edita" on public.products for all to authenticated
using (public.has_role(array['owner', 'admin', 'ventas']::public.user_role[]))
with check (public.has_role(array['owner', 'admin', 'ventas']::public.user_role[]));

create policy "product_collections: lectura pública" on public.product_collections for select to anon, authenticated
using (public.is_product_public(product_id) or public.is_staff());
create policy "product_collections: catálogo edita" on public.product_collections for all to authenticated
using (public.has_role(array['owner', 'admin', 'ventas']::public.user_role[]))
with check (public.has_role(array['owner', 'admin', 'ventas']::public.user_role[]));

create policy "variants: lectura pública de activas" on public.variants for select to anon, authenticated
using ((is_active and public.is_product_public(product_id)) or public.is_staff());
create policy "variants: catálogo edita" on public.variants for all to authenticated
using (public.has_role(array['owner', 'admin', 'ventas']::public.user_role[]))
with check (public.has_role(array['owner', 'admin', 'ventas']::public.user_role[]));

create policy "product_images: lectura pública" on public.product_images for select to anon, authenticated
using (public.is_product_public(product_id) or public.is_staff());
create policy "product_images: catálogo edita" on public.product_images for all to authenticated
using (public.has_role(array['owner', 'admin', 'ventas']::public.user_role[]))
with check (public.has_role(array['owner', 'admin', 'ventas']::public.user_role[]));

create policy "models: el equipo los ve" on public.models for select to authenticated using (public.is_staff());
create policy "models: lab los edita" on public.models for all to authenticated
using (public.has_role(array['owner', 'admin', 'lab']::public.user_role[]))
with check (public.has_role(array['owner', 'admin', 'lab']::public.user_role[]));

create policy "model_versions: el equipo las ve" on public.model_versions for select to authenticated using (public.is_staff());
create policy "model_versions: lab las crea" on public.model_versions for insert to authenticated
with check (public.has_role(array['owner', 'admin', 'lab']::public.user_role[]));

create policy "settings: el equipo los lee" on public.settings for select to authenticated using (public.is_staff());
create policy "settings: owner y admin editan" on public.settings for all to authenticated
using (public.has_role(array['owner', 'admin']::public.user_role[]))
with check (public.has_role(array['owner', 'admin']::public.user_role[]));

create policy "site_content: lectura pública" on public.site_content for select to anon, authenticated using (true);
create policy "site_content: contenido edita" on public.site_content for all to authenticated
using (public.has_role(array['owner', 'admin', 'ventas']::public.user_role[]))
with check (public.has_role(array['owner', 'admin', 'ventas']::public.user_role[]));

create policy "leads: cualquiera envía" on public.leads for insert to anon, authenticated with check (status = 'new');
create policy "leads: el equipo los ve" on public.leads for select to authenticated using (public.is_staff());
create policy "leads: ventas los atiende" on public.leads for update to authenticated
using (public.has_role(array['owner', 'admin', 'ventas']::public.user_role[]))
with check (public.has_role(array['owner', 'admin', 'ventas']::public.user_role[]));

-- El borrador de site_content no se expone a anon: la tienda lee solo `published`.
revoke select on public.site_content from anon;
grant select (section, sort, is_visible, published, published_at) on public.site_content to anon;

grant select on public.categories, public.collections, public.products, public.product_collections,
  public.variants, public.product_images to anon, authenticated;
grant select, insert, update, delete on public.categories, public.collections, public.products,
  public.product_collections, public.variants, public.product_images, public.models, public.settings,
  public.site_content to authenticated;
grant select, insert on public.model_versions to authenticated;
grant select on public.models, public.site_content to authenticated;
grant insert on public.leads to anon, authenticated;
grant select, update on public.leads to authenticated;

-- Storage (§4.2): fotos públicas y modelos privados.
insert into storage.buckets (id, name, public, file_size_limit)
values ('store-media', 'store-media', true, 10485760),
       ('models', 'models', false, 209715200),
       ('leads', 'leads', false, 52428800)
on conflict (id) do nothing;

create policy "store-media: lectura pública" on storage.objects for select to anon, authenticated
using (bucket_id = 'store-media');
create policy "store-media: catálogo sube" on storage.objects for insert to authenticated
with check (bucket_id = 'store-media' and public.has_role(array['owner', 'admin', 'ventas']::public.user_role[]));
create policy "store-media: catálogo borra" on storage.objects for delete to authenticated
using (bucket_id = 'store-media' and public.has_role(array['owner', 'admin', 'ventas']::public.user_role[]));
create policy "models: el equipo lee" on storage.objects for select to authenticated
using (bucket_id = 'models' and public.is_staff());
create policy "models: lab sube" on storage.objects for insert to authenticated
with check (bucket_id = 'models' and public.has_role(array['owner', 'admin', 'lab']::public.user_role[]));
create policy "leads: el equipo lee" on storage.objects for select to authenticated
using (bucket_id = 'leads' and public.is_staff());
