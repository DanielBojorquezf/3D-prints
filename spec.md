# Spec: tienda en línea + panel admin + Lab de modelos 3D

Versión 1.0 · 16 nov 2026 · Estado: borrador para implementar en Cursor

Este documento describe **qué** se construye y **por qué**. El orden de implementación, las tareas y los criterios de aceptación están en `task.md`.

---

## 0. Resumen

Un solo sistema web con tres caras:

1. **Landing / tienda pública**: catálogo, personalizador con vista previa 3D, carrito, pago (tarjeta, OXXO, SPEI) y seguimiento de pedidos. Todo lo que se muestra se controla desde el admin.
2. **Panel admin (comercial)**: productos, variantes, inventario (producto terminado y filamento), pedidos, ventas, clientes, contenido de la landing y configuración.
3. **Lab**: biblioteca de modelos 3D, visor, edición (texto, color, tamaño y parámetros), un asistente de IA que hace cambios con lenguaje natural, cálculo de filamentos (colores, gramos, purga) y costo real a partir del rebanado.

Lo que nos diferencia: personalización con vista previa en vivo, cotización exacta calculada con el slicer real y edición asistida por IA. La competencia local cotiza a mano por WhatsApp.

### Objetivos medibles (v1)

| Objetivo                                                      | Métrica                                                    |
| ------------------------------------------------------------- | ---------------------------------------------------------- |
| Cotizar un modelo nuevo sin abrir Bambu Studio                | < 3 min desde subir el archivo hasta tener el costo exacto |
| Personalizar un producto de catálogo (texto/color)            | < 1 min en el Lab con IA o formulario                      |
| Cliente compra un producto personalizado sin hablar con nadie | flujo completo en la landing                               |
| Landing rápida en móvil                                       | LCP < 2.5 s en 4G, CLS < 0.1                               |

### Supuestos

- Impresora única: Bambu Lab P2S Combo (AMS 2 Pro, 4 ranuras, volumen 256 × 256 × 256 mm).
- El sistema **no envía trabajos a la impresora**. Se imprime desde Bambu Studio o Bambu Handy con el 3MF que genera el sistema.
- El repo `printlab` (Python, build123d) ya genera y exporta modelos paramétricos. El worker lo usa como dependencia.
- Moneda MXN. Idioma es-MX. Zona horaria del negocio configurable (por defecto `America/Hermosillo`).

---

## 1. Alcance

### Incluido en v1

- Landing con hero personalizable, catálogo, ficha de producto, colecciones por temporada, personalizador, carrito, checkout y seguimiento de pedidos.
- Auth: cuentas de clientes (opcionales; se puede comprar como invitado) y del equipo, con roles y CRUD de usuarios.
- Admin: dashboard, productos/variantes/categorías/colecciones, inventario, pedidos, cola de impresión, ventas, clientes, CMS ligero de la landing, configuración de costos.
- Lab: biblioteca, visor 3D, manifiesto editable, versiones, edición por formulario y por IA, rebanado, filamentos y costo, licencias.
- Worker Python: generación paramétrica, operaciones de malla, rebanado con OrcaSlicer CLI, renders.
- Pagos con Mercado Pago (Checkout API): tarjeta, OXXO y SPEI, con webhooks.
- Notificaciones por correo. WhatsApp con plantillas en una fase posterior (ver `task.md`).

### Fuera de alcance de v1

- Enviar trabajos a la impresora o monitorearla.
- Sincronización con Mercado Libre y Facebook Marketplace (v2; v1 solo exporta descripciones y fotos).
- Facturación CFDI automática (v2; confirmar régimen y flujo con el contador).
- Pintado de color con pincel sobre la malla, soportes manuales y ajustes finos de placa: eso se hace en Bambu Studio.

---

## 2. Usuarios y roles

| Rol       | Quién                  | Puede                                                                         |
| --------- | ---------------------- | ----------------------------------------------------------------------------- |
| `owner`   | Socios                 | Todo, incluido usuarios, roles, configuración de costos y pagos               |
| `admin`   | Socios / encargado     | Todo excepto borrar al owner y cambiar credenciales de pago                   |
| `lab`     | Quien diseña e imprime | Lab, cola de impresión, inventario de filamento; ve pedidos sin datos de pago |
| `ventas`  | Atención a clientes    | Pedidos, clientes, productos (sin costos internos), contenido de la landing   |
| `cliente` | Compradores con cuenta | Sus pedidos, direcciones, diseños guardados                                   |
| invitado  | Compradores sin cuenta | Comprar; seguir su pedido con un enlace firmado                               |

Los permisos se aplican en dos capas: **RLS en Postgres** (fuente de verdad) y guardas en el servidor de Next.js (para UX y para rutas). Nunca solo en el cliente.

---

## 3. Arquitectura y stack

```
┌──────────────── Navegador ────────────────┐
│  Landing (RSC + islas cliente)  Admin/Lab │
└───────────────┬───────────────────────────┘
                │ HTTPS
┌───────────────▼───────────────┐      ┌────────────────────────┐
│ Next.js 16 en Vercel           │─────▶│ Mercado Pago (webhooks)│
│ App Router, Server Actions,    │      └────────────────────────┘
│ Route Handlers, AI SDK         │─────▶ Proveedor LLM (xAI / Anthropic / OpenAI)
└───────────────┬───────────────┘
                │ supabase-js (anon + RLS) / service role solo en servidor
┌───────────────▼───────────────┐
│ Supabase                       │
│ Postgres + RLS, Auth, Storage, │
│ Realtime, tabla `jobs` (cola)  │
└───────────────┬───────────────┘
                │ polling con SKIP LOCKED + Realtime
┌───────────────▼───────────────┐      ┌────────────────────────┐
│ Worker Python (Docker, VPS)    │─────▶│ API imagen→3D (Meshy/  │
│ printlab, trimesh, manifold3d, │      │ Tripo), solo bajo uso  │
│ OrcaSlicer CLI + xvfb, render  │      └────────────────────────┘
└───────────────────────────────┘
```

### Stack

| Capa            | Elección                                                                                          | Motivo                                                                        |
| --------------- | ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Web             | Next.js 16 (App Router), React 19, TypeScript estricto                                            | SSR/RSC para SEO de la tienda y un solo repo para tienda y admin              |
| Estilos         | Tailwind CSS v4 con tokens propios (§5.1). shadcn/ui **solo en el admin**                         | El admin se beneficia de componentes estándar; la landing lleva diseño propio |
| 3D en navegador | three.js con @react-three/fiber y drei; `3MFLoader`, `STLLoader`                                  | Visor, vista previa del personalizador y animación del hero                   |
| Datos           | Supabase: Postgres, Auth, Storage, Realtime                                                       | Auth y RLS incluidos; Realtime para el estado de los jobs                     |
| Validación      | Zod (esquemas compartidos cliente/servidor)                                                       | Un esquema para formularios, API y herramientas de IA                         |
| IA              | Vercel AI SDK con proveedor intercambiable (`@ai-sdk/xai`, `@ai-sdk/anthropic`, `@ai-sdk/openai`) | Elegir modelo por pruebas propias, sin reescribir                             |
| Worker          | Python 3.12, uv, printlab, trimesh, manifold3d, OrcaSlicer CLI fijado en Docker                   | El rebanado es un binario pesado que tarda minutos: no corre en Vercel        |
| Pagos           | Mercado Pago Checkout API (orders)                                                                | Tarjeta, OXXO (`ticket`) y SPEI (`clabe`) en una sola integración             |
| Correo          | Resend (o similar) con plantillas React Email                                                     | Confirmaciones y cambios de estado                                            |
| Observabilidad  | Sentry (web y worker), logs estructurados                                                         | Ver errores de pagos y jobs                                                   |
| Pruebas         | Vitest, Playwright, pytest                                                                        | Unitarias, E2E del checkout y del Lab, worker                                 |

### Estructura del repo (monorepo con pnpm)

```
/apps/web                 Next.js (tienda + admin + lab)
  /app/(store)/...        rutas públicas
  /app/(auth)/...         login, registro, recuperar contraseña
  /app/admin/...          panel comercial
  /app/admin/lab/...      Lab
  /components/store       componentes de la landing (diseño propio)
  /components/admin       componentes del admin (shadcn)
  /components/three       visor, personalizador, animación de capas
  /lib/pricing            motor de costos (TS puro, probado)
  /lib/ai                 herramientas y prompts del asistente del Lab
/packages/shared          esquemas Zod, tipos generados de Supabase, enums
/services/worker          worker Python (depende de printlab por git)
/supabase                 migraciones SQL, seed, políticas RLS, funciones
```

---

## 4. Modelo de datos

Convenciones: `id uuid` por defecto, `created_at`/`updated_at` en todas las tablas, montos en **centavos MXN (`integer`)**, gramos en `numeric(10,2)`, colores en hex. Borrado lógico (`archived_at`) en catálogo y modelos; nunca se borra nada referenciado por un pedido.

### 4.1 Usuarios

- `profiles` (1:1 con `auth.users`): `full_name`, `phone`, `role` (enum de §2), `is_active`, `last_seen_at`.
- `addresses`: `profile_id`, `label`, `street`, `ext_number`, `int_number`, `neighborhood` (colonia), `city`, `state`, `zip`, `references`, `is_default`.
- `audit_log`: `actor_id`, `action`, `entity`, `entity_id`, `diff jsonb`, `ip`. Se escribe en cambios de roles, precios, costos, inventario y estados de pedido.

### 4.2 Catálogo

- `categories`: `name`, `slug`, `sort`.
- `collections`: `name`, `slug`, `description`, `hero_image`, `starts_at`, `ends_at`, `is_visible`. Sirve para temporadas (Navidad, 14 de febrero, 10 de mayo, Día de Muertos, graduaciones, XV años).
- `products`: `name`, `slug`, `description_md`, `category_id`, `status` (`draft` | `active` | `archived`), `is_visible_in_store`, `is_featured`, `featured_sort`, `seo_title`, `seo_description`, `fulfillment` (`stock` | `made_to_order` | `both`), `lead_time_days`.
- `product_collections` (n:m).
- `product_images`: `product_id`, `variant_id?`, `storage_path`, `alt`, `sort`, `kind` (`photo` | `render` | `timelapse`).
- `variants`: `product_id`, `sku`, `name`, `price_cents` (precio publicado), `compare_at_cents?`, `model_version_id?`, `default_params jsonb`, `customizable bool`, `slice_result_id?` (rebanado de referencia para costo y margen), `is_active`.

### 4.3 Inventario

- `stock_items`: producto terminado por variante y combinación de colores: `variant_id`, `params_hash`, `qty_on_hand`, `qty_reserved`, `location`.
- `filaments`: catálogo de tipos: `material` (PLA, PETG, TPU, ABS, ASA), `brand`, `name`, `color_name`, `color_hex`, `density_g_cm3`, `diameter_mm`, `cost_per_kg_cents`, `is_available_for_customers`.
- `spools`: carretes físicos: `filament_id`, `initial_g`, `remaining_g`, `purchase_cost_cents`, `purchased_at`, `ams_slot?` (1–4 o null), `status` (`sealed` | `open` | `empty`).
- `inventory_movements`: libro mayor de todo movimiento: `kind` (`print_consume`, `purchase`, `adjust`, `sale`, `return`, `failed_print`), `stock_item_id?`, `spool_id?`, `qty?`, `grams?`, `order_id?`, `note`, `actor_id`. Los saldos se derivan o se validan contra este libro.

### 4.4 Lab

- `models`: `name`, `slug`, `source_type` (`parametric` | `mesh_3mf` | `mesh_stl` | `step` | `ai_generated`), `license` (`own` | `cc0` | `cc_by` | `commercial_purchased` | `nc` | `unknown`), `license_url`, `author`, `attribution_text`, `tags text[]`, `archived_at`.
- `model_versions`: `model_id`, `version int`, `parent_version_id?`, `manifest jsonb` (§8.3), `source_path` (código o archivo original), `output_3mf_path`, `preview_glb_path`, `render_png_path`, `bbox_mm jsonb`, `volume_mm3`, `triangle_count`, `is_manifold`, `created_by`, `change_summary` (texto: qué cambió, escrito por el humano o la IA).
- `print_profiles`: `name`, `printer` (`P2S`), `nozzle_mm`, `layer_height_mm`, `infill_pct`, `walls`, `orca_machine_json`, `orca_process_json`, `is_default`.
- `slice_results`: `model_version_id`, `print_profile_id`, `params_hash`, `filament_map jsonb` (parte → filament_id → ranura), `total_g`, `purge_g`, `per_slot jsonb` (`[{slot, filament_id, model_g, purge_g, meters}]`), `print_seconds`, `plates int`, `gcode_3mf_path`, `slicer_version`, `warnings text[]`.
- `lab_threads` / `lab_messages`: historial del asistente de IA por modelo: `role`, `content`, `tool_calls jsonb`, `resulting_version_id?`, `tokens_in`, `tokens_out`, `cost_usd_micros`.

### 4.5 Ventas

- `carts` / `cart_items`: `variant_id`, `qty`, `params jsonb` (personalización), `preview_png_path`, `unit_price_cents` (congelado al agregar; se revalida en checkout).
- `orders`: `number` (consecutivo legible, p. ej. `IMP-000123`), `profile_id?`, `guest_email?`, `guest_phone?`, `status` (§7.4), `channel` (`web` | `whatsapp` | `marketplace` | `mercadolibre` | `presencial`), `subtotal_cents`, `shipping_cents`, `discount_cents`, `total_cents`, `shipping_method` (`pickup` | `local_delivery` | `parcel`), `shipping_address jsonb`, `tracking_code?`, `notes`, `public_token` (para seguimiento de invitados).
- `order_items`: `variant_id`, `qty`, `params jsonb`, `model_version_id` (versión exacta para reimprimir igual), `unit_price_cents`, `unit_cost_cents` (costo calculado al vender), `fulfillment` (`from_stock` | `print`).
- `payments`: `order_id`, `provider` (`mercadopago` | `cash` | `transfer_manual`), `provider_order_id`, `provider_payment_id`, `method` (`card` | `oxxo` | `spei` | ...), `status`, `amount_cents`, `ticket_url?`, `expires_at?`, `raw jsonb`.
- `print_jobs` (cola de impresión física): `order_item_id?` (o interno para stock), `model_version_id`, `slice_result_id`, `qty`, `status` (`queued` | `printing` | `done` | `failed` | `cancelled`), `spools_used jsonb`, `started_at`, `finished_at`, `failure_reason?`.

### 4.6 Sistema

- `jobs` (cola del worker): `type` (§10), `payload jsonb`, `status` (`queued` | `running` | `succeeded` | `failed`), `attempts`, `max_attempts`, `locked_by`, `locked_at`, `result jsonb`, `error`, `priority`, `requested_by`.
- `settings` (clave-valor tipado con Zod): costos (§9), datos del negocio, envíos, textos legales.
- `site_content`: CMS ligero de la landing (§5.4).

---

## 5. Landing pública

### 5.1 Dirección de diseño

**Tema:** el mundo material de la impresión FDM: líneas de capa, carretes de filamento, las 4 ranuras del AMS, la placa de impresión. No es una tienda de regalos genérica ni un SaaS.

**Audiencia:** personas en México que buscan un regalo personalizado (temporadas), reposteras (cortadores) y quien necesita una pieza a medida. Compran desde el celular, muchas veces desde un enlace de Marketplace o de un Reel.

**Trabajo principal de la página:** que el visitante vea **su propio texto convertido en un objeto** en segundos y llegue al carrito con ese objeto.

#### Lo memorable (aquí va toda la audacia; lo demás queda sobrio)

El hero **es el personalizador**. Un objeto 3D real del catálogo (lo elige el admin, p. ej. el adorno navideño en noviembre y diciembre) aparece al cargar la página **imprimiéndose capa por capa**: un plano de corte sube por el modelo en ~1.6 s y se ven las líneas de capa. Junto a él hay un campo "Escribe un nombre" y las muestras de color. Al escribir, el texto del modelo cambia al instante y la animación de capas se repite solo en la zona que cambió. Con `prefers-reduced-motion` no hay animación: aparece el objeto completo.

#### Tokens

Color (los de la marca Eje Z Craft: marino, naranja y crema, medidos en el logotipo; una sola paleta para la tienda y el panel, ver `docs/decisiones/0007-sistema-de-diseno.md`, que reemplaza la base fría `placa` / `grafito` / `cobalto` de la primera versión de esta spec):

| Token            | Hex       | Uso                                                 |
| ---------------- | --------- | --------------------------------------------------- |
| `marino`         | `#0B1B35` | Texto principal y superficies oscuras               |
| `crema`          | `#FBECD5` | Fondo general y texto sobre marino                  |
| `naranja`        | `#FB7503` | Acción primaria (botones) y acentos sobre marino    |
| `naranja-oscuro` | `#A84C06` | Acento de texto sobre fondo claro                   |
| `pizarra`        | `#52607A` | Texto secundario, iconos                            |
| `linea`          | `#DDCBAF` | Bordes y divisores (solo donde separan información) |
| `blanco`         | `#FFFFFF` | Superficies de producto y panel del personalizador  |

Variantes de apoyo: `marino-2` `#12243F`, `marino-3` `#1F3452`, `crema-2` `#C6BEB2` y `naranja-vivo` `#FF8F2E` (hover y foco sobre marino). Sobre naranja el texto va en marino, nunca en blanco; el naranja de marca no se usa como texto sobre fondo claro. El panel lleva el menú marino y `marino` como color primario.

Marca: nombre «Eje Z Craft», lema «Tu imaginación en otra dimensión.» y logotipo del colibrí que imprime la Z (`apps/web/lib/store/brand.ts`, `components/brand/logo.tsx`).

Los **colores de producto no son tokens de UI**: las muestras de color salen de la tabla `filaments` (solo los marcados `is_available_for_customers` y con stock). La página muestra los colores reales que tenemos en el taller.

Tipografía: **Plus Jakarta Sans** (variable, eje `wght` 200–800, redonda y cursiva), una sola familia para la tienda y el panel (`docs/decisiones/0008-tipografia-hero-y-fotos-marino.md`, que reemplaza a Archivo con el display expandido):

- Display: `wght` 800, interletra −0.03em, interlineado 1.05, líneas equilibradas. En titulares y títulos de sección.
- Cursiva gruesa: solo en el nombre de la marca y en el lema, como en el logotipo.
- Títulos de producto: `wght` 700.
- Cuerpo: `wght` 400, 17 px en móvil y 18 px en escritorio, `line-height` 1.55, líneas ≤ 70 caracteres.
- Precios y datos: `font-variant-numeric: tabular-nums`, misma familia (sin monoespaciada).
- Escala modular 1.25: 14 · 17.5 · 22 · 27 · 34 · 43 · 54 px (el display del hero llega a 54–72 px con `clamp`).

Forma: radios con jerarquía, no uno solo para todo. Fotos de producto 6 px, botones 999 px (píldora, como el corte de un carrete), panel del personalizador 14 px. Sin sombras genéricas: la profundidad la da el 3D, no las tarjetas.

#### Layout

Hero (escritorio). Texto alineado a la izquierda, objeto a la derecha y más grande que el texto:

```
┌─────────────────────────────────────────────────────────────┐
│ logo        Catálogo  Temporada  Pedidos especiales   🛒  ☺ │
├──────────────────────┬──────────────────────────────────────┤
│ Titular display      │                                      │
│ (2 líneas máx.)      │        [ objeto 3D imprimiéndose ]   │
│ Subtítulo 1 línea    │                                      │
│                      │                                      │
│ ┌ Escribe un nombre ┐│                                      │
│ └───────────────────┘│   ● ● ● ●  colores reales en stock   │
│ [Agregar al carrito] │   $189 · listo en 2 días             │
└──────────────────────┴──────────────────────────────────────┘
```

Móvil: el objeto arriba (60% del alto de la pantalla), el campo y el botón fijos en la parte inferior del hero, al alcance del pulgar.

Catálogo: rejilla asimétrica. Los destacados (`is_featured`) ocupan 2 columnas; los demás 1. No son tarjetas idénticas con sombra: foto sobre `blanco`, nombre y precio debajo, sin borde.

```
┌───────────────┬───────┬───────┐
│  destacado    │  p2   │  p3   │
│  (2 col)      ├───────┼───────┤
│               │  p4   │  p5   │
└───────────────┴───────┴───────┘
```

#### Revisión contra los defaults (hecha antes de fijar el plan)

- Se descartó "número grande + etiqueta + degradado" en el hero: el personalizador vivo es lo característico de este negocio.
- Se descartó el fondo crema con serif y acento terracota, y el negro con un acento ácido. La primera versión usaba una base fría (`placa` con `cobalto`); al definirse la marca, todo el sitio pasó a marino, naranja y crema (decisión 0007). Sigue sin serif: Plus Jakarta Sans (decisión 0008).
- Se descartaron las tarjetas SaaS idénticas: el catálogo usa una rejilla asimétrica guiada por `is_featured`.
- Prohibido en la landing: etiquetas en mayúsculas sobre los títulos, resaltar una sola palabra del titular en otro color, separadores "A · B · C" decorativos, flechas "→" en botones, numeración 01/02/03 (excepto en "Cómo funciona", que sí es una secuencia), animaciones de aparición en cada sección.

### 5.2 Secciones de la home (orden y visibilidad configurables en admin)

1. **Hero personalizador** (§5.1). Configurable: producto/variante, titular, subtítulo, texto por defecto, colores permitidos. Modo alterno: imagen o time-lapse en video si no hay producto personalizable activo.
2. **Temporada activa**: la colección con `starts_at ≤ hoy ≤ ends_at` y la mayor prioridad. Banner + 4–8 productos.
3. **Lo más pedido**: productos con `is_featured`, ordenados por `featured_sort`.
4. **Cómo funciona** (secuencia real de 4 pasos): eliges, personalizas y ves la vista previa, pagas (tarjeta, OXXO o SPEI), lo imprimimos y lo recoges o te lo enviamos.
5. **Del taller**: un párrafo sobre quién hace las piezas y un time-lapse real de la impresora (`product_images.kind = 'timelapse'`), video corto en bucle silenciado y con carga diferida. Prueba de que se fabrica aquí. Los datos de la impresora, los materiales y los colores no van aquí: salen en las preguntas (decisión 0008).
6. **Pedidos especiales**: "Sube tu archivo o una foto y te cotizamos". Formulario: archivo STL/3MF/STEP o imagen, descripción, contacto. Crea un `lead` y un job de cotización por volumen (§9.3).
7. **Preguntas frecuentes**: tiempos, envíos, cuidados (editables), más tres respuestas generadas con los datos del taller: materiales, colores e impresora.
8. **Pie**: WhatsApp, redes, dirección o zona de entrega, políticas.

### 5.3 Páginas

| Ruta                                                          | Contenido                                                                                                                                                                                            |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`                                                           | Home (§5.2)                                                                                                                                                                                          |
| `/catalogo`                                                   | Rejilla con filtros: categoría, colección, precio, "listo para entregar" vs "bajo pedido". Ordenar: destacados, precio, nuevos                                                                       |
| `/catalogo/[categoria]`                                       | Igual, filtrado                                                                                                                                                                                      |
| `/temporada/[slug]`                                           | Colección                                                                                                                                                                                            |
| `/p/[slug]`                                                   | Ficha: galería (fotos, render, time-lapse), visor 3D si hay modelo, selector de variante, personalizador si `customizable`, precio en vivo, disponibilidad, tiempo de entrega, materiales y cuidados |
| `/carrito`, `/checkout`                                       | Carrito y pago (§11)                                                                                                                                                                                 |
| `/pedido/[number]?t=token`                                    | Seguimiento público de un pedido                                                                                                                                                                     |
| `/cuenta/*`                                                   | Pedidos, direcciones, diseños guardados, perfil                                                                                                                                                      |
| `/pedidos-especiales`                                         | Formulario del §5.2-6                                                                                                                                                                                |
| `/aviso-de-privacidad`, `/terminos`, `/envios-y-devoluciones` | Textos legales editables                                                                                                                                                                             |

### 5.4 Qué se controla desde el admin (CMS ligero)

`site_content` guarda bloques tipados (Zod) por sección: visibilidad, orden, textos, producto del hero, colores permitidos, banner de temporada, FAQ y anuncio superior (p. ej. "Pedidos para Navidad hasta el 18 de diciembre"). Cada producto tiene `is_visible_in_store`, `is_featured` y `featured_sort`. Los cambios se publican con `revalidateTag` (sin redeploy) y hay vista previa en modo borrador antes de publicar.

### 5.5 Disponibilidad visible al cliente

- `fulfillment = stock` con `qty_on_hand - qty_reserved > 0`: "Listo para entregar".
- `made_to_order`, o personalizado: "Se imprime para ti: listo en N días" (`lead_time_days` + carga de la cola).
- Sin stock y sin opción bajo pedido: "Agotado" + botón "Avísame".
- Las muestras de color solo muestran filamentos con stock suficiente para el pedido (gramos del `slice_result` de referencia × cantidad).

### 5.6 Personalizador

- El manifiesto (§8.3) define qué parámetros puede tocar el cliente (`customer_editable`) y sus límites (largo del texto, rango de tamaño, colores permitidos).
- **Vista previa en el navegador:** el texto se genera en cliente con la misma fuente del modelo (troika-three-text o `TextGeometry` sobre el contorno del template). Es una aproximación visual instantánea. La geometría final la genera el worker.
- **Precio estable:** como los límites están acotados, el precio de una variante personalizable es el de su `slice_result` de referencia (peor caso dentro de los límites). Al pagar, se encola la generación del 3MF final y su rebanado; si el costo real supera el de referencia en más del umbral configurado (p. ej. 15%), se marca para revisión en el admin y no se le cobra más al cliente.
- Al agregar al carrito se guarda `params` + `preview_png`.

### 5.7 Calidad

- SEO: metadatos por página, OG image generada por producto, JSON-LD `Product` y `Offer`, sitemap y robots.
- Rendimiento: el hero renderiza en servidor un póster (PNG del render) y el canvas 3D se hidrata después, con carga diferida de three.js. Imágenes con `next/image`, AVIF/WebP.
- Accesibilidad: foco visible (`marino` sobre claro, `naranja-vivo` sobre marino), contraste AA, el visor tiene descripción textual y controles por teclado, y toda la compra se puede hacer sin el 3D.
- Analítica: eventos `hero_customize`, `add_to_cart`, `begin_checkout`, `purchase` (Vercel Analytics o PostHog).

---

## 6. Autenticación y CRUD de usuarios

### 6.1 Clientes

- Registro e inicio de sesión: correo + contraseña, enlace mágico y Google (Supabase Auth).
- Recuperar contraseña, verificar correo, cambiar correo y borrar cuenta (con anonimización de pedidos, no borrado).
- Compra como invitado: correo + teléfono; al terminar se ofrece crear cuenta y se ligan los pedidos por correo verificado.
- Rutas: `/login`, `/registro`, `/recuperar`, `/restablecer`, `/cuenta/*`.

### 6.2 Equipo

- No hay registro público para el equipo: solo **invitación** desde el admin (`owner`/`admin`), con rol asignado.
- MFA TOTP obligatorio para `owner` y `admin`; recomendado para los demás.
- `/admin/usuarios`: lista con búsqueda y filtro por rol y estado; **invitar**, **editar** (nombre, teléfono, rol), **desactivar/reactivar** (bloquea el acceso sin borrar), **reenviar invitación**, **forzar cierre de sesión** y **eliminar** (solo usuarios sin actividad registrada; si la tienen, se desactiva).
- Reglas: no se puede quitar el último `owner`; un usuario no puede cambiar su propio rol; todo cambio va a `audit_log`.
- `/admin/clientes`: ver y editar datos de contacto, ver pedidos, notas internas; no se ven contraseñas ni datos de tarjeta (nunca se guardan).

### 6.3 Implementación

- `@supabase/ssr` con cookies; middleware de Next.js protege `/admin/**` y `/cuenta/**`.
- El rol vive en `profiles.role` y se expone en el JWT mediante un _custom access token hook_ para que las políticas RLS lo lean sin JOIN.
- Las acciones administrativas sobre `auth.users` (invitar, desactivar) se hacen en Server Actions con la service role, nunca desde el cliente.

---

## 7. Panel admin: comercial

### 7.1 Dashboard

Ventas de hoy, la semana y el mes; pedidos por estado; cola de impresión (horas pendientes); stock bajo (producto terminado y filamento por debajo del mínimo); margen real del mes (precio − costo calculado); próximas fechas de temporada con días restantes.

### 7.2 Productos

- CRUD de productos, variantes, categorías y colecciones, con imágenes (subida, orden, alt).
- Ligar una variante a una `model_version` y a un `slice_result` de referencia. La ficha muestra **costo, precio y margen** con alerta si el margen es menor al mínimo configurado.
- Botón **"Generar descripción y fotos"**: la IA redacta la descripción, el título SEO y las variantes de copy para Marketplace y Mercado Libre a partir del manifiesto y los renders.
- No se puede publicar un producto cuyo modelo tenga licencia `nc` o `unknown` (bloqueo duro con mensaje explicando por qué).

### 7.3 Inventario

- **Producto terminado:** existencias por variante y combinación de colores, ajustes con motivo y libro de movimientos.
- **Filamento:** catálogo (`filaments`) y carretes (`spools`). Alta de carrete por compra (costo y gramos); el costo por gramo se calcula del carrete. Mínimos por color con alerta. Vista "AMS actual": qué carrete está en cada ranura.
- Al marcar un `print_job` como `done` se descuentan los gramos del `slice_result` (modelo + purga, por ranura) de los carretes asignados. `failed` también descuenta (con los gramos estimados hasta la falla, editables) y queda registrado como merma.

### 7.4 Pedidos

Máquina de estados:

```
pending_payment ──pago confirmado──▶ paid ──▶ in_queue ──▶ printing ──▶ post_processing ──▶ ready
      │                                 │                                              │
      └──expira (OXXO/SPEI)──▶ expired  └──▶ cancelled ──▶ refunded         ready ──▶ shipped ──▶ delivered
                                                                            ready ──▶ picked_up
```

- Las transiciones se validan en el servidor (función SQL o Server Action), quedan en `audit_log` y disparan notificaciones (§12).
- Los artículos `from_stock` reservan existencias al pagarse; los `print` generan `print_jobs` automáticamente.
- Vista de detalle: artículos con su vista previa y parámetros, enlace a la versión del modelo en el Lab, descarga del 3MF listo para Bambu Studio, pagos, notas y línea de tiempo.
- Alta manual de pedidos para ventas por WhatsApp o en persona (con canal).

### 7.5 Cola de impresión

Tablero por estado (`queued` → `printing` → `done`/`failed`) con: horas estimadas, colores necesarios y si están en el AMS, agrupación sugerida de trabajos que comparten colores (menos cambios de carrete) y botón "Descargar 3MF".

### 7.6 Ventas y reportes

Ventas por periodo, canal, producto y método de pago; costo vs precio vs margen; gramos consumidos por material; exportación CSV (para el contador).

### 7.7 Configuración

Datos del negocio, zona horaria, envíos (recoger, entrega local con costo por zona, paquetería), costos y precios (§9), proveedor y modelo de IA, credenciales de Mercado Pago (solo `owner`), plantillas de correo, textos legales.

### 7.8 Calculadora de costos

`/admin/calculadora`, para todo el equipo. Cotiza una pieza sin pasar por el Lab: se escriben los gramos y el tiempo que da Bambu Studio y devuelve costo, precio sugerido y ganancia (en pesos y en porcentaje) por canal con la fórmula del §9.2 a la vista (la general en cada bloque y, en el resultado, con los números sustituidos).

- Entradas: hasta 4 colores (pieza y purga en gramos, costo por kg), merma, horas y minutos, piezas iguales, consumo en watts, precio del kWh, tarifa de máquina por hora (luz + uso de la impresora), minutos de diseño y postproceso, extras (empaque, herrajes, otros), licencia, margen, precio mínimo y redondeo.
- Arranca con los valores de `settings.pricing`. Lo que se cambia en la calculadora no se guarda: sirve para probar escenarios.
- Usa el mismo motor que los precios sugeridos de producto (`lib/pricing`), así que no puede dar una cifra distinta.

### 7.9 Secciones ocultas

`apps/web/lib/admin/features.ts` apaga secciones del panel sin borrarlas. Hoy el Lab (§8) está oculto (`lab: false`): no aparece en el menú, el dashboard ni la configuración, pero sus rutas siguen funcionando (decisión 0007).

---

## 8. Lab

### 8.1 Biblioteca de modelos

- Lista con búsqueda, etiquetas, tipo de origen, licencia y miniatura. Filtros "con producto ligado" y "sin plantillizar".
- **Alta de modelo** por tres vías:
  1. Subir archivo (STL, 3MF, STEP, OBJ).
  2. Plantilla paramétrica de printlab (se registra por nombre del generador y su esquema de parámetros).
  3. Imagen → 3D vía API externa (job `image_to_3d`); entra con licencia `own` y origen `ai_generated`.
- Al subir, el worker ejecuta `analyze_mesh`: caja contenedora, volumen, triángulos, manifold, si cabe en 256³, paredes delgadas aproximadas, y genera GLB de vista previa + render PNG.
- Campos de licencia obligatorios para modelos de terceros: tipo, URL de origen, autor y texto de atribución (para CC BY).

### 8.2 Visor

- three.js: órbita, zoom, encuadre automático, caja de 256³ visible, ejes, regla de medición punto a punto, corte por plano (ver interiores), colores por parte según el `filament_map`, alternar malla y aristas.
- Comparar versiones: antes y después lado a lado o superpuestas.
- Muestra advertencias del análisis (no manifold, no cabe, voladizos > 45° si se calculan).

### 8.3 Manifiesto del modelo

Es el contrato entre el modelo, el formulario de edición, el personalizador de la tienda y la IA. Se crea al "plantillizar" un modelo (una vez) y se versiona con él.

```json
{
  "schema": 1,
  "kind": "parametric",
  "generator": "printlab.adorno_nombre",
  "units": "mm",
  "parts": [
    { "id": "base", "label": "Base", "default_filament": "pla-blanco" },
    { "id": "texto", "label": "Texto", "default_filament": "pla-rojo" }
  ],
  "color_mode": "per_part",
  "params": {
    "nombre": {
      "type": "string",
      "min_len": 1,
      "max_len": 12,
      "customer_editable": true,
      "charset": "letters_es_spaces"
    },
    "fuente": {
      "type": "enum",
      "values": ["Archivo Black", "Pacifico"],
      "customer_editable": false
    },
    "diametro": {
      "type": "number",
      "min": 60,
      "max": 110,
      "step": 5,
      "default": 80,
      "customer_editable": true
    },
    "agujero_colgar": { "type": "boolean", "default": true }
  },
  "text_zones": [{ "id": "nombre", "part": "texto", "param": "nombre", "min_letter_height_mm": 6 }],
  "constraints": { "max_colors": 4, "min_wall_mm": 1.2, "fits_build_volume": true }
}
```

Para mallas (`kind: "mesh"`) el manifiesto lista partes (cuerpos del 3MF), `color_mode` (`per_part` o `by_height` con alturas de cambio) y operaciones permitidas (`scale`, `add_text`, `add_hole`). No hay `params` de forma.

### 8.4 Operaciones de edición

Todas son **deterministas, validadas y ejecutadas por el worker**. Cada edición aceptada crea una nueva `model_version` con `change_summary`.

| Operación                  | Aplica a                                                             | Notas                                                                         |
| -------------------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `set_params`               | paramétrico                                                          | Regenera con printlab                                                         |
| `set_text`                 | paramétrico (zona de texto); malla si el texto es una parte separada | En malla: borra la parte de texto y genera otra                               |
| `set_part_filament`        | todos                                                                | Cambia el `filament_map`; no toca la geometría                                |
| `set_color_layers`         | malla `by_height`                                                    | Lista de alturas → filamento                                                  |
| `scale`                    | todos                                                                | Uniforme o por eje; vuelve a validar que quepa                                |
| `rotate` / `place_on_face` | todos                                                                | Orientación sugerida para imprimir                                            |
| `add_text`                 | malla                                                                | Unión o resta booleana (manifold3d), fuente del repo, posición sobre una cara |
| `add_hole`                 | malla                                                                | Agujero para colgar o imán (diámetro + tolerancia del perfil)                 |
| `repair`                   | malla                                                                | Cerrar huecos, unificar normales, volver manifold                             |
| `split_by_color`           | malla                                                                | Separar cuerpos desconectados en partes                                       |

Validaciones comunes después de cada operación: manifold, cabe en 256³, ≤ 4 colores (avisa si hace falta cambio manual de carrete), altura mínima de letra, grosor mínimo de pared y que los filamentos existan y tengan stock.

### 8.5 Edición por formulario

El formulario se genera del manifiesto (tipos → controles). Muestra la vista previa (aproximada en cliente cuando se puede, real cuando el worker termina), el costo actualizado y los botones **Guardar como versión**, **Descartar** y **Guardar como variante de producto**.

### 8.6 Asistente de IA del Lab

Chat a la derecha del visor. Ejemplo: "cámbiale el nombre a Sofía, letras en rojo y 10% más grande".

- **Principio:** la IA no toca geometría. Solo llama herramientas que se traducen a operaciones del §8.4. El servidor valida con Zod y con el manifiesto antes de encolar nada.
- **Contexto que recibe:** manifiesto, filamentos disponibles con stock (id, nombre, hex), perfil de impresión, último `slice_result` y el render actual (imagen).
- **Herramientas (v1):**
  - `get_model_state()`: manifiesto, parámetros actuales y filament_map.
  - `list_filaments({material?})`: con stock.
  - `set_params({params})`
  - `set_text({zone, text})`
  - `set_part_filament({part, filamentId})`
  - `scale({factor | x,y,z})`
  - `add_text({text, face, size_mm, mode: "emboss"|"engrave"})`
  - `add_hole({diameter_mm, position})`
  - `quote({profileId?, qty?})`: encola el rebanado y devuelve el costo cuando termina.
  - `render_preview()`: devuelve el PNG nuevo para que la IA verifique su propio cambio.
- **Flujo:** la IA propone y llama herramientas → se crea un borrador (no una versión) → el worker aplica los cambios → el visor muestra antes y después + costo → el humano pulsa **Aceptar** (crea versión) o **Deshacer**. La IA nunca acepta por su cuenta.
- **Bucle de verificación:** tras aplicar, el servidor le pasa a la IA el render nuevo; si detecta texto cortado o fuera de la cara, lo dice y propone el ajuste.
- **Cambios de forma (v1.1, detrás de una bandera):** la herramienta `generate_code({brief})` permite a la IA escribir código build123d. Se ejecuta en un contenedor aislado (sin red, 60 s de límite, 2 GB de RAM), pasa las mismas validaciones y siempre requiere revisión humana.
- **Proveedor:** configurable en `settings` (xAI, Anthropic, OpenAI) vía AI SDK. Se registra el costo por mensaje en `lab_messages`. Hay un conjunto de 20 casos de prueba (petición → herramientas esperadas) para comparar proveedores antes de cambiar.

### 8.7 Filamentos, cantidades y costo

Panel fijo bajo el visor:

| Parte | Ranura | Filamento  | Modelo (g) | Purga (g) | Costo | Stock   |
| ----- | ------ | ---------- | ---------- | --------- | ----- | ------- |
| Base  | 1      | PLA Blanco | 11.4       | 0.0       | $…    | ✓ 640 g |
| Texto | 2      | PLA Rojo   | 2.1        | 3.8       | $…    | ⚠ 45 g  |

Debajo: tiempo de impresión, total de gramos, **costo desglosado** (§9) y **precio sugerido** por canal. Si el modelo está ligado a una variante, se compara con el precio publicado y se muestra el margen real.

Cantidad: un selector "imprimir N piezas" recalcula. En v1 es lineal (N × una pieza); en v2 se rebanan placas con varias piezas, donde la purga se reparte.

### 8.8 Rebanado

- Job `slice` con `model_version_id`, `print_profile_id`, `filament_map` y `params_hash`. Se cachea por esa combinación: si ya existe, no se vuelve a rebanar.
- OrcaSlicer CLI en Docker con versión fijada, `xvfb-run`, perfiles de máquina/proceso/filamento resueltos (JSON completos, no deltas con `inherits`). Salida: `.gcode.3mf`; se leen `Metadata/slice_info.config` (gramos por filamento y tiempo) y los comentarios del G-code como respaldo.
- Perfil P2S: si la versión fijada de OrcaSlicer no lo trae, se exportan los perfiles desde Bambu Studio y se versionan en el repo del worker.
- Calibración: la tabla `slice_results` guarda la estimación; `print_jobs` guarda la realidad (gramos pesados, opcional). Un reporte compara ambos para ajustar la merma.

---

## 9. Motor de costos y precios

### 9.1 Configuración (`settings.pricing`)

| Campo                         | Ejemplo                                     | Nota                                                                              |
| ----------------------------- | ------------------------------------------- | --------------------------------------------------------------------------------- |
| `machine_rate_cents_per_hour` | 1,500                                       | Tarifa todo incluido ($15/h: luz + uso de la impresora). Se recalcula al guardar: desgaste + watts ÷ 1,000 × kWh |
| `printer_power_watts`         | 150                                         | Consumo promedio al imprimir (confirmar con un medidor)                           |
| `electricity_cents_per_kwh`   | 300                                         | Precio de la luz por kWh (viene en el recibo)                                     |
| `machine_wear_cents_per_hour` | 1,455                                       | Desgaste (boquilla, placa, mantenimiento) + amortización, sin la luz              |
| `labor_rate_cents_per_min`    | 300                                         | Diseño y postprocesado                                                            |
| `default_post_minutes`        | 5                                           | Por pieza (despegar, limpiar, revisar)                                            |
| `waste_pct`                   | 8                                           | Merma general de filamento sobre el total (fallas, pruebas)                       |
| `margin_pct`                  | 120                                         | Sobre el costo                                                                    |
| `min_order_cents`             | 9,900                                       | Precio mínimo                                                                     |
| `channels`                    | `{web: 0, mercadolibre: X, marketplace: 0}` | Comisión % por canal (confirmar la tarifa vigente de cada plataforma)             |
| `rounding`                    | `"to_9"`                                    | Redondeo comercial ($189, $249)                                                   |
| `cost_overrun_review_pct`     | 15                                          | Umbral para revisar pedidos personalizados (§5.6)                                 |

### 9.2 Fórmula

```
filamento   = Σ_ranuras (model_g + purge_g) × costo_g(filamento) × (1 + waste_pct)
máquina     = (print_seconds / 3600) × machine_rate
  energía   = (print_seconds / 3600) × (printer_power_watts / 1000) × electricity_per_kwh
  desgaste  = máquina − energía
trabajo     = (design_min + post_min) × labor_rate
licencia    = costo_licencia_por_unidad (si aplica)
extras      = empaque + herrajes + otros, por unidad (solo en la calculadora, §7.8)
costo       = filamento + máquina + trabajo + licencia + extras
precio_base = max(costo × (1 + margin_pct), min_order)
precio      = redondeo(precio_base / (1 − comisión_canal))
```

`costo_g` sale del filamento (`cost_per_kg_cents / 1000`); si se prefiere, del carrete abierto (costo real de compra). El "precio por gramo" simple es un caso particular (máquina y trabajo en 0).

Implementación: `apps/web/lib/pricing` en TypeScript puro, sin dependencias, con pruebas unitarias tabulares. El worker no calcula precios: solo devuelve gramos y tiempo.

### 9.3 Cotización instantánea (sin rebanar)

Para "Pedidos especiales" y como respuesta rápida en el Lab mientras termina el rebanado: `g ≈ volumen_cm3 × densidad × factor_relleno(perfil)`, con `factor_relleno` calibrado a partir de los `slice_results` reales (regresión simple por perfil). Se muestra como rango (±20%) y se marca "estimado".

---

## 10. Worker

- Proceso Python de larga vida en Docker (VPS o la PC del taller). Toma jobs con una función RPC `claim_job(worker_id, types[])` que usa `SELECT … FOR UPDATE SKIP LOCKED`, y escucha Realtime para despertar sin esperar al siguiente sondeo.
- Reintentos con backoff (`max_attempts` 3), límite de tiempo por tipo, heartbeat en `locked_at`; un job sin heartbeat por más de 5 min vuelve a `queued`.
- Los archivos se leen y escriben en Supabase Storage (buckets privados `models`, `slices`, `renders`; público `store-media`).
- Tipos de job:

| Tipo                  | Entrada                         | Salida                                             |
| --------------------- | ------------------------------- | -------------------------------------------------- |
| `analyze_mesh`        | archivo                         | bbox, volumen, manifold, GLB, PNG                  |
| `generate_parametric` | generador + params              | 3MF + GLB + PNG + manifiesto                       |
| `apply_edit`          | versión + operaciones           | 3MF borrador + GLB + PNG + validaciones            |
| `slice`               | versión + perfil + filament_map | `slice_result`                                     |
| `render`              | versión + cámara                | PNG para tienda, OG o IA                           |
| `image_to_3d`         | imagen + proveedor              | malla → `analyze_mesh` → `repair`                  |
| `run_generated_code`  | código build123d                | igual que `generate_parametric`, en sandbox (v1.1) |
| `order_finalize`      | order_item                      | 3MF final + rebanado + comparación de costo (§5.6) |

- El worker usa la service role de Supabase. Va en una red privada y no expone puertos.

---

## 11. Pagos (Mercado Pago, Checkout API)

- Métodos: tarjeta de crédito/débito (formulario de MercadoPago.js), OXXO (`payment_method.id = "oxxo"`, `type = "ticket"`) y transferencia SPEI (`payment_method_id = "clabe"`). Para OXXO y SPEI se redirige o se muestra el `ticket_url` con la referencia.
- Flujo: el checkout valida el carrito y los precios en el servidor → crea `order` (`pending_payment`) → crea la orden de pago en Mercado Pago con `external_reference = order.id` → webhook firmado actualiza `payments` y la orden. El webhook es idempotente (por `provider_payment_id`) y verifica la firma.
- Expiración: pedidos OXXO/SPEI no pagados pasan a `expired` al vencer; se liberan las reservas de stock.
- Pago manual (efectivo o transferencia directa) registrado por `ventas`/`admin` con comprobante.
- Nunca se guardan datos de tarjeta.

---

## 12. Notificaciones

- Correo (v1): pedido recibido, instrucciones de pago OXXO/SPEI, pago confirmado, en impresión (con time-lapse si hay), listo para recoger, enviado (guía), entregado.
- WhatsApp (fase posterior): WhatsApp Business Cloud API con plantillas aprobadas para los mismos eventos; opt-in del cliente en el checkout.
- Internas: pedido pagado, stock bajo, job fallido y pedido que superó el umbral de costo (correo o Telegram para el equipo).

---

## 13. Seguridad

- RLS activado en **todas** las tablas; política por rol. Pruebas de RLS en CI (consultas con JWT de cada rol).
- Service role solo en Server Actions/Route Handlers del servidor y en el worker. Nunca en el cliente.
- Subidas: tipos permitidos, tamaño máximo (100 MB para modelos, 10 MB para imágenes), nombres generados por el servidor y URLs firmadas de corta duración.
- Código generado por IA (v1.1): sandbox sin red ni secretos, con límites de CPU, RAM y tiempo.
- Prompts de la IA: el texto del cliente (nombres, descripciones) entra como dato, nunca como instrucción; las herramientas validan todo.
- Rate limit en login, registro, pedidos especiales y endpoints de IA.
- Webhooks con verificación de firma. CSP estricta en la tienda. Cabeceras de seguridad por defecto.
- Aviso de privacidad conforme a la LFPDPPP (revisarlo con un asesor legal).

---

## 14. Requisitos no funcionales

- Rendimiento de la tienda: LCP < 2.5 s y CLS < 0.1 en móvil; JS inicial de la home < 180 KB sin el chunk de three.js (que se carga diferido).
- Disponibilidad: si el worker está caído, la tienda vende con normalidad (precios de referencia ya calculados) y los jobs esperan en la cola.
- Accesibilidad: WCAG 2.1 AA en tienda y admin.
- Pruebas: motor de costos 100% cubierto; E2E de compra con tarjeta de prueba y OXXO; E2E del Lab (subir → analizar → editar → rebanar); pytest de cada tipo de job con fixtures.
- Entornos: `local` (Supabase CLI), `staging` y `production`, con migraciones en CI.
- Respaldos: los automáticos de Supabase + exportación semanal del bucket `models`.

---

## 15. Decisiones abiertas

1. Dónde corre el worker: VPS (siempre encendido) o la PC del taller (gratis, pero depende de que esté prendida). Recomendado: VPS chico desde el inicio.
2. Proveedor de IA por defecto para el Lab: decidir con el conjunto de 20 casos del §8.6.
3. Envíos por paquetería: integrar un agregador o cotizar a mano en v1.
4. Proveedor de imagen→3D (Meshy, Tripo u otro): decidir cuando se implemente esa fase, con precios del momento.
5. Facturación: confirmar con el contador el régimen y si se necesita emitir CFDI desde v1.
6. Nombre y marca de la tienda (afectan el logo y el texto del hero).
