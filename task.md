# Tareas: tienda + admin + Lab

Plan de implementación de `spec.md`, por fases. Cada fase deja algo funcionando y desplegado en `staging`. Las referencias `§` apuntan a `spec.md`.

**Cómo usar este archivo con Cursor:** abre una fase, pega su bloque "Prompt para Cursor" en el agente con `spec.md` y `task.md` como contexto, y no pases a la siguiente fase hasta que se cumplan sus criterios de aceptación. Marca las casillas conforme avances.

**Ruta crítica para empezar a vender:** F0 → F1 → F2 → F3 → F4 → F5 → F6. El Lab (F7–F11) puede avanzar en paralelo desde F2 si hay dos personas.

| Fase | Entrega                                                | Depende de |
| ---- | ------------------------------------------------------ | ---------- |
| F0   | Cimientos: monorepo, Supabase, CI, tokens              | —          |
| F1   | Auth y CRUD de usuarios                                | F0         |
| F2   | Catálogo en admin + CMS de la landing                  | F1         |
| F3   | Landing y tienda (sin pago)                            | F2         |
| F4   | Inventario de producto terminado y filamento           | F2         |
| F5   | Carrito, checkout y Mercado Pago                       | F3, F4     |
| F6   | Pedidos, cola de impresión, dashboard y reportes       | F5         |
| F7   | Lab I: biblioteca, visor y worker base                 | F2         |
| F8   | Rebanado + motor de costos + panel de filamentos       | F7, F4     |
| F9   | Lab II: manifiesto, edición por formulario y versiones | F8         |
| F10  | Personalizador en tienda + hero en vivo                | F9, F5     |
| F11  | Asistente de IA del Lab                                | F9         |
| F12  | WhatsApp, imagen→3D y extras                           | F6, F9     |
| F13  | Endurecimiento y lanzamiento                           | todas      |

---

## F0 · Cimientos

**Objetivo:** repo listo para que cualquier fase se implemente sin decidir infraestructura.

- [x] Monorepo pnpm: `apps/web`, `packages/shared`, `services/worker`, `supabase` (§3).
- [x] Next.js 16 + React 19 + TypeScript estricto + Tailwind v4. ESLint + Prettier. Alias `@/`.
- [ ] Supabase CLI local (`supabase start`), proyectos `staging` y `production`. Variables en `.env.example` documentadas.
- [x] Generación de tipos (`supabase gen types`) hacia `packages/shared`.
- [x] Tokens de diseño del §5.1 como variables CSS + tema de Tailwind (`placa`, `grafito`, `acero`, `linea`, `cobalto`, `blanco`), Archivo variable autoalojada con `next/font/local`, escala tipográfica 1.25.
- [x] shadcn/ui instalado **solo** bajo `components/admin`, con los mismos tokens.
- [x] Esqueleto del worker: `uv`, `pyproject`, Dockerfile, `printlab` como dependencia git, comando `worker run`.
- [x] CI (GitHub Actions): lint, typecheck, vitest, pytest, migraciones contra Supabase efímero, build.
- [ ] Vercel conectado (preview por PR, `staging` desde `main`). Sentry en web y worker.
- [x] `README` con cómo levantar todo en local en menos de 10 minutos.

**Criterios de aceptación**

- `pnpm dev` levanta la web y `supabase start` la base; la home muestra una página de prueba con la tipografía y los colores del §5.1.
- Un PR de prueba corre el CI en verde y genera un preview en Vercel.
- `docker compose up worker` arranca y registra en el log que espera jobs.

**Prompt para Cursor**

> Lee `spec.md` §3 y §5.1. Crea el monorepo descrito en "Estructura del repo" con pnpm workspaces. Configura Next.js 16 (App Router, TS estricto), Tailwind v4 con los tokens de color del §5.1 como variables CSS, la fuente Archivo variable autoalojada (ejes wdth y wght) y la escala tipográfica indicada. Instala shadcn/ui solo para `components/admin`. Crea el esqueleto del worker Python con uv y Docker, con `printlab` como dependencia git. Agrega el workflow de CI (lint, typecheck, vitest, pytest, build) y un `.env.example` comentado. No implementes funcionalidad de negocio todavía.

---

## F1 · Autenticación y CRUD de usuarios

**Objetivo:** clientes y equipo pueden entrar; los roles protegen todo desde la base de datos (§2, §6).

- [x] Migración: enum `user_role`, tabla `profiles` (trigger al crear usuario en `auth.users`), `addresses`, `audit_log`.
- [x] Custom access token hook que agrega `role` al JWT. Helpers SQL `auth_role()` e `is_staff()`.
- [x] Políticas RLS para `profiles`, `addresses` y `audit_log`, más pruebas de RLS por rol en CI.
- [x] `@supabase/ssr`: clientes de servidor y navegador; middleware que protege `/admin/**` (roles de equipo) y `/cuenta/**` (sesión).
- [x] Páginas: `/login`, `/registro`, `/recuperar`, `/restablecer` (correo + contraseña, enlace mágico, Google). Mensajes de error claros en español.
- [x] `/cuenta`: perfil, direcciones (CRUD) y borrar cuenta (anonimiza).
- [x] `/admin/usuarios`: lista con búsqueda y filtros; invitar con rol, editar, desactivar/reactivar, reenviar invitación, forzar cierre de sesión, eliminar (solo sin actividad). Reglas del §6.2 (último owner, rol propio).
- [x] MFA TOTP: alta en `/cuenta/seguridad`; obligatorio para `owner`/`admin` al entrar a `/admin`.
- [x] `audit_log` en cada cambio de rol o estado de usuario.
- [x] Seed: un `owner` local.

**Criterios de aceptación**

- Un `cliente` no puede leer `profiles` ajenos ni entrar a `/admin` (prueba de RLS + E2E).
- `owner` invita a un `lab`; el invitado entra, ve el Lab pero no `/admin/usuarios`.
- No se puede quitar el rol al último `owner` (error con mensaje).
- Un `admin` sin MFA es enviado a configurarlo antes de ver el panel.

**Prompt para Cursor**

> Implementa la fase F1 de `task.md` siguiendo `spec.md` §2 y §6. Usa Supabase Auth con `@supabase/ssr`. Crea las migraciones (profiles, addresses, audit_log, enum de roles), el custom access token hook con el rol, y políticas RLS con pruebas SQL por rol. Construye las páginas de auth para clientes con el estilo de la tienda (tokens del §5.1) y `/admin/usuarios` con shadcn/ui (tabla, diálogo de invitar, editar, desactivar). Las acciones sobre `auth.users` van en Server Actions con service role. Valida todo con Zod desde `packages/shared`.

---

## F2 · Catálogo en admin + CMS de la landing

**Objetivo:** el equipo da de alta productos y decide qué se muestra en la tienda (§4.2, §5.4, §7.2).

- [x] Migraciones: `categories`, `collections`, `products`, `product_collections`, `product_images`, `variants`, `settings`, `site_content`, con RLS (lectura pública solo de lo activo y visible).
- [x] Storage: bucket público `store-media` y privado `models`; subida con URL firmada.
- [x] `/admin/productos`: lista con filtros (estado, categoría, visible, destacado); crear y editar producto con variantes, imágenes (arrastrar para ordenar, alt obligatorio), SEO, `fulfillment` y `lead_time_days`.
- [x] Interruptores rápidos en la lista: visible en tienda, destacado, orden de destacados (arrastrar).
- [x] `/admin/colecciones`: CRUD con fechas de vigencia y banner.
- [x] `/admin/contenido`: editor por bloques del §5.2 (visibilidad, orden, textos, producto del hero, FAQ, anuncio superior). Vista previa en modo borrador y botón **Publicar** (`revalidateTag`).
- [x] Botón "Generar descripción" (IA) en el producto: borrador editable de descripción, título y descripción SEO.
- [x] `audit_log` en cambios de precio y de estado.

**Criterios de aceptación**

- Marcar un producto como no visible lo quita de la tienda en < 10 s sin redeploy.
- Reordenar destacados cambia el orden en la home después de publicar.
- Un `ventas` puede editar productos pero no ve costos internos (cuando existan, F8).

**Prompt para Cursor**

> Implementa F2 de `task.md` con `spec.md` §4.2, §5.4 y §7.2. Crea las migraciones con RLS, los buckets de Storage y las pantallas de admin con shadcn/ui: productos con variantes e imágenes, colecciones y el editor de contenido de la landing con bloques tipados en Zod guardados en `site_content`. Publica con `revalidateTag`. Agrega un botón que genere con el AI SDK un borrador de descripción y SEO a partir de nombre, categoría y atributos.

---

## F3 · Landing y tienda (sin pago)

**Objetivo:** una tienda con identidad propia, rápida en móvil, que muestra el catálogo controlado desde el admin (§5).

- [x] Layout de la tienda: barra superior (logo, Catálogo, Temporada, Pedidos especiales, carrito, cuenta), anuncio superior configurable y pie (§5.2-8).
- [x] **Hero** con la composición del §5.1: titular display Archivo expandida, subtítulo, campo "Escribe un nombre" y muestras de color (aún sin efecto real), objeto 3D a la derecha (móvil: arriba).
  - [x] Póster PNG renderizado en servidor; canvas de three.js hidratado después (carga diferida).
  - [x] **Animación de impresión capa por capa** (plano de corte que sube ~1.6 s, con líneas de capa visibles) sobre el GLB del producto elegido en el admin. Se ejecuta una sola vez al cargar; respeta `prefers-reduced-motion`.
  - [x] Modo alterno imagen/time-lapse si no hay producto personalizable.
- [x] Secciones de la home del §5.2 conectadas a `site_content` y al catálogo: temporada activa, lo más pedido (rejilla asimétrica con destacados a 2 columnas), cómo funciona (4 pasos), del taller (time-lapses con carga diferida), pedidos especiales, FAQ.
- [x] `/catalogo` y `/catalogo/[categoria]` con filtros y orden (§5.3); `/temporada/[slug]`.
- [x] `/p/[slug]`: galería, visor 3D (si hay GLB), selector de variante, precio, disponibilidad del §5.5, tiempo de entrega, materiales y cuidados.
- [x] `/pedidos-especiales`: formulario (archivo o imagen + descripción + contacto) que guarda un `lead` (la cotización llega en F8).
- [x] Páginas legales editables.
- [x] SEO: metadatos, OG image dinámica por producto, JSON-LD `Product`/`Offer`, sitemap.
- [x] Estados vacíos y de error con dirección clara ("Aún no hay productos en esta categoría. Ver todo el catálogo").
- [ ] Revisión de diseño contra la lista "prohibido" del §5.1 antes de cerrar la fase.

**Criterios de aceptación**

- Lighthouse móvil de la home: Performance ≥ 90, Accesibilidad ≥ 95; LCP < 2.5 s.
- Con JS desactivado se ve el póster del hero, el catálogo y las fichas.
- Navegación completa con teclado y foco visible en `cobalto`.
- Ninguna sección usa etiquetas en mayúsculas sobre los títulos, flechas en botones ni animaciones de aparición por sección.
- Cambiar el producto del hero en el admin cambia el objeto 3D de la home.

**Prompt para Cursor**

> Implementa F3 de `task.md`. Lee completo `spec.md` §5 y respeta la dirección de diseño del §5.1 al pie de la letra: tokens, Archivo variable (display con wdth 125), radios con jerarquía, rejilla asimétrica y la lista de cosas prohibidas. El hero es el elemento memorable: póster renderizado en servidor + canvas de @react-three/fiber cargado en diferido, con una animación de impresión capa por capa (clipping plane que sube en ~1.6 s y líneas de capa con un shader o normal map) que corre una sola vez y respeta prefers-reduced-motion. Todo lo demás queda sobrio. Conecta las secciones a `site_content` y al catálogo de F2. Usa RSC por defecto y componentes cliente solo para el 3D, los filtros y el formulario. Mide con Lighthouse y corrige hasta cumplir los criterios de aceptación.

---

## F4 · Inventario

**Objetivo:** saber qué hay terminado y cuánto filamento queda, con un libro de movimientos (§4.3, §7.3).

- [x] Migraciones: `stock_items`, `filaments`, `spools`, `inventory_movements`, con RLS.
- [x] `/admin/inventario/productos`: existencias por variante y combinación de colores; ajuste con motivo; historial.
- [x] `/admin/inventario/filamentos`: catálogo de filamentos (material, color, hex, densidad, costo por kg, visible para clientes).
- [x] `/admin/inventario/carretes`: alta por compra (gramos, costo), abrir, marcar vacío, ajustar peso (pesando el carrete), asignar ranura del AMS.
- [x] Vista "AMS actual" con las 4 ranuras.
- [x] Mínimos por filamento y por variante; alertas en el dashboard.
- [x] Funciones SQL transaccionales: `reserve_stock`, `release_stock`, `consume_filament(spool_id, grams, reason, ref)`.
- [x] La tienda (§5.5) lee la disponibilidad real y las muestras de color solo muestran filamentos con stock.

**Criterios de aceptación**

- Todo cambio de saldo tiene un movimiento; un reporte de conciliación no muestra diferencias.
- Dos reservas simultáneas del último artículo: una gana y la otra recibe "Agotado" (prueba de concurrencia).

**Prompt para Cursor**

> Implementa F4 de `task.md` según `spec.md` §4.3 y §7.3. Modela el inventario como libro mayor (`inventory_movements`) con funciones SQL transaccionales para reservar, liberar y consumir, con pruebas de concurrencia. Construye las pantallas de admin (producto terminado, filamentos, carretes, vista AMS de 4 ranuras) y conecta la disponibilidad y las muestras de color de la tienda.

---

## F5 · Carrito, checkout y Mercado Pago

**Objetivo:** cobrar con tarjeta, OXXO y SPEI (§4.5, §11).

- [x] Migraciones: `carts`, `cart_items`, `orders`, `order_items`, `payments`; número de pedido consecutivo; `public_token`.
- [x] Carrito persistente (cookie para invitados, ligado a la cuenta al entrar) con precios revalidados en el servidor.
- [x] `/checkout`: datos de contacto, método de entrega (recoger, entrega local por zona, paquetería con costo fijo en v1), dirección, resumen.
- [x] Integración Mercado Pago Checkout API (orders): tarjeta con MercadoPago.js, OXXO (`oxxo`/`ticket`) y SPEI (`clabe`), mostrando `ticket_url` y referencia.
- [x] Webhook firmado e idempotente que actualiza `payments` y `orders`; reserva de stock al pagar; expiración de OXXO/SPEI con liberación de reservas (cron de Vercel o pg_cron).
- [x] `/pedido/[number]?t=` seguimiento público; `/cuenta/pedidos`.
- [x] Correos transaccionales: pedido recibido, instrucciones de pago, pago confirmado.
- [x] Pago manual registrado desde el admin (efectivo o transferencia directa).

**Criterios de aceptación**

- E2E en sandbox: compra con tarjeta aprobada, tarjeta rechazada (mensaje claro), OXXO generado y luego pagado vía webhook simulado, SPEI generado.
- Reenviar el mismo webhook 3 veces no duplica pagos ni movimientos.
- Un pedido OXXO vencido libera su stock.

**Prompt para Cursor**

> Implementa F5 de `task.md` con `spec.md` §4.5 y §11. Usa la Checkout API de Mercado Pago (orders) con MercadoPago.js para tarjeta, OXXO como `ticket` y SPEI con `payment_method_id: "clabe"`, consultando la documentación oficial vigente antes de escribir cada llamada. El webhook debe verificar la firma, ser idempotente y transicionar la orden con una función del servidor. Recalcula precios en el servidor en el checkout. Escribe E2E con Playwright en el sandbox para cada método.

---

## F6 · Pedidos, cola de impresión, dashboard y reportes

**Objetivo:** operar el día a día desde el admin (§7.1, §7.4–7.6).

- [x] Máquina de estados del §7.4 como función SQL `transition_order(order_id, to, actor)` con validación de transiciones y `audit_log`.
- [x] `/admin/pedidos`: lista con filtros y búsqueda; detalle con artículos, vista previa, parámetros, pagos, notas y línea de tiempo; acciones por estado; alta manual con canal.
- [x] Generación automática de `print_jobs` para artículos `print` al pasar a `paid`.
- [x] `/admin/cola`: tablero por estado con horas estimadas, colores necesarios vs AMS actual y agrupación sugerida por colores; descargar 3MF; marcar `printing`, `done` o `failed` (con gramos consumidos → `consume_filament`).
- [x] Dashboard del §7.1.
- [x] Reportes del §7.6 con exportación CSV.
- [x] Correos por cambio de estado (en impresión, listo, enviado con guía, entregado).

**Criterios de aceptación**

- Marcar un job como `done` descuenta los gramos por ranura de los carretes asignados.
- Una transición inválida (p. ej. `pending_payment` → `shipped`) se rechaza con mensaje.
- El CSV de ventas del mes cuadra con la suma del dashboard.

**Prompt para Cursor**

> Implementa F6 de `task.md` con `spec.md` §7.1 y §7.4–7.6. La máquina de estados vive en una función SQL con pruebas de cada transición válida e inválida. Construye el tablero de cola de impresión con agrupación por colores compatible con las 4 ranuras del AMS y el descuento de filamento al terminar o fallar.

---

## F7 · Lab I: biblioteca, visor y worker base

**Objetivo:** subir modelos, verlos bien y registrar su licencia (§4.4, §8.1, §8.2, §10).

- [x] Migraciones: `models`, `model_versions`, `jobs`; función `claim_job` con `FOR UPDATE SKIP LOCKED`; políticas RLS (solo equipo).
- [x] Worker: bucle de jobs con heartbeat, reintentos, límites de tiempo, logs estructurados y despertar por Realtime.
- [x] Job `analyze_mesh` (trimesh/manifold3d): bbox, volumen, triángulos, manifold, cabe en 256³; exporta GLB y PNG (render sin ventana reutilizando el rasterizador de printlab).
- [x] Job `generate_parametric` para los generadores existentes de printlab.
- [x] `/admin/lab`: biblioteca con búsqueda, etiquetas, filtros y miniaturas.
- [x] Alta de modelo: subir archivo (STL/3MF/STEP/OBJ) o elegir generador paramétrico; formulario de licencia obligatorio para terceros.
- [x] `/admin/lab/[modelo]`: visor del §8.2 (órbita, caja de 256³, regla, plano de corte, colores por parte, aristas), advertencias del análisis y lista de versiones.
- [x] Estado del job en vivo (Realtime) con mensajes de error útiles.
- [x] Regla de negocio: un producto ligado a un modelo `nc` o `unknown` no se puede publicar (§7.2).

**Criterios de aceptación**

- Subir un STL de prueba produce análisis, GLB y miniatura en < 60 s.
- Un STL que no cabe en 256³ muestra la advertencia con las medidas.
- Matar el worker a mitad de un job: al volver, el job se reintenta y termina.

**Prompt para Cursor**

> Implementa F7 de `task.md` con `spec.md` §4.4, §8.1, §8.2 y §10. En el worker Python crea el bucle de jobs (claim con SKIP LOCKED vía RPC, heartbeat, reintentos, timeout) y los jobs `analyze_mesh` y `generate_parametric` usando printlab, trimesh y manifold3d; sube los resultados a Storage. En la web crea la biblioteca y la página del modelo con el visor de @react-three/fiber (3MFLoader/GLTF), caja de construcción de 256 mm, regla y plano de corte. Muestra el progreso del job con Supabase Realtime.

---

## F8 · Rebanado + motor de costos + panel de filamentos

**Objetivo:** gramos por color, purga, tiempo y costo exactos sin abrir Bambu Studio (§8.7, §8.8, §9).

- [x] Imagen Docker del worker con OrcaSlicer CLI fijado + `xvfb`. Verificar el perfil P2S; si falta, exportar perfiles desde Bambu Studio y versionarlos como JSON completos.
- [x] Migraciones: `print_profiles`, `slice_results`.
- [x] Job `slice`: arma el 3MF con el `filament_map` por parte, rebana, lee `Metadata/slice_info.config` (gramos por filamento, tiempo, placas) con respaldo en los comentarios del G-code; caché por `params_hash` + perfil + filament_map.
- [ ] **Validación contra Bambu Studio:** 5 modelos de referencia rebanados en ambos; la diferencia de gramos y tiempo debe quedar documentada (< 5% esperado).
- [x] `lib/pricing` en TypeScript puro: fórmula del §9.2, redondeo, comisión por canal, pruebas tabulares.
- [x] `/admin/configuracion/costos`: formulario de `settings.pricing` con explicación de cada campo y un ejemplo en vivo.
- [x] Panel de filamentos y costo del §8.7 en la página del modelo: tabla por parte/ranura, stock, tiempo, costo desglosado, precio sugerido por canal y cantidad N.
- [x] Margen en la ficha de producto del admin (precio publicado vs costo de su `slice_result` de referencia), con alerta bajo el mínimo.
- [x] Cotización instantánea por volumen (§9.3), con calibración a partir de los `slice_results`; conectar el formulario de pedidos especiales.

**Criterios de aceptación**

- Un adorno de 2 colores muestra gramos por ranura, purga y tiempo en < 3 min desde que se pide.
- Cambiar `margin_pct` en configuración cambia el precio sugerido al instante.
- La cotización por volumen cae dentro de ±20% del rebanado real en los 5 modelos de referencia.

**Prompt para Cursor**

> Implementa F8 de `task.md` con `spec.md` §8.7, §8.8 y §9. En el worker, empaqueta OrcaSlicer CLI con versión fijada y xvfb en Docker, implementa el job `slice` (perfiles como JSON completos, filament_map por parte, lectura de `Metadata/slice_info.config`) y su caché. En la web implementa `lib/pricing` como TypeScript puro con pruebas tabulares de la fórmula del §9.2, la pantalla de configuración de costos y el panel de filamentos y costo del Lab. Documenta en `docs/calibracion.md` la comparación contra Bambu Studio.

---

## F9 · Lab II: manifiesto, edición por formulario y versiones

**Objetivo:** cambiar texto, color, tamaño y parámetros en segundos, con historial (§8.3–8.5).

- [x] Esquema Zod del manifiesto (§8.3) en `packages/shared`, con su versión en Python (pydantic) generada o sincronizada.
- [x] Flujo **"Plantillizar"** para mallas: separar por cuerpos (`split_by_color`), nombrar partes, marcar zonas de texto y operaciones permitidas, elegir `color_mode`.
- [x] Job `apply_edit` con las operaciones del §8.4 y las validaciones comunes.
- [x] Formulario generado del manifiesto; vista previa aproximada en cliente (texto con troika-three-text) y real al terminar el job; costo actualizado (rebanado en segundo plano).
- [x] Borradores vs versiones: **Guardar como versión** (con `change_summary`), **Descartar**, **Guardar como variante de producto**.
- [x] Comparar versiones (lado a lado o superpuestas) en el visor.
- [x] Ligar versión ↔ variante desde el Lab.

**Criterios de aceptación**

- Cambiar el nombre de un adorno paramétrico y su color de texto produce una versión nueva con 3MF, render y costo en < 2 min.
- `add_text` sobre una malla de terceros deja la pieza manifold y dentro del volumen.
- Las validaciones bloquean una letra por debajo de la altura mínima con un mensaje que dice el mínimo.

**Prompt para Cursor**

> Implementa F9 de `task.md` con `spec.md` §8.3–8.5. Define el esquema del manifiesto en Zod y en pydantic con pruebas que aseguren que ambos aceptan y rechazan los mismos ejemplos. Implementa el job `apply_edit` con cada operación de la tabla del §8.4 (manifold3d para booleanas, fuentes del repo) y las validaciones comunes. Genera el formulario de edición a partir del manifiesto, con vista previa aproximada en cliente y la real del worker, y el flujo borrador → versión.

---

## F10 · Personalizador en tienda + hero en vivo

**Objetivo:** el cliente escribe su texto, ve el objeto y lo compra (§5.6).

- [x] Componente personalizador compartido (ficha de producto y hero) que lee los `params` con `customer_editable` del manifiesto y aplica sus límites.
- [x] Vista previa en cliente con la fuente real del modelo; muestras de color desde filamentos con stock.
- [x] Hero: al escribir, el texto del objeto cambia al instante y la animación de capas se repite solo en la zona del texto.
- [ ] Agregar al carrito con `params` + PNG de vista previa (captura del canvas).
- [x] Precio = el del `slice_result` de referencia de la variante (peor caso dentro de los límites).
- [x] Job `order_finalize` al pagar: 3MF final + rebanado + comparación con el umbral `cost_overrun_review_pct`; marca para revisión si lo supera.
- [x] En el detalle del pedido (admin), descarga del 3MF final personalizado.

**Criterios de aceptación**

- En un celular de gama media, escribir en el hero actualiza la vista previa sin trabarse.
- Texto con caracteres fuera del `charset` se rechaza con un mensaje que explica qué sí se puede usar.
- Un pedido pagado con nombre personalizado tiene su 3MF final listo en el admin sin intervención.

**Prompt para Cursor**

> Implementa F10 de `task.md` con `spec.md` §5.1 (hero) y §5.6. Crea un personalizador reutilizable que lea el manifiesto y genere la vista previa en cliente con troika-three-text y la fuente real del modelo. En el hero, conecta el campo "Escribe un nombre" y repite la animación de capas solo en la región del texto modificado. Implementa el job `order_finalize` y la marca de revisión por sobrecosto.

---

## F11 · Asistente de IA del Lab

**Objetivo:** pedir cambios en lenguaje natural y verlos en el visor (§8.6).

- [x] Migraciones: `lab_threads`, `lab_messages` (con costo y tokens).
- [x] Route handler de chat con AI SDK, proveedor configurable en `settings` (xAI, Anthropic, OpenAI).
- [x] Herramientas del §8.6 definidas con los esquemas Zod de las operaciones; validación contra el manifiesto antes de encolar.
- [x] Contexto: manifiesto, parámetros actuales, filamentos con stock, perfil, último `slice_result` y render actual (imagen).
- [x] UI: chat a la derecha del visor, con las llamadas a herramientas visibles ("Cambiando texto a «Sofía»…"), antes/después y botones **Aceptar** / **Deshacer**. La IA nunca acepta por su cuenta.
- [x] Bucle de verificación con `render_preview`.
- [x] Conjunto de evaluación: 20 casos (petición → herramientas esperadas) en `apps/web/lib/ai/evals`, ejecutable con un comando, que reporta aciertos y costo por proveedor.
- [x] Límite de gasto mensual de IA configurable con aviso.
- [ ] (v1.1, detrás de bandera) `generate_code` + job `run_generated_code` en sandbox sin red.

**Criterios de aceptación**

- "Cámbiale el nombre a Sofía, letras en rojo y 10% más grande" produce exactamente `set_text`, `set_part_filament` y `scale` con los valores correctos, y una vista previa en < 2 min.
- Pedir un color que no hay en stock hace que la IA lo diga y ofrezca los disponibles.
- El conjunto de evaluación corre contra al menos dos proveedores y deja un reporte comparativo.

**Prompt para Cursor**

> Implementa F11 de `task.md` con `spec.md` §8.6. Usa Vercel AI SDK con proveedor intercambiable. Define cada herramienta con el esquema Zod de su operación del §8.4 y valida contra el manifiesto antes de crear un job `apply_edit` en modo borrador. Pasa el render actual como imagen. La UI muestra cada llamada a herramienta, el antes/después y los botones Aceptar/Deshacer. Crea el conjunto de evaluación de 20 casos con un script que compare proveedores en aciertos y costo.

---

## F12 · WhatsApp, imagen→3D y extras

- [ ] WhatsApp Business Cloud API: plantillas para los eventos del §12, opt-in en checkout, registro de envíos.
- [ ] Job `image_to_3d` con el proveedor elegido (decisión abierta 4 del §15) → `analyze_mesh` → `repair`; alta como modelo `ai_generated`.
- [ ] Exportar a Mercado Libre y Marketplace: título, descripción y fotos generados por la IA, copiables o en CSV.
- [ ] Notificaciones internas (stock bajo, job fallido, sobrecosto) por correo o Telegram.
- [ ] Time-lapses: subir el video desde la cola de impresión y ligarlo al pedido y al producto (contenido para redes).

---

## F13 · Endurecimiento y lanzamiento

- [x] Auditoría de RLS: prueba automatizada que intenta leer y escribir cada tabla con cada rol.
- [x] Rate limits (login, registro, pedidos especiales, IA), CSP, cabeceras de seguridad y revisión de secretos.
- [ ] Pruebas de carga ligeras del checkout y del webhook.
- [ ] Respaldos verificados (restaurar en staging).
- [ ] Textos legales revisados (aviso de privacidad LFPDPPP con asesor; facturación con el contador).
- [ ] Revisión final de diseño en móvil y escritorio contra §5.1, con capturas.
- [ ] Dominio, correo del dominio (SPF/DKIM), credenciales de producción de Mercado Pago, Sentry con alertas.
- [ ] Lista de verificación de lanzamiento: 3 compras reales de bajo monto (tarjeta, OXXO, SPEI) de punta a punta.
