-- La marca definitiva es Eje Z Craft (docs/decisiones/0007-sistema-de-diseno.md).

-- El aviso de privacidad sembrado en 20261117000010 nombraba al responsable como «Impresiones».
-- Solo cambia esa frase original: un texto ya editado desde el panel queda como está.
update public.site_content
set
  draft = jsonb_set(
    draft,
    '{body}',
    to_jsonb(replace(draft ->> 'body', 'Impresiones es responsable', 'Eje Z Craft es responsable'))
  ),
  published = jsonb_set(
    published,
    '{body}',
    to_jsonb(replace(published ->> 'body', 'Impresiones es responsable', 'Eje Z Craft es responsable'))
  )
where section = 'legal_privacidad'
  and draft ? 'body'
  and published ? 'body';

-- Enlace a la página de Facebook en el pie, solo si nadie ha puesto otro.
update public.site_content
set
  draft = jsonb_set(draft, '{facebook}', '"https://www.facebook.com/eje.z.craft"'),
  published = jsonb_set(published, '{facebook}', '"https://www.facebook.com/eje.z.craft"')
where section = 'footer'
  and coalesce(draft ->> 'facebook', '') = ''
  and coalesce(published ->> 'facebook', '') = '';
