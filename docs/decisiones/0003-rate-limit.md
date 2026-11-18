# 0003. Límites de frecuencia con una cubeta de fichas en Postgres

Fecha: 2026-11-17

## Contexto

El §13 de la spec pide límites de frecuencia en login, registro, pedidos especiales y el chat de IA. La web corre en funciones sin estado (Vercel o varios contenedores), así que un contador en memoria no sirve. No queremos otro servicio (Redis, Upstash) solo para esto.

GoTrue ya limita por IP los correos y los intentos de login (`[auth.rate_limit]` en `config.toml`), pero detrás de Vercel todas las peticiones de Server Actions le llegan desde pocas IPs del servidor, así que ese límite no distingue personas.

## Decisión

- Tabla `rate_limits (key, tokens, updated_at)` y función `rate_limit_take(p_key, p_capacity, p_refill_seconds, p_cost)` en la migración `20261117000013_seguridad.sql`. Es una cubeta de fichas: se recarga de forma continua y cada intento consume una. La función crea la fila si falta (`on conflict do nothing`) y la bloquea con `select … for update`, así que es atómica entre instancias.
- Solo `service_role` ejecuta la función; la tabla tiene RLS y ningún rol de la API la lee.
- Los límites viven en `apps/web/lib/security/rate-limit-config.ts`:

| Clave           | Identidad | Capacidad      |
| --------------- | --------- | -------------- |
| `login`         | correo    | 10 cada 15 min |
| `loginIp`       | IP        | 60 cada 15 min |
| `magicLink`     | correo    | 5 cada 15 min  |
| `signup`        | IP        | 20 por hora    |
| `passwordReset` | correo    | 5 por hora     |
| `lead`          | IP        | 10 por hora    |
| `mfa`           | usuario   | 10 cada 15 min |
| `ai`            | usuario   | 30 cada 10 min |

- La IP sale de `x-forwarded-for` (primer valor) o `x-real-ip`; en Vercel la pone la plataforma.
- Si la base falla al consultar el límite, la petición pasa (fail open) y se registra en el log. Preferimos no bloquear ventas por un fallo del limitador.
- El cron `/api/cron/alertas` borra las filas sin uso de más de un día.

## Consecuencias

- Cada intento limitado cuesta una llamada a la base (~1–3 ms en la misma región).
- Un atacante con muchas IPs evita `loginIp`, pero `login` por correo lo frena por cuenta. El costo de la IA también tiene el tope mensual de `settings`.
- Si el tráfico crece mucho, la misma interfaz (`takeToken`) puede apuntar a Redis sin cambiar las acciones.
