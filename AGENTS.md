# AGENTS.md

Guía para agentes de código (Cursor, Claude Code, Codex, etc.) y para personas nuevas en el repo. Explica de qué va el sistema, cómo está organizado y qué reglas no se rompen. El detalle funcional está en `spec.md` y el plan de trabajo en `task.md`.

---

## Qué es este sistema

Somos un negocio de **impresión 3D bajo pedido en México**, con una sola impresora: Bambu Lab P2S Combo (AMS 2 Pro con 4 ranuras de filamento, volumen de 256 × 256 × 256 mm). Vendemos productos personalizados (adornos y llaveros con nombre, litofanías, cortadores de galletas, refacciones a medida) por nuestro sitio, redes sociales, Facebook Marketplace y Mercado Libre.

Nuestra ventaja es usar código e IA para personalizar, cotizar y operar más rápido que la competencia, que cotiza a mano por WhatsApp. Este repo es el sistema que lo hace posible. Tiene tres caras:

1. **Tienda pública (landing):** catálogo, personalizador con vista previa 3D, carrito y pago con tarjeta, OXXO o SPEI. Lo que se muestra se controla desde el admin.
2. **Admin comercial:** productos, inventario (producto terminado y filamento), pedidos, cola de impresión, calculadora de costos, ventas, clientes, usuarios y contenido de la landing. El blog (`/blog` y `/admin/blog`) está apagado con `adminFeatures.blog` en `apps/web/lib/admin/features.ts`: en `false` no se muestran sus enlaces ni entra al sitemap; las rutas siguen.
3. **Lab:** biblioteca de modelos 3D, visor, edición (texto, color, tamaño, parámetros), asistente de IA que edita con lenguaje natural, y cálculo exacto de filamento, tiempo y costo a partir del rebanado real. **Hoy está oculto en el panel** (`adminFeatures.lab` en `apps/web/lib/admin/features.ts`); sus rutas y su código siguen ahí.

Lo que **no** hace: no envía trabajos a la impresora. Se imprime desde Bambu Studio o Bambu Handy con el 3MF que genera el sistema.

---

## Arquitectura en una vista

```
Navegador ──▶ Next.js 16 en Vercel (tienda, admin, Lab, API, IA)
                 │
                 ▼
              Supabase (Postgres + RLS, Auth, Storage, Realtime, tabla `jobs`)
                 │
                 ▼
              Worker Python en Docker (printlab, trimesh, manifold3d, OrcaSlicer CLI)
```

- La web nunca hace trabajo pesado de 3D: encola un job en `jobs` y escucha su estado con Realtime.
- El worker toma jobs con `claim_job` (`FOR UPDATE SKIP LOCKED`), lee y escribe archivos en Storage, y guarda resultados en la base.
- Los pagos entran por webhooks de Mercado Pago. La fuente de verdad de un pago es el webhook, no la redirección del navegador.

---

## Mapa del repo

```
apps/web/
  app/(store)/          tienda pública
  app/(store)/blog/     notas públicas
  app/(auth)/           login, registro, recuperar contraseña
  app/admin/            panel comercial
  app/admin/blog/       secciones y notas del blog
  app/admin/lab/        Lab (oculto por bandera)
  app/admin/calculadora/ calculadora de costos con fórmulas a la vista
  components/store/     UI de la tienda (diseño propio, sin shadcn)
  components/admin/     UI del admin (shadcn/ui)
  components/brand/     logotipo compartido por tienda, panel y login
  components/three/     visor, personalizador, animación de capas
  lib/admin/features.ts secciones del panel encendidas o apagadas
  lib/pricing/          motor de costos y calculadora (TS puro, sin dependencias)
  lib/ai/               herramientas, prompts y evaluaciones del asistente del Lab
packages/shared/        esquemas Zod, tipos generados de Supabase, enums
services/worker/        worker Python (depende de printlab por git)
supabase/               migraciones, seed, políticas RLS, funciones SQL
spec.md                 qué se construye y por qué
task.md                 fases, tareas, criterios de aceptación
```

`printlab` es un repo aparte que genera modelos paramétricos con build123d y exporta 3MF con una parte por color. El worker lo importa; no copies su código aquí.

---

## Comandos

```bash
pnpm install
supabase start                 # base local
pnpm dev                       # web en http://localhost:3000
pnpm db:types                  # regenera tipos de Supabase en packages/shared
pnpm lint && pnpm typecheck
pnpm test                      # vitest
pnpm test:e2e                  # playwright
pnpm ai:evals                  # evaluación del asistente del Lab por proveedor
pnpm exec supabase test db     # pgTAP: RLS por rol y auditoría de todas las tablas
./scripts/backup.ps1 -Local    # respaldo de la base (restaurar: docs/lanzamiento.md)
k6 run scripts/carga/checkout.js  # prueba de carga (también scripts/carga/webhook.js)

cd services/worker
uv sync
uv run pytest
uv run ruff check
uv run worker profiles --tag 2.5.1   # actualiza perfiles de OrcaSlicer en profiles/
docker compose up worker       # worker con OrcaSlicer + xvfb
docker compose --env-file apps/web/.env.local up -d worker   # con las llaves locales de Supabase
```

Si agregas un comando, documéntalo aquí.

---

## Glosario del dominio

| Término                      | Significado                                                                                                                                                                                                                                             |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **AMS / ranura**             | Alimentador de 4 filamentos de la impresora. Cada parte de un modelo se asigna a una ranura (1–4). Más de 4 colores requiere cambio manual de carrete.                                                                                                  |
| **Purga**                    | Filamento que se desperdicia en cada cambio de color. En piezas chicas multicolor puede pesar más que la pieza. Siempre se cobra.                                                                                                                       |
| **Carrete (`spools`)**       | Rollo físico de filamento con gramos restantes y costo real. Distinto de `filaments`, que es el catálogo de tipos y colores.                                                                                                                            |
| **Modelo / versión**         | `models` es el diseño; `model_versions` son sus estados inmutables. Un pedido apunta a una versión exacta para poder reimprimirlo igual.                                                                                                                |
| **Manifiesto**               | JSON de cada versión que dice qué partes tiene, qué se puede editar (parámetros, zonas de texto, operaciones), qué puede tocar el cliente y con qué límites. Es el contrato entre el modelo, el formulario, el personalizador y la IA (`spec.md` §8.3). |
| **Plantillizar**             | Preparar una vez un modelo (sobre todo de terceros) para que sea editable: separar partes, marcar zonas de texto y escribir su manifiesto.                                                                                                              |
| **Rebanar / `slice_result`** | Pasar el modelo por OrcaSlicer CLI con un perfil. Da gramos por ranura, purga y tiempo. Se cachea por versión + perfil + asignación de filamentos + parámetros.                                                                                         |
| **Precio de referencia**     | El precio de una variante personalizable sale del rebanado del peor caso dentro de los límites del manifiesto, para que el precio no cambie mientras el cliente escribe.                                                                                |
| **Variante**                 | Lo que se vende (SKU con precio). Puede ligarse a una versión de modelo y a un `slice_result` de referencia para calcular el margen.                                                                                                                    |
| **Job**                      | Trabajo asíncrono del worker: `analyze_mesh`, `generate_parametric`, `apply_edit`, `slice`, `render`, `image_to_3d`, `order_finalize`.                                                                                                                  |
| **Print job**                | Distinto de un job: es una impresión física en la cola del taller (`print_jobs`). Al terminar descuenta gramos de los carretes.                                                                                                                         |

---

## Reglas que no se rompen

### Negocio

- **Licencias:** un producto ligado a un modelo con licencia `nc` (NonCommercial) o `unknown` no se puede publicar. CC BY exige mostrar la atribución. No se aceptan personajes, marcas ni logos con licencia sin permiso.
- **Costos siempre completos:** filamento (modelo + purga + merma), máquina, trabajo, licencia y margen. El precio por gramo simple es solo un caso particular de la fórmula (`spec.md` §9).
- **El cliente nunca paga más de lo cotizado.** Si el costo real de un pedido personalizado supera la referencia por encima del umbral, se marca para revisión interna.

### Datos y seguridad

- **RLS activado en todas las tablas.** Toda tabla nueva lleva políticas y pruebas por rol en la misma migración.
- **Service role solo en el servidor** (Server Actions, Route Handlers, worker). Nunca en código que llegue al navegador.
- **Dinero en centavos (`integer`)**, gramos en `numeric(10,2)`, fechas en UTC en la base y mostradas en la zona horaria del negocio.
- **No se borra nada referenciado por un pedido.** Catálogo y modelos usan `archived_at`.
- **Inventario como libro mayor:** todo cambio de existencias o gramos pasa por las funciones SQL (`reserve_stock`, `release_stock`, `consume_filament`) y deja un `inventory_movements`.
- **Estados de pedido** solo cambian con `transition_order`. Nada de `update orders set status = ...` sueltos.
- **Webhooks idempotentes** y con verificación de firma.
- **Migraciones ya aplicadas no se editan.** Se crea una nueva.

### Lab e IA

- **La IA no toca geometría.** Solo llama herramientas que se traducen en operaciones deterministas del worker (`spec.md` §8.4), validadas con Zod y con el manifiesto.
- **La IA nunca acepta cambios por su cuenta.** Crea borradores; una persona pulsa Aceptar para crear la versión.
- El texto escrito por clientes (nombres, descripciones) es dato, nunca instrucción para el modelo.
- El código generado por IA (cuando se active) corre solo en el sandbox sin red.
- El proveedor de IA se elige en `settings`; no lo fijes en el código. Antes de cambiarlo, corre `pnpm ai:evals`.

### Reglas de impresión que validan las operaciones

- Debe caber en 256 × 256 × 256 mm.
- Malla manifold después de cada operación.
- Grosor mínimo de pared y altura mínima de letra según el manifiesto.
- Máximo 4 colores por placa sin intervención manual.

---

## Convenciones de código

- TypeScript estricto, sin `any`. Los esquemas Zod viven en `packages/shared` y se usan en formularios, API, herramientas de IA y validación de `settings`.
- React Server Components por defecto; `"use client"` solo para 3D, formularios interactivos y filtros.
- Lectura de datos en componentes de servidor; mutaciones en Server Actions que validan con Zod y revisan el rol.
- Identificadores de código en inglés; **todo texto visible para el usuario en español de México**, en voz activa y sentence case. Los botones dicen lo que hacen ("Guardar versión", no "Enviar") y el mensaje de confirmación usa el mismo verbo ("Versión guardada").
- Los errores dicen qué pasó y cómo arreglarlo, sin disculpas ni vaguedades: "El texto mide 4 mm de alto; el mínimo para este modelo es 6 mm."
- `lib/pricing` es puro y determinista: sin I/O, sin fechas implícitas, con pruebas tabulares.
- Python del worker: tipado, pydantic para el manifiesto y los payloads, un módulo por tipo de job, pruebas con fixtures de archivos reales.

---

## Diseño de la tienda

La tienda tiene una identidad propia definida en `spec.md` §5.1. Respétala exactamente:

- Marca: **Eje Z Craft**, lema «Tu imaginación en otra dimensión.» (`apps/web/lib/store/brand.ts`). El logotipo se usa con `Logo`, `LogoMark` y `Wordmark` de `components/brand/logo.tsx`; el isotipo solo va sobre marino (en fondo claro, `tile`).
- Tokens: `marino` `#0B1B35`, `crema` `#FBECD5`, `naranja` `#FB7503`, `naranja-oscuro` `#A84C06`, `pizarra` `#52607A`, `linea` `#DDCBAF`, `blanco` `#FFFFFF` (`docs/decisiones/0007-sistema-de-diseno.md`). Los colores de producto salen de la tabla `filaments`, no de los tokens.
- Contraste: sobre `naranja` el texto va en `marino`, nunca en blanco. El naranja de marca no se usa como texto sobre crema o blanco: ahí va `naranja-oscuro` o `marino`. Los errores usan `destructive`.
- El panel lleva el menú lateral marino y `marino` como color primario; el naranja marca, no acciona. Sus páginas se arman con las primitivas de `components/admin/ui/form-controls.tsx` (`PageHeader`, `Card`, `StatCard`, `EmptyState`, `Meter`).
- Tipografía: Plus Jakarta Sans variable (`docs/decisiones/0008-tipografia-hero-y-fotos-marino.md`). El display va en `wght` 800 con interletra apretada; el cuerpo en `wght` 400. La cursiva gruesa es solo para la marca y el lema.
- Fotos: las de estudio llevan fondo marino. Sobre una foto oscura solo se funde marino, nunca crema. El hero funde la foto con una máscara y por eso exige fondo marino.
- Lo memorable es el hero: el objeto 3D imprimiéndose capa por capa y el personalizador vivo. Todo lo demás queda sobrio.
- La portada le habla a quien compra: qué puede pedir, cuánto cuesta y cómo le llega. Milímetros, materiales, impresora y colores cargados van en «Preguntas», no en el hero ni en secciones propias. El hero llena la pantalla exacta y la barra de navegación va encima de él, transparente hasta que la página se mueve.
- Prohibido: etiquetas en mayúsculas sobre los títulos, resaltar una palabra del titular en otro color (excepción: en el hero, el cierre del lema «otra dimensión.» va en naranja; decisión 0010), flechas "→" en botones, numeración 01/02/03 fuera de "Cómo funciona", animaciones de aparición por sección, tarjetas idénticas con sombra gris y cualquier paleta crema con terracota.
- shadcn/ui solo en el admin.
- Calidad mínima: responsive desde 360 px, foco visible, `prefers-reduced-motion`, contraste AA, compra posible sin el 3D.

---

## Cómo trabajar en este repo

1. Lee la sección de `spec.md` que toca tu tarea y la fase correspondiente en `task.md`.
2. Trabaja una fase a la vez. No empieces la siguiente hasta cumplir los criterios de aceptación de la actual.
3. Si la spec no cubre un caso, elige la opción más simple que no rompa las reglas de arriba y déjala anotada en `docs/decisiones/NNNN-titulo.md` (formato ADR corto).
4. Antes de terminar: `pnpm lint && pnpm typecheck && pnpm test` (y `uv run pytest` si tocaste el worker). Las migraciones nuevas traen sus pruebas de RLS.
5. Para integraciones externas (Mercado Pago, OrcaSlicer CLI, WhatsApp Cloud API, proveedores de IA), consulta la documentación oficial vigente antes de escribir las llamadas; cambian seguido.
6. Si algo de la spec parece no ser rentable o técnicamente no conviene, dilo en el PR y propone una alternativa en vez de implementarlo a ciegas.

---

## Fuera de alcance (no lo implementes sin que se pida)

Enviar trabajos a la impresora, sincronizar en automático con Mercado Libre o Marketplace, facturación CFDI, pintado con pincel sobre la malla y soportes manuales. Los temas fiscales y legales se confirman con el contador y un asesor.
