-- Activa Groq como proveedor del asistente. La llave vive en GROQ_API_KEY, no aquí.
-- Los precios son referencia (USD por millón de tokens) y se confirman en groq.com/pricing.

update public.settings
set value = jsonb_set(
  jsonb_set(
    value,
    '{providers,groq}',
    '{"model":"qwen/qwen3.8-27b","input_usd_per_mtok":0.3,"output_usd_per_mtok":0.6}'::jsonb,
    true
  ),
  '{provider}',
  '"groq"'
)
where key = 'ai';
