-- El recorte del árbol incluye los hilos de los colgantes.
update public.site_content
set
  draft = jsonb_set(draft, '{image_url}', to_jsonb('/catalogo/hero-arbol-b.png'::text)),
  published = jsonb_set(published, '{image_url}', to_jsonb('/catalogo/hero-arbol-b.png'::text))
where section = 'hero'
  and published->>'image_url' in ('/catalogo/hero-colgantes.png', '/catalogo/hero-arbol.png');
