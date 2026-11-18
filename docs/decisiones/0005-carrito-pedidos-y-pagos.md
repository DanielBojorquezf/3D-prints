# 0005. Carrito, reservas de existencias y pagos

Fecha: 2026-11-17

## Contexto

Las fases F4–F6 de `task.md` piden carrito persistente, checkout con Mercado Pago, vencimiento de pedidos sin pagar, cola de impresión y reportes. La spec deja abiertos varios detalles: cuándo se apartan existencias, dónde vive el costo real, cómo se identifica el carrito de un visitante, quién calcula el envío y cómo se corre el vencimiento.

## Decisión

- **Reservas.** `place_order` y `create_manual_order` apartan las existencias de las partidas en stock al crear el pedido (`reserve_stock`, movimiento `reserve`). Si el pedido vence o se cancela, `transition_order` las libera (`release`). La venta se registra al pasar a `shipped` o `picked_up` (`sale`), no al pagar: hasta la entrega todavía puede haber devolución o cambio. Así, la página de producto nunca ofrece una pieza que ya está apartada.
- **Costos aparte.** El costo y el margen de cada partida viven en `order_item_costs`, una tabla que solo leen dueño y admin. `order_items` la leen también el cliente y el taller, y Postgres no oculta columnas por fila, así que separar la tabla es lo más simple.
- **Carrito.** El carrito de un visitante se identifica con una cookie `carrito` httpOnly (60 días) que guarda solo el id. Lo leen y escriben Server Actions con service role; el navegador nunca toca la tabla. Al iniciar sesión, el carrito de la cookie se une al de la cuenta en la siguiente lectura. Los precios se vuelven a leer del catálogo cada vez y se marcan las partidas cuyo precio cambió o que ya no están disponibles.
- **Envío.** `quoteShipping` (TS puro en `packages/shared`, con pruebas) calcula la tarifa desde `settings` (zonas locales, paquetería, envío gratis). `place_order` recibe el resultado ya validado y vuelve a calcular los totales de las partidas con los precios de la base.
- **Variables de Mercado Pago.** El código acepta `MP_ACCESS_TOKEN`, `NEXT_PUBLIC_MP_PUBLIC_KEY` y `MP_WEBHOOK_SECRET`, y como respaldo los `MERCADOPAGO_*` que ya existían en `.env.example`. Sin credenciales, el checkout solo ofrece pago manual y lo explica en español. El webhook responde 503.
- **Pago con tarjeta.** El Card Payment Brick tokeniza la tarjeta en el navegador y una Server Action crea la orden en Mercado Pago con el monto leído de la base, nunca el que manda el navegador. El webhook (`/api/webhooks/mercadopago`, firma `x-signature` e idempotencia en `webhook_events`) sigue siendo la fuente de verdad. La respuesta directa solo adelanta el estado que muestra la página.
- **Zona horaria.** Los reportes y el tablero usan la hora del centro de México como UTC−6 fija; el país no tiene horario de verano desde 2022.
- **Vencimiento.** `GET /api/cron/expirar-pedidos` con `Authorization: Bearer $CRON_SECRET` pasa a `expired` los pedidos pendientes vencidos (tarjeta 24 h, OXXO y SPEI 74 h, manual 72 h). En Vercel lo agenda `apps/web/vercel.json` cada hora. En Docker o un VPS hay dos alternativas: una línea de cron del sistema (`curl -H "Authorization: Bearer …" https://…/api/cron/expirar-pedidos`) o `pg_cron` con `pg_net` llamando a la misma ruta. Se prefirió la ruta sobre una función SQL agendada porque además manda la notificación al cliente.

## Consecuencias

- Una pieza apartada por un pedido que nadie paga queda bloqueada hasta que vence (máximo 74 h). Si estorba, se puede cancelar a mano desde el admin.
- Si el cron deja de correr, los pedidos vencidos siguen apartando existencias. La conciliación de inventario no lo detecta porque los movimientos cuadran, así que conviene revisar la lista de pendientes del admin.
- Cambiar de proveedor de pagos solo toca `lib/payments` y la ruta del webhook; las funciones SQL reciben estados ya traducidos.
