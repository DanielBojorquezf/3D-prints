-- El hero usa el recorte sin fondo: el árbol y los colgantes quedan sobre el marino de la página.
update public.site_content
set
  draft = jsonb_set(draft, '{image_url}', to_jsonb('/catalogo/hero-colgantes.png'::text)),
  published = jsonb_set(published, '{image_url}', to_jsonb('/catalogo/hero-colgantes.png'::text))
where section = 'hero';
