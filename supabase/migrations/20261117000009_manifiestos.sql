-- F9: manifiestos (§8.3) de los modelos paramétricos propios, costo de licencia por unidad (§9.2)
-- y valores de fábrica de settings.pricing y settings.ai.
--
-- Los modelos se siembran en seed.sql, que corre después de las migraciones en `db reset`.
-- Por eso los manifiestos viven en una función: esta migración la llama para la base actual y
-- seed.sql la vuelve a llamar al final. Solo llena versiones con manifiesto vacío; nunca pisa uno editado.
-- `default_filament` usa «material-color» (pla-azul, petg-gris-oscuro); el Lab lo resuelve contra `filaments`.

alter table public.models
  add column license_cost_cents integer not null default 0 check (license_cost_cents >= 0);

comment on column public.models.license_cost_cents is
  'Costo de licencia por pieza vendida (centavos). Entra en el costo del §9.2.';

create or replace function public.apply_default_manifests()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  changed integer;
begin
  with defaults (slug, manifest) as (
    values
    ('llavero-nombre', $json${
      "schema": 1, "kind": "parametric", "generator": "printlab.llavero_nombre", "units": "mm",
      "parts": [
        {"id": "base", "label": "Placa y aro", "default_filament": "pla-azul"},
        {"id": "texto", "label": "Texto", "default_filament": "pla-blanco"}
      ],
      "color_mode": "per_part",
      "params": {
        "nombre": {"type": "string", "label": "Nombre", "min_len": 1, "max_len": 12, "default": "Sofía", "charset": "letters_es_spaces", "customer_editable": true},
        "fuente": {"type": "enum", "label": "Fuente", "values": ["Archivo Black", "Pacifico"], "default": "Archivo Black"},
        "largo": {"type": "number", "label": "Largo", "min": 50, "max": 80, "step": 5, "default": 60, "unit": "mm"},
        "grosor": {"type": "number", "label": "Grosor de la placa", "min": 2, "max": 5, "step": 0.5, "default": 3, "unit": "mm"},
        "aro": {"type": "boolean", "label": "Aro para llavero", "default": true}
      },
      "text_zones": [{"id": "nombre", "part": "texto", "param": "nombre", "min_letter_height_mm": 6}],
      "constraints": {"max_colors": 2, "min_wall_mm": 1.2, "fits_build_volume": true}
    }$json$::jsonb),
    ('adorno-esfera', $json${
      "schema": 1, "kind": "parametric", "generator": "printlab.adorno_nombre", "units": "mm",
      "parts": [
        {"id": "base", "label": "Esfera", "default_filament": "pla-rojo"},
        {"id": "texto", "label": "Texto", "default_filament": "pla-blanco"}
      ],
      "color_mode": "per_part",
      "params": {
        "nombre": {"type": "string", "label": "Nombre", "min_len": 1, "max_len": 12, "default": "Mateo", "charset": "letters_es_spaces", "customer_editable": true},
        "fuente": {"type": "enum", "label": "Fuente", "values": ["Archivo Black", "Pacifico"], "default": "Archivo Black"},
        "diametro": {"type": "number", "label": "Diámetro", "min": 60, "max": 110, "step": 5, "default": 70, "unit": "mm"},
        "agujero_colgar": {"type": "boolean", "label": "Gancho para colgar", "default": true}
      },
      "text_zones": [{"id": "nombre", "part": "texto", "param": "nombre", "min_letter_height_mm": 6}],
      "constraints": {"max_colors": 2, "min_wall_mm": 1.2, "fits_build_volume": true}
    }$json$::jsonb),
    ('cortador-estrella', $json${
      "schema": 1, "kind": "parametric", "generator": "printlab.cortador_estrella", "units": "mm",
      "parts": [{"id": "cuerpo", "label": "Cortador", "default_filament": "pla-verde"}],
      "color_mode": "per_part",
      "params": {
        "tamano": {"type": "number", "label": "Tamaño", "min": 60, "max": 150, "step": 10, "default": 80, "unit": "mm"},
        "alto": {"type": "number", "label": "Alto del filo", "min": 10, "max": 25, "step": 1, "default": 15, "unit": "mm"},
        "filo": {"type": "number", "label": "Grosor del filo", "min": 0.6, "max": 1.2, "step": 0.1, "default": 0.8, "unit": "mm"}
      },
      "allowed_operations": ["set_params", "set_part_filament", "scale"],
      "constraints": {"max_colors": 1, "min_wall_mm": 0.6, "fits_build_volume": true}
    }$json$::jsonb),
    ('litofania-rect', $json${
      "schema": 1, "kind": "parametric", "generator": "printlab.litofania_rect", "units": "mm",
      "parts": [{"id": "panel", "label": "Panel", "default_filament": "pla-blanco"}],
      "color_mode": "per_part",
      "params": {
        "imagen": {"type": "image", "label": "Foto", "customer_editable": true},
        "ancho": {"type": "number", "label": "Ancho", "min": 50, "max": 200, "step": 5, "default": 100, "unit": "mm"},
        "alto": {"type": "number", "label": "Alto", "min": 50, "max": 200, "step": 5, "default": 150, "unit": "mm"},
        "grosor_max": {"type": "number", "label": "Grosor máximo", "min": 2, "max": 5, "step": 0.2, "default": 3.2, "unit": "mm"}
      },
      "allowed_operations": ["set_params", "scale"],
      "constraints": {"max_colors": 1, "min_wall_mm": 0.8, "fits_build_volume": true}
    }$json$::jsonb),
    ('maceta-geometrica', $json${
      "schema": 1, "kind": "parametric", "generator": "printlab.maceta_geometrica", "units": "mm",
      "parts": [
        {"id": "maceta", "label": "Maceta", "default_filament": "petg-gris-oscuro"},
        {"id": "plato", "label": "Plato", "default_filament": "petg-gris-oscuro"}
      ],
      "color_mode": "per_part",
      "params": {
        "alto": {"type": "number", "label": "Alto", "min": 60, "max": 160, "step": 10, "default": 90, "unit": "mm"},
        "caras": {"type": "number", "label": "Caras", "min": 5, "max": 12, "step": 1, "default": 6, "unit": "count"},
        "drenaje": {"type": "boolean", "label": "Orificio de drenaje", "default": true}
      },
      "allowed_operations": ["set_params", "set_part_filament", "scale"],
      "constraints": {"max_colors": 2, "min_wall_mm": 1.6, "fits_build_volume": true}
    }$json$::jsonb),
    ('letrero-puerta', $json${
      "schema": 1, "kind": "parametric", "generator": "printlab.letrero_puerta", "units": "mm",
      "parts": [
        {"id": "base", "label": "Letrero", "default_filament": "pla-blanco"},
        {"id": "texto", "label": "Texto", "default_filament": "pla-azul"}
      ],
      "color_mode": "per_part",
      "params": {
        "nombre": {"type": "string", "label": "Nombre", "min_len": 1, "max_len": 14, "default": "Valeria", "charset": "letters_es_spaces", "customer_editable": true},
        "fuente": {"type": "enum", "label": "Fuente", "values": ["Archivo Black", "Pacifico"], "default": "Pacifico", "customer_editable": true},
        "ancho": {"type": "number", "label": "Ancho", "min": 150, "max": 250, "step": 10, "default": 200, "unit": "mm"},
        "perforaciones": {"type": "boolean", "label": "Perforaciones para colgar", "default": true}
      },
      "text_zones": [{"id": "nombre", "part": "texto", "param": "nombre", "min_letter_height_mm": 8}],
      "constraints": {"max_colors": 2, "min_wall_mm": 1.2, "fits_build_volume": true}
    }$json$::jsonb),
    ('cortadores-navidad', $json${
      "schema": 1, "kind": "parametric", "generator": "printlab.cortadores_navidad", "units": "mm",
      "parts": [{"id": "cuerpo", "label": "Cortadores", "default_filament": "pla-rojo"}],
      "color_mode": "per_part",
      "params": {
        "tamano": {"type": "number", "label": "Tamaño", "min": 60, "max": 120, "step": 10, "default": 80, "unit": "mm"},
        "filo": {"type": "number", "label": "Grosor del filo", "min": 0.6, "max": 1.2, "step": 0.1, "default": 0.8, "unit": "mm"}
      },
      "allowed_operations": ["set_params", "set_part_filament", "scale"],
      "constraints": {"max_colors": 1, "min_wall_mm": 0.6, "fits_build_volume": true}
    }$json$::jsonb),
    ('soporte-celular', $json${
      "schema": 1, "kind": "parametric", "generator": "printlab.soporte_celular", "units": "mm",
      "parts": [{"id": "cuerpo", "label": "Soporte", "default_filament": "pla-negro"}],
      "color_mode": "per_part",
      "params": {
        "angulo": {"type": "number", "label": "Ángulo", "min": 50, "max": 80, "step": 5, "default": 65, "unit": "deg"},
        "grosor_celular": {"type": "number", "label": "Grosor del celular con funda", "min": 7, "max": 14, "step": 0.5, "default": 9, "unit": "mm"},
        "hueco_cable": {"type": "boolean", "label": "Hueco para el cable", "default": true}
      },
      "allowed_operations": ["set_params", "set_part_filament", "scale", "rotate", "place_on_face"],
      "constraints": {"max_colors": 1, "min_wall_mm": 1.6, "fits_build_volume": true}
    }$json$::jsonb)
  )
  update public.model_versions mv
  set manifest = d.manifest
  from defaults d
  join public.models m on m.slug = d.slug
  where mv.model_id = m.id
    and mv.version = 1
    and mv.manifest = '{}'::jsonb;
  get diagnostics changed = row_count;

  -- Los parámetros por defecto de las variantes siguen al manifiesto (`nombre`, no `text`).
  update public.variants v
  set default_params = jsonb_build_object('nombre', v.default_params ->> 'text')
  where v.default_params ? 'text';

  return changed;
end;
$$;

revoke execute on function public.apply_default_manifests() from public, anon, authenticated;

select public.apply_default_manifests();

-- Valores de fábrica (§9.1 y §8.6). El admin los edita en /admin/configuracion.
insert into public.settings (key, value) values
  ('pricing', '{
    "machine_rate_cents_per_hour": 1000, "labor_rate_cents_per_min": 300, "default_post_minutes": 5,
    "default_design_minutes": 0, "waste_pct": 8, "margin_pct": 120, "min_order_cents": 9900,
    "channels": {"web": 0, "whatsapp": 0, "marketplace": 0, "mercadolibre": 18, "presencial": 0},
    "rounding": "to_9", "cost_overrun_review_pct": 15, "default_filament_cost_per_kg_cents": 40000,
    "default_density_g_cm3": 1.24, "quote_fill_factor": 0.45, "quote_seconds_per_gram": 150, "quote_range_pct": 20
  }'::jsonb),
  ('ai', '{
    "provider": "xai",
    "providers": {
      "xai": {"model": "grok-4.7", "input_usd_per_mtok": 3, "output_usd_per_mtok": 15},
      "anthropic": {"model": "claude-sonnet-5-5", "input_usd_per_mtok": 3, "output_usd_per_mtok": 15},
      "openai": {"model": "gpt-6.1-sol", "input_usd_per_mtok": 2.5, "output_usd_per_mtok": 10}
    },
    "monthly_limit_usd": 20, "warn_at_pct": 80, "generate_code_enabled": false, "max_steps": 6
  }'::jsonb)
on conflict (key) do nothing;
