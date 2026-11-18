-- Lab (§4.4, §8, §10): cola de jobs del worker, perfiles y resultados de rebanado,
-- borradores de edición e hilos del asistente de IA.

create type public.job_type as enum (
  'analyze_mesh', 'generate_parametric', 'apply_edit', 'slice', 'render', 'image_to_3d', 'order_finalize'
);
create type public.job_status as enum ('queued', 'running', 'done', 'failed', 'canceled');

create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  type public.job_type not null,
  status public.job_status not null default 'queued',
  payload jsonb not null default '{}'::jsonb,
  result jsonb,
  error text,
  progress integer not null default 0 check (progress between 0 and 100),
  message text not null default '',
  attempts integer not null default 0,
  max_attempts integer not null default 3 check (max_attempts between 1 and 10),
  priority integer not null default 0,
  timeout_seconds integer not null default 600 check (timeout_seconds between 10 and 7200),
  run_after timestamptz not null default now(),
  locked_by text,
  locked_at timestamptz,
  heartbeat_at timestamptz,
  model_id uuid references public.models (id),
  model_version_id uuid references public.model_versions (id),
  order_item_id uuid,
  created_by uuid references public.profiles (id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  finished_at timestamptz
);

create index jobs_claim_idx on public.jobs (status, priority desc, run_after, created_at);
create index jobs_model_idx on public.jobs (model_id, created_at desc);

create trigger jobs_updated_at before update on public.jobs
for each row execute function public.set_updated_at();

-- Perfiles de OrcaSlicer versionados como JSON completos (§8.8).
create table public.print_profiles (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  printer text not null default 'Bambu Lab P2S',
  nozzle_mm numeric(3, 2) not null default 0.40,
  layer_height_mm numeric(4, 2) not null default 0.20,
  machine jsonb not null default '{}'::jsonb,
  process jsonb not null default '{}'::jsonb,
  filament jsonb not null default '{}'::jsonb,
  slicer_version text not null default '',
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index print_profiles_one_default on public.print_profiles (is_default) where is_default;

create trigger print_profiles_updated_at before update on public.print_profiles
for each row execute function public.set_updated_at();

-- Borradores del Lab: la IA y el formulario editan aquí; una persona los acepta como versión (§8.5).
create table public.model_drafts (
  id uuid primary key default gen_random_uuid(),
  model_id uuid not null references public.models (id),
  base_version_id uuid not null references public.model_versions (id),
  params jsonb not null default '{}'::jsonb,
  operations jsonb not null default '[]'::jsonb,
  output_3mf_path text,
  preview_glb_path text,
  render_png_path text,
  bbox_mm jsonb,
  is_manifold boolean,
  warnings jsonb not null default '[]'::jsonb,
  status text not null default 'pending' check (status in ('pending', 'ready', 'failed', 'accepted', 'discarded')),
  job_id uuid references public.jobs (id),
  accepted_version_id uuid references public.model_versions (id),
  created_by uuid references public.profiles (id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger model_drafts_updated_at before update on public.model_drafts
for each row execute function public.set_updated_at();

-- Resultado de rebanar (§8.7): caché por versión o borrador + perfil + asignación + parámetros.
create table public.slice_results (
  id uuid primary key default gen_random_uuid(),
  model_version_id uuid references public.model_versions (id),
  draft_id uuid references public.model_drafts (id),
  profile_id uuid not null references public.print_profiles (id),
  filament_map jsonb not null default '{}'::jsonb,
  params_hash text not null default '',
  cache_key text not null unique,
  grams_by_slot jsonb not null default '{}'::jsonb,
  model_grams numeric(10, 2) not null default 0,
  purge_grams numeric(10, 2) not null default 0,
  total_grams numeric(10, 2) not null default 0,
  print_seconds integer not null default 0,
  plates integer not null default 1,
  color_changes integer not null default 0,
  source text not null default 'orcaslicer' check (source in ('orcaslicer', 'estimate', 'manual')),
  raw jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  check (model_version_id is not null or draft_id is not null)
);

create index slice_results_version_idx on public.slice_results (model_version_id, created_at desc);

alter table public.variants
  add constraint variants_slice_result_fk foreign key (slice_result_id) references public.slice_results (id);

-- Asistente del Lab (§8.6).
create table public.lab_threads (
  id uuid primary key default gen_random_uuid(),
  model_id uuid not null references public.models (id),
  title text not null default '',
  provider text not null default '',
  model_name text not null default '',
  created_by uuid references public.profiles (id) default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.lab_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.lab_threads (id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'tool', 'system')),
  content jsonb not null default '[]'::jsonb,
  draft_id uuid references public.model_drafts (id),
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  cost_usd numeric(10, 6) not null default 0,
  created_at timestamptz not null default now()
);

create index lab_messages_thread_idx on public.lab_messages (thread_id, created_at);

-- Funciones del worker. Solo el service role las ejecuta.
create or replace function public.claim_job(worker_id text, job_types public.job_type[] default null)
returns setof public.jobs
language plpgsql
security definer
set search_path = ''
as $$
declare
  picked uuid;
begin
  select j.id into picked
  from public.jobs j
  where (job_types is null or j.type = any (job_types))
    and j.attempts < j.max_attempts
    and (
      (j.status = 'queued' and j.run_after <= now())
      or (j.status = 'running'
          and coalesce(j.heartbeat_at, j.locked_at) < now() - make_interval(secs => greatest(j.timeout_seconds / 4, 60)))
    )
  order by j.priority desc, j.run_after, j.created_at
  for update skip locked
  limit 1;

  if picked is null then
    return;
  end if;

  return query
  update public.jobs
  set status = 'running',
      attempts = attempts + 1,
      locked_by = worker_id,
      locked_at = now(),
      heartbeat_at = now(),
      progress = 0,
      error = null
  where id = picked
  returning *;
end;
$$;

create or replace function public.heartbeat_job(job_id uuid, worker_id text, job_progress integer default null, job_message text default null)
returns boolean
language sql
security definer
set search_path = ''
as $$
  update public.jobs
  set heartbeat_at = now(),
      progress = coalesce(job_progress, progress),
      message = coalesce(job_message, message)
  where id = job_id and locked_by = worker_id and status = 'running'
  returning true
$$;

create or replace function public.complete_job(job_id uuid, worker_id text, job_result jsonb)
returns boolean
language sql
security definer
set search_path = ''
as $$
  update public.jobs
  set status = 'done', result = job_result, progress = 100, finished_at = now(), message = 'Listo.'
  where id = job_id and locked_by = worker_id and status = 'running'
  returning true
$$;

create or replace function public.fail_job(job_id uuid, worker_id text, job_error text, retryable boolean default true)
returns public.job_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  next_status public.job_status;
begin
  update public.jobs
  set status = case when retryable and attempts < max_attempts then 'queued'::public.job_status else 'failed'::public.job_status end,
      error = job_error,
      message = job_error,
      run_after = now() + make_interval(secs => 15 * power(2, attempts)::integer),
      finished_at = case when retryable and attempts < max_attempts then null else now() end,
      locked_by = null
  where id = job_id and locked_by = worker_id
  returning status into next_status;
  return next_status;
end;
$$;

revoke execute on function public.claim_job(text, public.job_type[]) from public, anon, authenticated;
revoke execute on function public.heartbeat_job(uuid, text, integer, text) from public, anon, authenticated;
revoke execute on function public.complete_job(uuid, text, jsonb) from public, anon, authenticated;
revoke execute on function public.fail_job(uuid, text, text, boolean) from public, anon, authenticated;
grant execute on function public.claim_job(text, public.job_type[]) to service_role;
grant execute on function public.heartbeat_job(uuid, text, integer, text) to service_role;
grant execute on function public.complete_job(uuid, text, jsonb) to service_role;
grant execute on function public.fail_job(uuid, text, text, boolean) to service_role;

-- RLS
alter table public.jobs enable row level security;
alter table public.print_profiles enable row level security;
alter table public.model_drafts enable row level security;
alter table public.slice_results enable row level security;
alter table public.lab_threads enable row level security;
alter table public.lab_messages enable row level security;

create policy "jobs: el equipo los ve" on public.jobs for select to authenticated using (public.is_staff());
create policy "jobs: el equipo encola" on public.jobs for insert to authenticated
with check (public.is_staff() and status = 'queued' and attempts = 0);
create policy "jobs: lab cancela" on public.jobs for update to authenticated
using (public.has_role(array['owner', 'admin', 'lab']::public.user_role[]))
with check (status in ('queued', 'canceled'));

create policy "print_profiles: el equipo los ve" on public.print_profiles for select to authenticated using (public.is_staff());
create policy "print_profiles: owner y admin editan" on public.print_profiles for all to authenticated
using (public.has_role(array['owner', 'admin']::public.user_role[]))
with check (public.has_role(array['owner', 'admin']::public.user_role[]));

create policy "model_drafts: lab los ve" on public.model_drafts for select to authenticated
using (public.has_role(array['owner', 'admin', 'lab']::public.user_role[]));
create policy "model_drafts: lab los edita" on public.model_drafts for all to authenticated
using (public.has_role(array['owner', 'admin', 'lab']::public.user_role[]))
with check (public.has_role(array['owner', 'admin', 'lab']::public.user_role[]));

-- Ventas no ve costos internos (F2, criterio 3): gramos y tiempo solo para owner, admin y lab.
create policy "slice_results: lab y dirección los ven" on public.slice_results for select to authenticated
using (public.has_role(array['owner', 'admin', 'lab']::public.user_role[]));

create policy "lab_threads: lab los usa" on public.lab_threads for all to authenticated
using (public.has_role(array['owner', 'admin', 'lab']::public.user_role[]))
with check (public.has_role(array['owner', 'admin', 'lab']::public.user_role[]));
create policy "lab_messages: lab los usa" on public.lab_messages for all to authenticated
using (public.has_role(array['owner', 'admin', 'lab']::public.user_role[]))
with check (public.has_role(array['owner', 'admin', 'lab']::public.user_role[]));

grant select, insert, update on public.jobs to authenticated;
grant select, insert, update, delete on public.print_profiles to authenticated;
grant select, insert, update on public.model_drafts to authenticated;
grant select on public.slice_results to authenticated;
grant select, insert, update, delete on public.lab_threads, public.lab_messages to authenticated;

-- Los modelos y versiones nuevos los crea el Lab; las versiones nunca se editan.
create policy "model_versions: lab corrige el análisis" on public.model_versions for update to authenticated
using (public.has_role(array['owner', 'admin', 'lab']::public.user_role[]))
with check (public.has_role(array['owner', 'admin', 'lab']::public.user_role[]));
grant update (bbox_mm, volume_mm3, triangle_count, is_manifold, preview_glb_path, render_png_path, output_3mf_path)
  on public.model_versions to authenticated;

alter publication supabase_realtime add table public.jobs, public.model_drafts;

-- Perfil por defecto. Los JSON completos se exportan de Bambu Studio y se cargan en el worker (§8.8).
insert into public.print_profiles (name, is_default, slicer_version)
values ('P2S 0.4 mm · 0.20 mm Standard · PLA', true, 'OrcaSlicer 2.3');
