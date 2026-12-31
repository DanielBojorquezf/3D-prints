# 0011. Tarifa de máquina a $15/h y ganancia visible

Fecha: 2026-12-27

## Contexto

La tarifa de fábrica era $10.00/h ($0.45 de luz + $9.55 de uso de la impresora). El taller cotiza con $15.00/h todo incluido. En la calculadora la ganancia se veía en pesos, pero el porcentaje no estaba al mismo nivel que el precio sugerido.

## Decisión

- `settings.pricing.machine_rate_cents_per_hour` pasa a 1,500. Con 150 W y $3.00/kWh la luz sigue en $0.45/h; el desgaste queda en $14.55/h.
- La migración `20261227000001_tarifa_maquina_15.sql` actualiza la configuración guardada solo si la tarifa sigue en 1,000, para no pisar un valor que el taller ya haya cambiado.
- En `/admin/calculadora` se captura la tarifa todo incluido. El desgaste es tarifa − luz. El resultado muestra precio sugerido, ganancia en pesos, % sobre el costo y % del neto.
- El motor (`lib/pricing`) agrega `profitPctOnCost` y `profitPctOnNet` a cada cotización, para que calculadora, configuración y Lab muestren el mismo porcentaje.

## Consecuencias

- Los costos de máquina suben 50% respecto a la tarifa anterior. El precio sugerido de piezas baratas puede seguir en el mínimo de $99.
- Hay que aplicar la migración en cada entorno. Sin ella, una base que todavía tenga $10/h sigue calculando con $10/h.
- 150 W y $3.00/kWh siguen siendo estimados.
