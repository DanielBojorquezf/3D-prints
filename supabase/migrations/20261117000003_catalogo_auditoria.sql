-- Los triggers del catálogo escriben en audit_log, que el equipo solo puede leer.
-- Corren como definer para que el registro no dependa de los permisos de quien edita.

alter function public.guard_product_publish() security definer set search_path = '';
alter function public.guard_variant_link() security definer set search_path = '';

revoke execute on function public.guard_product_publish() from public, anon, authenticated;
revoke execute on function public.guard_variant_link() from public, anon, authenticated;

-- Cambios de licencia de un modelo quedan en la bitácora: son los que destraban la publicación.
create or replace function public.audit_model_license()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.license is distinct from old.license
     or new.has_third_party_ip is distinct from old.has_third_party_ip then
    insert into public.audit_log (actor_id, action, entity, entity_id, diff)
    values (auth.uid(), 'license_change', 'models', new.id::text,
      jsonb_build_object(
        'license', jsonb_build_array(old.license, new.license),
        'has_third_party_ip', jsonb_build_array(old.has_third_party_ip, new.has_third_party_ip),
        'license_url', jsonb_build_array(old.license_url, new.license_url)));
  end if;
  return new;
end;
$$;

revoke execute on function public.audit_model_license() from public, anon, authenticated;

create trigger models_license_audit after update on public.models
for each row execute function public.audit_model_license();
