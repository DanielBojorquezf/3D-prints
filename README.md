# Impresiones

Tienda, panel y Lab para un taller de impresión 3D bajo pedido. La spec está en `spec.md`, el orden de trabajo en `task.md` y las reglas del repo en `AGENTS.md`.

Esta base (fase F0) deja el monorepo listo. Todavía no hay catálogo, cuentas ni pagos.

## Requisitos

- Node.js 22 y pnpm 10
- Docker, para la base (`supabase start`) y para el worker
- [uv](https://docs.astral.sh/uv/) si vas a correr el worker fuera de Docker

## Levantar en local

```bash
pnpm install
cp .env.example .env
pnpm exec supabase start
pnpm db:types
pnpm dev
```

La web queda en http://localhost:3000. `supabase start` imprime la URL, la anon key y la service role key: cópialas a `.env`.

En otra terminal:

```bash
docker compose up worker
```

El worker escribe en el log que espera jobs. Todavía no procesa ninguno.

Si prefieres el worker sin Docker:

```bash
cd services/worker
uv sync
uv run worker run
```

## Alojar con Docker

`docker compose up` construye la web y el worker. La base no va dentro de ese compose: en local la levanta el CLI de Supabase (también usa Docker) y en un servidor es un proyecto Supabase, en la nube o con el [compose oficial](https://supabase.com/docs/guides/self-hosting/docker). La decisión está en `docs/decisiones/0001-alojamiento-docker.md`.

Vercel sigue siendo válido para la web. Conecta el repo cuando exista el remoto: preview en cada PR y `main` como staging. No hace falta para desarrollar.

## printlab

El worker importa `printlab` desde un repo git aparte. Cuando tengas la URL:

```bash
docker compose build --build-arg PRINTLAB_GIT_URL=git+https://github.com/ORG/printlab.git worker
```

Sin esa URL el proceso arranca igual. Los jobs que generan modelos llegan en fases posteriores.

## Comandos

| Comando          | Qué hace                                            |
| ---------------- | --------------------------------------------------- |
| `pnpm dev`       | Web en http://localhost:3000                        |
| `pnpm lint`      | Prettier y ESLint                                   |
| `pnpm typecheck` | TypeScript                                          |
| `pnpm test`      | Vitest                                              |
| `pnpm build`     | Build de producción                                 |
| `pnpm db:types`  | Regenera los tipos de Supabase en `packages/shared` |
| `pnpm test:e2e`  | Playwright contra `pnpm dev` (cuentas y roles)      |
| `pnpm ai:evals`  | Evaluaciones del asistente, desde la fase del Lab   |
| `uv run pytest`  | Pruebas del worker, dentro de `services/worker`     |
| `pnpm exec supabase test db` | Pruebas pgTAP: RLS por rol y auditoría de todas las tablas |
| `./scripts/backup.ps1 -Local` | Respaldo de la base en `respaldos/`        |
| `k6 run scripts/carga/checkout.js` | Prueba de carga (ver `docs/lanzamiento.md`) |

Sentry se activa solo si `SENTRY_DSN` o `NEXT_PUBLIC_SENTRY_DSN` tienen valor.

Las pruebas E2E leen `apps/web/.env.local` y usan al owner de la semilla. Si Playwright no pudo descargar Chromium, usa el navegador instalado: `PLAYWRIGHT_CHANNEL=msedge pnpm test:e2e`.

## Seguridad y despliegue

- `/admin` exige MFA (TOTP) a owner y admin en producción; en local solo si `AUTH_MFA_ENFORCED=true`. Cada quien lo activa en `/cuenta/seguridad`.
- Login, registro, pedidos especiales y el chat del Lab tienen límites de frecuencia (`docs/decisiones/0003-rate-limit.md`). La CSP está en `apps/web/lib/security/csp.ts` (`docs/decisiones/0004-csp.md`).
- Los crons de `apps/web/vercel.json` llaman a `/api/cron/*` con `CRON_SECRET`.
- Lo que falta antes de abrir (cuentas, plantillas de WhatsApp, respaldos, prueba de carga) está en `docs/lanzamiento.md`.

## Variables

Están comentadas en `.env.example`. La service role key no entra en código que llegue al navegador.
