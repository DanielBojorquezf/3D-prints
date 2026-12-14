-- El hero usa el recorte cerrado del árbol, con los colgantes grandes.
update public.site_content
set
  draft = jsonb_set(draft, '{image_url}', to_jsonb('/catalogo/hero-arbol.png'::text)),
  published = jsonb_set(published, '{image_url}', to_jsonb('/catalogo/hero-arbol.png'::text))
where section = 'hero'
  and published->>'image_url' = '/catalogo/hero-colgantes.png';
