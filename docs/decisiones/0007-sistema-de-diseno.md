# 0007. Marca Eje Z Craft, un solo sistema de diseño, calculadora de costos y Lab oculto

Fecha: 2026-12-09

## Contexto

- **La marca ya existe: Eje Z Craft** (facebook.com/eje.z.craft). Logotipo con un colibrí que imprime la Z, marino con naranja y crema, y el lema «Tu imaginación en otra dimensión.». El sitio usaba un nombre de trabajo («Taller Impreso») y colores que no eran los de la marca.
- **Convivían dos paletas.** La home usaba carbón, hueso y rojo, mientras que la spec (§5.1), `AGENTS.md` y el resto de la tienda (catálogo, ficha, carrito, checkout, cuenta, login) seguían con la base fría `placa` / `grafito` / `cobalto`. Pasar de la home al catálogo se sentía como cambiar de sitio.
- **El panel usaba el gris por defecto de shadcn/ui**, sin relación con la tienda, y tenía fallas visibles: el enlace activo del menú no se marcaba, los bordes sin color salían en negro y las tablas llevaban doble borde.
- **El Lab todavía no se usa en el día a día** y ocupaba el menú, el dashboard y la configuración.
- **El costo de una pieza solo se podía calcular rebanando en el Lab.** Para cotizar por WhatsApp hacía falta una calculadora directa, como las que ya conoce quien imprime: material, luz, desgaste, trabajo, extras, margen y comisión, con la fórmula a la vista.
- **`machine_rate_cents_per_hour` era una sola cifra** («luz + desgaste + amortización») que no dejaba ver cuánto era luz.

## Decisión

### Marca

- Nombre, lema y giro viven en `apps/web/lib/store/brand.ts` (`shopName`, `shopTagline`, `shopDescriptor`). Los títulos de página usan la plantilla `%s · Eje Z Craft` del layout raíz: cada página declara solo su título.
- Logotipo en `components/brand/logo.tsx`: `LogoMark` (isotipo), `Wordmark` (nombre con «Craft» en naranja, como en el logotipo) y `Logo` (los dos). Lo usan la tienda, el panel, el login y el 404.
- El isotipo es `public/brand/eje-z-craft-mark.png`, **recortado del banner de Facebook** (255 × 312 px, fondo transparente). El ave es crema, así que solo se lee sobre marino; en fondo claro se usa `tile`, que lo pone en una ficha marino. Cuando haya un SVG o un PNG de alta resolución, se reemplaza ese archivo y los iconos de `app/` (`icon.png`, `apple-icon.png`, `favicon.ico`).
- `app/opengraph-image.jpg` es el banner de la marca: es la imagen al compartir cualquier página que no tenga la suya (la ficha de producto genera la propia).

### Paleta única: la de la marca

Se retiran `placa`, `grafito`, `acero` y `cobalto` (spec original) y `carbon`, `hueso`, `piedra` y `rojo` (home anterior). Marino, naranja y crema se midieron en el logotipo.

| Token            | Hex       | Uso                                                |
| ---------------- | --------- | -------------------------------------------------- |
| `marino`         | `#0B1B35` | Texto principal y superficies oscuras              |
| `crema`          | `#FBECD5` | Fondo general y texto sobre marino                 |
| `naranja`        | `#FB7503` | Acción primaria (botones) y acentos sobre marino   |
| `naranja-oscuro` | `#A84C06` | Acento de texto sobre fondo claro                  |
| `pizarra`        | `#52607A` | Texto secundario, iconos                           |
| `linea`          | `#DDCBAF` | Bordes y divisores                                 |
| `blanco`         | `#FFFFFF` | Superficies de producto y panel del personalizador |

Variantes de apoyo, solo en CSS: `marino-2` `#12243F`, `marino-3` `#1F3452`, `crema-2` `#C6BEB2` (texto secundario sobre marino) y `naranja-vivo` `#FF8F2E` (hover y foco sobre marino). `packages/shared/src/tokens.ts` declara los tokens y `tokens.test.ts` comprueba que los pares de texto cumplen contraste AA.

Reglas que salen del contraste:

- **Sobre naranja el texto va en marino, nunca en blanco** (blanco sobre naranja da 2.8:1; marino da 6.3:1).
- **El naranja de marca no se usa como texto sobre crema o blanco** (2.4:1). Ahí va `naranja-oscuro` o marino. Los errores usan `destructive`, no el naranja.
- **El foco** es marino sobre claro y `naranja-vivo` dentro de una superficie marino (regla en la capa base de `globals.css`).

La spec original había descartado «crema con serif y acento terracota». Esta paleta no es esa: la base es marino, el acento es el naranja del logotipo y no hay serif (la tipografía se cambió después: decisión 0008). Las clases usan nombres, no hex: un ajuste de color es un cambio en `globals.css` y `tokens.ts`.

### Panel: menú marino, contenido claro

- El menú lateral es marino con el logotipo; el contenido va sobre un fondo claro con `marino` como color primario. El naranja marca (logotipo, iniciales del usuario) y no se usa en botones del panel.
- `app/admin/layout.tsx` envuelve todo en `<div className="admin">`. En `globals.css`, `html:has(.admin)` reduce la escala de texto (14 px de base) y hace que el borde por defecto sea `--border`.
- Regla base: todo borde sin color usa `var(--line)` (Tailwind 4 usa `currentColor` si no se indica).
- Menú lateral `inset` y plegable, agrupado en Inicio, Ventas, Taller, Tienda y Negocio.
- Primitivas nuevas en `components/admin/ui/form-controls.tsx`: `PageHeader`, `Card` + `CardHeader`, `StatCard`, `EmptyState`, `Meter` y `Swatch`. Las páginas nuevas del panel se arman con ellas.

### Lab oculto con una bandera

`apps/web/lib/admin/features.ts` exporta `adminFeatures.lab` (hoy `false`). Con la bandera apagada no se muestran: el enlace «Biblioteca 3D» del menú, la tarjeta de IA en Configuración, el aviso de modelos sin licencia del dashboard y el enlace al Lab del panel de margen. **Las rutas de `/admin/lab` siguen existiendo y funcionando**; no se borró código, migraciones ni permisos. Para volver a mostrarlo: `lab: true`.

Es una constante en código y no un valor de `settings` porque es una decisión de producto, no algo que se cambie a diario.

### Tarifa de máquina desglosada

`settings.pricing` suma tres campos:

| Campo                         | Valor inicial | Nota                                            |
| ----------------------------- | ------------- | ----------------------------------------------- |
| `printer_power_watts`         | 150           | Consumo promedio al imprimir (estimado)         |
| `electricity_cents_per_kwh`   | 300           | Precio de la luz (estimado; viene en el recibo) |
| `machine_wear_cents_per_hour` | 955           | Boquilla, cama, mantenimiento y amortización    |

`machine_rate_cents_per_hour` **se conserva** y sigue siendo lo que leen el motor, `estimate_unit_cost` (SQL) y `order_finalize` (worker). Al guardar la configuración se recalcula como `round(desgaste + watts / 1000 × kWh)` (`withMachineRate`). Una configuración guardada antes del desglose no trae el desgaste: `parsePricingSettings` lo deduce como `tarifa − energía`, así que ningún costo cambia al leerla. Con los valores iniciales la tarifa sigue en $10.00/h.

No hizo falta migración: `settings.pricing` es JSON validado con Zod.

`computeCost` devuelve además `energyCents`, `wearCents` (su suma es `machineCents`) y `extrasCents`, y acepta `extrasCentsPerUnit` (empaque, herrajes, otros). Los totales de los casos existentes no cambian.

### Calculadora de costos

`/admin/calculadora`, para todos los roles del equipo. La lógica está en `lib/pricing/calculator.ts` (pura, con pruebas tabulares) y reutiliza `computeCost` y `priceAllChannels`, de modo que la calculadora y los precios sugeridos de producto nunca dan cifras distintas.

- Entradas: hasta 4 colores (gramos de pieza y de purga, costo por kg), merma, tiempo, piezas, watts, precio del kWh, desgaste, minutos de trabajo, extras, licencia, margen, precio mínimo y redondeo.
- Cada bloque muestra su fórmula general, y el resultado repite cada renglón con los números sustituidos.
- Arranca con los valores guardados en Configuración. Lo que se cambia ahí **no se guarda**: sirve para probar escenarios.

## Consecuencias

- La spec (§5.1, §5.7, §7.8, §7.9, §9) y `AGENTS.md` se actualizaron para que digan lo mismo que el código.
- La migración `20261209000001_marca_eje_z_craft.sql` cambia el nombre del responsable en el aviso de privacidad sembrado y pone el enlace de Facebook en el pie si estaba vacío. El aviso sigue siendo un borrador pendiente de revisión legal.
- Las fotos de producto de ejemplo tienen fondo gris cálido; sobre marino se notan. Al tomar las fotos reales conviene un fondo neutro u oscuro azulado.
- Los valores de 150 W y $3.00/kWh son estimados. Hay que confirmarlos con el consumo real de la P2S y el recibo de luz en Configuración → Costos.
- Mientras el Lab esté oculto, una variante sin `slice_result` no tiene costo de referencia: el panel de margen manda a la calculadora en lugar del Lab.
- Las páginas del panel que no se rediseñaron (pedidos, cola, productos, reportes, solicitudes, contenido, usuarios, exportar, time-lapses) heredan colores, tipografía, tablas y controles nuevos, pero conservan su estructura anterior.
