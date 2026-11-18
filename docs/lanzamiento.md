# Lanzamiento

Lista de lo que falta para abrir la tienda y que el código no puede hacer solo. Marca cada punto cuando quede hecho y anota la fecha.

## Cuentas y servicios

- [ ] **Supabase producción.** Crea el proyecto en la región más cercana a México (us-east o us-west). Aplica las migraciones con `pnpm exec supabase db push`. No corras `seed.sql` en producción.
- [ ] **Vercel.** Conecta el repo, raíz `apps/web`. Preview en cada PR y `main` como staging; producción con dominio propio. Los crons de `apps/web/vercel.json` (pedidos vencidos cada hora, alertas cada 15 min) necesitan el plan Pro; en Hobby solo corren una vez al día. Alternativa sin Pro: `pg_cron` + `pg_net` en Supabase llamando a las mismas rutas con `Authorization: Bearer $CRON_SECRET`.
- [ ] **Variables de entorno** en Vercel (producción y preview por separado), tomadas de `.env.example`. `SUPABASE_SERVICE_ROLE_KEY` solo como variable de servidor, nunca con prefijo `NEXT_PUBLIC_`. Genera `CRON_SECRET` con `openssl rand -hex 32`.
- [ ] **Sentry.** Crea el proyecto Next.js y pon `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN` y `SENTRY_ENVIRONMENT=production`. Sin DSN no se reporta nada. La subida de source maps (`withSentryConfig` + `SENTRY_AUTH_TOKEN`) queda pendiente; sin ella las trazas del navegador salen minificadas. El worker Python aún no reporta a Sentry.
- [ ] **Correo (Resend).** Verifica el dominio (SPF, DKIM, DMARC) y pon `RESEND_API_KEY`, `EMAIL_FROM` y `ALERT_EMAIL_TO`. Configura el mismo SMTP en Supabase Auth (Authentication → SMTP) para que invitaciones y recuperaciones no salgan del servidor de pruebas de Supabase, que tiene un límite muy bajo.
- [ ] **Mercado Pago.** Credenciales de producción, URL del webhook `https://<dominio>/api/webhooks/mercadopago` con el tópico `order`, y el secreto de firma en `MERCADOPAGO_WEBHOOK_SECRET`. Haz una compra real de bajo monto con tarjeta, OXXO y SPEI, y un reembolso.
- [ ] **WhatsApp Cloud API.** Verifica el negocio en Meta, registra el número y crea las plantillas de utilidad en español de México con los nombres y parámetros de `apps/web/lib/notifications/whatsapp-templates.ts`. Hasta que Meta las apruebe, los envíos fallan y quedan en `notification_log`. Pon `WHATSAPP_TOKEN` (token permanente de usuario del sistema) y `WHATSAPP_PHONE_ID`.
- [ ] **Telegram (avisos internos).** Crea el bot con @BotFather, agrégalo al grupo del taller y pon `TELEGRAM_BOT_TOKEN` y `TELEGRAM_CHAT_ID`.
- [ ] **Google OAuth.** Crea el cliente OAuth web en Google Cloud con la URL de callback de Supabase (`https://<proyecto>.supabase.co/auth/v1/callback`), actívalo en Supabase (Authentication → Providers) y pon los datos en `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET`. En local también hay que poner `enabled = true` en `supabase/config.toml` y reiniciar Supabase.

## Seguridad

- [ ] **MFA.** En producción `/admin` exige TOTP a owner y admin (`AUTH_MFA_ENFORCED`, que por defecto se activa con `NODE_ENV=production`). Antes de lanzar, cada owner y admin entra a `/cuenta/seguridad`, registra su app de autenticación y guarda el secreto en un lugar seguro. En la base local, TOTP queda activo tras reiniciar Supabase (`supabase stop` y `supabase start`); hasta entonces `/cuenta/seguridad` explica que no está disponible.
- [ ] **Auditoría de RLS.** `pnpm exec supabase test db` corre `supabase/tests/900_rls_auditoria_test.sql`, que intenta leer y escribir todas las tablas como anon, cliente, ventas, lab, admin y owner. Debe pasar antes de cada despliegue. Hoy marca como TODO que Lab ve `payments` (la spec dice que Lab ve pedidos sin datos de pago).
- [ ] **Revisión de secretos.** Confirma que el repo no tiene llaves: `rg -n "eyJhbGciOi|sb_secret_|APP_USR-|sk-" --hidden -g "!node_modules" -g "!.env*"`. `.env`, `.env.local` y `supabase/.temp` están en `.gitignore`. El cliente admin (`lib/supabase/admin.ts`) importa `server-only`, así que el build falla si un componente de navegador lo usa.
- [ ] **Rota llaves** que se hayan compartido por chat o capturas durante el desarrollo (service role, Mercado Pago, proveedores de IA).
- [ ] **Cabeceras.** Revisa el sitio publicado en https://securityheaders.com y la consola del navegador: si la CSP bloquea algo legítimo, agrégalo en `apps/web/lib/security/csp.ts` (ver `docs/decisiones/0004-csp.md`).

## Respaldo y restauración

Supabase hace respaldos diarios en planes de pago. Además, guarda un respaldo propio fuera de Supabase:

```powershell
# Base local (supabase start)
./scripts/backup.ps1 -Local

# Producción: cadena de conexión directa (Project Settings → Database), con la contraseña codificada para URL
$env:SUPABASE_DB_URL = "postgresql://postgres:<password>@db.<proyecto>.supabase.co:5432/postgres"
./scripts/backup.ps1 -Output D:\respaldos
```

El script deja `roles.sql`, `schema.sql` y `data.sql` en una carpeta con la fecha en UTC. Programa el respaldo semanal con el Programador de tareas de Windows y copia la carpeta a otro disco o nube.

Storage (fotos, 3MF, time-lapses) no entra en el volcado. Respáldalo aparte, por ejemplo con el protocolo S3 de Supabase Storage y `aws s3 sync`, o descargando los buckets desde el panel.

Para restaurar en un proyecto vacío:

```bash
psql --single-transaction --variable ON_ERROR_STOP=1 \
  --file roles.sql \
  --file schema.sql \
  --command 'SET session_replication_role = replica' \
  --file data.sql \
  --dbname "$SUPABASE_DB_URL"
```

`session_replication_role = replica` desactiva triggers y llaves foráneas durante la carga; hace falta porque `model_versions` tiene referencias circulares. Después de restaurar, corre `pnpm exec supabase test db` contra esa base y abre la tienda y el admin.

- [ ] **Simulacro:** restaura el último respaldo en un proyecto de prueba al menos una vez antes de lanzar y anota cuánto tardó.

## Prueba de carga

Usa [k6](https://grafana.com/docs/k6/latest/set-up/install-k6/) (`winget install k6`). Corre contra staging, nunca contra producción con Mercado Pago real.

```bash
# Recorrido de compra: inicio, catálogo, producto, carrito y checkout
k6 run -e BASE_URL=https://staging.ejemplo.mx -e SLUG=llavero-con-nombre -e VUS=20 scripts/carga/checkout.js

# Webhook de Mercado Pago: avisos firmados (se ignoran sin llamar a la API) y firmas inválidas
k6 run -e BASE_URL=https://staging.ejemplo.mx -e MP_WEBHOOK_SECRET=<secreto de staging> -e RATE=50 scripts/carga/webhook.js
```

Los umbrales están en cada script (errores < 1 %, p95 < 1 s en páginas y < 500 ms en el webhook). Si fallan, revisa primero las consultas lentas en Supabase (Reports → Query performance).

El envío del pedido es una Server Action y no se puede llamar fácil desde k6. Para estresarlo, escribe una prueba de Playwright del checkout en `apps/web/e2e` y córrela en paralelo (`E2E_BASE_URL=https://staging.ejemplo.mx pnpm test:e2e --repeat-each=20 --workers=4`) con Mercado Pago en modo de prueba.

## Negocio y legal

- [ ] Aviso de privacidad y términos revisados por un asesor (LFPDPPP). El texto de consentimiento de WhatsApp está en `whatsappConsentText`.
- [ ] Régimen fiscal y cobro de IVA confirmados con el contador. La facturación CFDI está fuera de alcance.
- [ ] Licencias: ningún producto activo ligado a un modelo `nc`, `unknown` o con `has_third_party_ip`. Las piezas de la colección de MakerWorld son solo referencia (`docs/decisiones/0002-seed-makerworld-y-puertos.md`).
- [ ] Precios revisados con los costos reales de filamento, máquina y trabajo en `settings`.
- [ ] Cuentas del equipo creadas por invitación desde `/admin/usuarios`, con el rol mínimo que necesita cada persona. Borra o desactiva las cuentas de prueba.
