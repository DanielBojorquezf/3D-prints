# Calibración del rebanado contra Bambu Studio

El worker rebana con OrcaSlicer 2.5.1 CLI y los perfiles de `services/worker/profiles/`. Antes de confiar en los precios, una persona compara los resultados con Bambu Studio, que es lo que de verdad manda los trabajos a la P2S. El sistema no puede hacer esta comparación por su cuenta.

## Procedimiento

1. En el Lab, rebana cada modelo con el perfil por defecto y anota lo que reporta el sistema (`slice_results`: gramos de modelo, purga, total, tiempo y cambios de color).
2. Descarga el `model.3mf` de la versión y ábrelo en Bambu Studio con la misma impresora (P2S, boquilla 0.4), el mismo proceso (0.20 mm Standard) y los mismos filamentos en las mismas ranuras del AMS.
3. Rebana en Bambu Studio y anota los gramos y el tiempo de la pestaña de resumen.
4. Si puedes, imprime y pesa la pieza con todo y la torre de purga; anota el tiempo real.
5. Calcula la diferencia: `(sistema − Bambu Studio) / Bambu Studio`.

Tolerancia: ±5 % en gramos totales y ±10 % en tiempo. Fuera de eso, revisa el perfil (relleno, paredes, multiplicador de purga) antes de publicar precios.

## Tabla de validación

| # | Modelo | Colores | Sistema: g modelo / purga / total | Sistema: tiempo | Bambu Studio: g total | Bambu Studio: tiempo | Real: g / tiempo | Dif. g | Dif. tiempo | Revisó / fecha |
| - | ------ | ------- | --------------------------------- | --------------- | --------------------- | -------------------- | ---------------- | ------ | ----------- | -------------- |
| 1 | Llavero con nombre | 2 | 2.66 / 0.92 / 3.58 | 20 min 18 s | | | | | | |
| 2 | Adorno esfera con nombre | 2 | 11.28 / 2.15 / 13.43 | 37 min 5 s | | | | | | |
| 3 | Maceta | 1 | — / — / 85.88 | 1 h 53 min | | | | | | |
| 4 | Cortador de galletas | 1 | | | | | | | | |
| 5 | Litofanía | 1 | | | | | | | | |

Los valores del sistema en las filas 1 a 3 salen de rebanados reales del worker en Docker (17 nov 2026) con los parámetros por defecto. Vuelve a llenarlos si cambian los perfiles.

## Qué revisar si no cuadra

- **Purga alta o baja:** Bambu Studio aplica su propio multiplicador de purga y su torre. El worker mide la purga del G-code (longitudes de `M620.10` más la extrusión de la torre).
- **Tiempo distinto:** Bambu Studio usa el modelo de aceleraciones de su firmware; Orca puede diferir. Si el error es constante, ajusta la tarifa por hora en `settings` en vez de tocar el perfil.
- **Gramos del modelo distintos:** compara relleno, número de paredes y capas superiores e inferiores entre `process.json` y el proceso de Bambu Studio.
