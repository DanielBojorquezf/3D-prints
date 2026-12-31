-- Tarifa de máquina $15.00/h (luz + uso de la impresora). Decisión 0011.
-- Solo se actualiza si la tarifa sigue en el valor de fábrica anterior ($10.00/h),
-- para no pisar una tarifa que el taller ya haya cambiado.

update public.settings
set
  value = value || jsonb_build_object(
    'machine_rate_cents_per_hour', 1500,
    'printer_power_watts', coalesce((value ->> 'printer_power_watts')::numeric, 150),
    'electricity_cents_per_kwh', coalesce((value ->> 'electricity_cents_per_kwh')::integer, 300),
    'machine_wear_cents_per_hour', 1455
  ),
  updated_at = now()
where key = 'pricing'
  and coalesce((value ->> 'machine_rate_cents_per_hour')::integer, 1000) = 1000;

-- El respaldo si falta settings.pricing pasa de $10/h a $15/h. El resto de la fórmula no cambia.
create or replace function public.estimate_unit_cost(p_variant_id uuid)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  pricing jsonb;
  sr public.slice_results;
  cost_per_g numeric;
begin
  select sr2.* into sr
  from public.variants v join public.slice_results sr2 on sr2.id = v.slice_result_id
  where v.id = p_variant_id;
  if not found then
    return null;
  end if;

  select value into pricing from public.settings where key = 'pricing';
  pricing := coalesce(pricing, '{}'::jsonb);
  select coalesce(avg(cost_per_kg_cents), 40000) / 1000.0 into cost_per_g
  from public.filaments where archived_at is null;

  return round(
    sr.total_grams * cost_per_g * (1 + coalesce((pricing ->> 'waste_pct')::numeric, 8) / 100)
    + (sr.print_seconds / 3600.0) * coalesce((pricing ->> 'machine_rate_cents_per_hour')::numeric, 1500)
    + coalesce((pricing ->> 'default_post_minutes')::numeric, 5) * coalesce((pricing ->> 'labor_rate_cents_per_min')::numeric, 300)
  )::integer;
end;
$$;

revoke execute on function public.estimate_unit_cost(uuid) from public, anon, authenticated;
grant execute on function public.estimate_unit_cost(uuid) to service_role;
