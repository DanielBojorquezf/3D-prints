# 0002. Semilla con modelos de MakerWorld y puertos locales 553xx

Fecha: 2026-11-17

## Contexto

Para probar la biblioteca del Lab, el catálogo y la tienda con datos realistas necesitábamos modelos reales. La colección «3MF» de MakerWorld (https://makerworld.com/es/collections/2611164-3mf) tiene piezas multicolor del tipo que vendemos, pero casi todas tienen licencias que no permiten venderlas.

Aparte, en Windows `supabase start` fallaba al abrir los puertos por defecto (54321–54329): el sistema reserva rangos dinámicos para Hyper-V/WSL y en esta máquina el rango 54256–54355 estaba excluido (`netsh interface ipv4 show excludedportrange protocol=tcp`).

## Decisión

### Semilla de MakerWorld

- Los modelos de la colección entran a `models` como referencias de biblioteca, con la licencia real de cada uno: autor, nombre de licencia, enlace, texto de atribución, URL de origen y miniatura.
- La licencia se traduce a nuestro enum así: Standard Digital File License (solo uso personal), MakerWorld Exclusive License y CC BY-NC/BY-NC-SA/BY-NC-ND quedan como `nc`. CC BY-SA queda como `cc_by` (exige atribución).
- `has_third_party_ip = true` en los que representan personajes, marcas o logos (Kuromi, Luffy, Ghostbusters, R.E.P.O., NIKKE, Hulk, Iron Man, estética de Minecraft). Aunque la licencia lo permitiera, no se venden sin permiso del titular (regla de licencias de AGENTS.md).
- Los productos que se crean a partir de esos modelos quedan en `draft`. La regla de publicación (`nc`/`unknown` no se publica) impide activarlos; sirven para probar el admin y la vista de catálogo.
- La versión inicial de cada modelo no trae el 3MF: dice «Referencia de MakerWorld. Falta subir el 3MF». Los archivos no se redistribuyen en el repo.
- Los colores del hero viven en `site_content` mientras no haya inventario de filamento real; cuando exista, se toman de `filaments`.

### Puertos

Todos los servicios locales de Supabase se movieron al rango 553xx en `supabase/config.toml`: API 55321, base 55322, shadow 55320, pooler 55329, Studio 55323, Mailpit 55324. `.env.example`, `next.config.ts` (imágenes remotas) y el README usan esos puertos.

## Consecuencias

- La semilla no deja ningún producto vendible de terceros. Para vender uno hay que comprar licencia comercial o pedir permiso y cambiar `license` con la evidencia en `license_url`.
- Si un modelo de la colección cambia de licencia en MakerWorld, la semilla no se entera: se revisa a mano antes de usarlo.
- Quien tenga otro proyecto de Supabase en 553xx debe cambiar sus puertos o los de este. En Mac y Linux los puertos por defecto funcionaban; mantenemos 553xx en todas partes para no tener dos configuraciones.
