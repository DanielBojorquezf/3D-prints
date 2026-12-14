-- La portada muestra un árbol de Navidad real con la esfera Juan, el bastón Kenia y la huella Venus.
-- La foto es cuadrada y deja los adornos al centro, fuera de los bordes que el hero desvanece.
update public.site_content
set
  draft = jsonb_set(
    jsonb_set(draft, '{image_url}', to_jsonb('/catalogo/hero-arbol-cuadro.jpg'::text)),
    '{image_alt}',
    to_jsonb('Árbol de Navidad con la esfera Juan, el bastón Kenia y la huella Venus'::text)
  ),
  published = jsonb_set(
    jsonb_set(published, '{image_url}', to_jsonb('/catalogo/hero-arbol-cuadro.jpg'::text)),
    '{image_alt}',
    to_jsonb('Árbol de Navidad con la esfera Juan, el bastón Kenia y la huella Venus'::text)
  )
where section = 'hero';
