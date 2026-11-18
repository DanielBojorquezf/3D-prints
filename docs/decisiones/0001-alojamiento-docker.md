# 0001. Alojar la web y el worker con Docker

Fecha: 2026-11-16

## Contexto

La spec pone Next.js en Vercel y el worker en un VPS. El taller puede alojar todo en una máquina con Docker, incluida la base (Supabase oficial autoalojado, o `supabase start` en local).

## Decisión

- Local: `supabase start` para Postgres, Auth, Storage y Realtime, `pnpm dev` para la web y `docker compose up worker` para el worker.
- Producción propia: `docker compose up` levanta web y worker. La base es un proyecto Supabase (nube o el compose oficial de supabase.com). Las variables son las mismas.
- Vercel sigue siendo válido para la web y no es obligatorio. El preview por PR se conecta en el panel de Vercel cuando exista el remoto.

## Consecuencias

El worker no corre dentro de Next. OrcaSlicer se agrega a la imagen del worker en la fase de rebanado. No vendemos el compose completo de Supabase en este repo: cambia de versión seguido y el CLI ya lo administra en local.

Si el antivirus o un proxy intercepta TLS, `docker compose build` falla con `UnknownIssuer` contra npm y PyPI. En esa máquina exporta la CA local a `docker/certs/extra-ca.pem` (gitignored). Las imágenes la agregan al almacén del sistema solo cuando el archivo existe.
