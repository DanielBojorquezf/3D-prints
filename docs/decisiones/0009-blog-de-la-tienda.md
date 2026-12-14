# 0009. Blog de la tienda

Fecha: 2026-12-10

## Contexto

La spec cubre el CMS de la landing (`site_content`) y no un blog. Hace falta publicar notas por secciones —Impresiones, Datos y las que se agreguen— y editarlas desde el panel, sin mezclarlas con los bloques fijos de la portada.

## Decisión

- Tablas `blog_categories` y `blog_posts`. Las secciones se crean en el admin. Impresiones y Datos quedan sembradas.
- Una nota es borrador o publicada. Archivar la quita de la tienda y la conserva en el panel.
- El público lee con la llave anónima: solo notas `published`, sin archivar, de una sección visible. Owner, admin y ventas editan. Lab y los clientes no escriben.
- El texto usa el mismo formato mínimo que los documentos legales (`SimpleText`): párrafos, `## ` y `- `.
- La portada, si hay, se sube al bucket `store-media`.
- Rutas: `/blog`, `/blog/[slug]` y `/admin/blog`.
- `adminFeatures.blog` empieza en `false`. Apagado, no hay enlaces en la tienda ni en el panel, y el blog no entra al sitemap. Las rutas siguen.

## Consecuencias

- Publicar una nota no cambia precios ni catálogo. La caché se invalida con la etiqueta `blog`.
- Una sección oculta o archivada esconde sus notas en la tienda. Siguen en el panel.
- Para mostrar el blog: `blog: true` en `apps/web/lib/admin/features.ts`.
