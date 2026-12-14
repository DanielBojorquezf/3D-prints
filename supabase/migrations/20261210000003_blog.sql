-- Blog de la tienda: secciones (Impresiones, Datos y las que se agreguen) y notas.
-- El público lee solo notas publicadas de secciones visibles. Owner, admin y ventas las editan.

create table public.blog_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 60),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 80),
  description text not null default '' check (length(description) <= 300),
  sort integer not null default 0 check (sort between 0 and 100),
  is_visible boolean not null default true,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.blog_posts (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.blog_categories (id),
  title text not null check (length(trim(title)) between 2 and 140),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 80),
  excerpt text not null default '' check (length(excerpt) <= 300),
  body text not null default '' check (length(body) <= 20000),
  cover_path text,
  status text not null default 'draft' check (status in ('draft', 'published')),
  published_at timestamptz,
  author_id uuid references public.profiles (id) on delete set null,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index blog_posts_category_id_idx on public.blog_posts (category_id);
create index blog_posts_published_idx on public.blog_posts (published_at desc)
  where status = 'published' and archived_at is null;

create trigger blog_categories_updated_at
  before update on public.blog_categories
  for each row execute function public.set_updated_at();

create trigger blog_posts_updated_at
  before update on public.blog_posts
  for each row execute function public.set_updated_at();

alter table public.blog_categories enable row level security;
alter table public.blog_posts enable row level security;

create policy "blog_categories: lectura pública de visibles"
  on public.blog_categories for select
  to anon, authenticated
  using ((is_visible and archived_at is null) or public.is_staff());

create policy "blog_categories: catálogo edita"
  on public.blog_categories for all
  to authenticated
  using (public.has_role(array['owner', 'admin', 'ventas']::public.user_role[]))
  with check (public.has_role(array['owner', 'admin', 'ventas']::public.user_role[]));

create policy "blog_posts: lectura pública de publicadas"
  on public.blog_posts for select
  to anon, authenticated
  using (
    public.is_staff()
    or (
      status = 'published'
      and archived_at is null
      and exists (
        select 1 from public.blog_categories as category
        where category.id = blog_posts.category_id
          and category.is_visible
          and category.archived_at is null
      )
    )
  );

create policy "blog_posts: catálogo edita"
  on public.blog_posts for all
  to authenticated
  using (public.has_role(array['owner', 'admin', 'ventas']::public.user_role[]))
  with check (public.has_role(array['owner', 'admin', 'ventas']::public.user_role[]));

revoke all on table public.blog_categories, public.blog_posts from anon, authenticated;
grant select on table public.blog_categories, public.blog_posts to anon, authenticated;
grant insert, update, delete on table public.blog_categories, public.blog_posts to authenticated;

insert into public.blog_categories (name, slug, description, sort)
values
  ('Impresiones', 'impresiones', 'Piezas que salieron del taller y lo que se aprendió al imprimirlas.', 20),
  ('Datos', 'datos', 'Materiales, tiempos y números para elegir con criterio.', 10)
on conflict (slug) do nothing;
