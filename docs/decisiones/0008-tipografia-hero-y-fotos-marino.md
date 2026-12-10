# 0008. Tipografía Plus Jakarta Sans, hero con foto fundida y fotos sobre marino

Fecha: 2026-12-09

## Contexto

Con la marca Eje Z Craft ya aplicada (decisión 0007), tres cosas seguían viéndose mal en la portada:

- **La tipografía.** Archivo con el display expandido (`wdth` 125) se veía industrial y pesada junto a un logotipo redondeado y en cursiva; el titular del hero se partía en cuatro líneas.
- **El hero.** La foto de la esfera tenía fondo carbón cálido. Sobre marino se veía como un rectángulo café pegado a la derecha, y el degradado que la cubría la enturbiaba.
- **La temporada y las tarjetas.** El banner fundía crema sobre una foto oscura (quedaba gris-café) y las tarjetas eran cajas marino con fotos carbón sobre la página crema.

## Decisión

### Tipografía: Plus Jakarta Sans

- Una sola familia para la tienda y el panel: **Plus Jakarta Sans** variable (OFL), autoalojada con `next/font/local` en `apps/web/app/fonts/` (redonda y cursiva, WOFF2, 126 KB en total; Archivo pesaba 659 KB). Variable CSS: `--font-jakarta`.
- `display` (utilitario en `globals.css`): `wght` 800, interletra −0.03em, interlineado 1.05 y `text-wrap: balance`. Ya no hay ancho expandido ni clases `font-stretch`.
- La **cursiva gruesa** repite el logotipo: se usa en el `Wordmark` y en el lema del hero. No se usa en texto corrido.
- El nombre que se dibuja en la vista previa 3D (`print-stage.tsx`) usa la misma familia.
- `public/fonts/Archivo-Variable.ttf` se queda: es la fuente del texto 3D del visor del Lab, no tipografía de interfaz.

### Hero

- Tradicional y limpio: titular (hoy el lema de la marca; si el titular es otro, el lema va arriba en naranja), subtítulo y dos botones («Ver el catálogo» y «Pedir una pieza a medida»). A la derecha (arriba en móvil), la foto del producto. **Sin datos técnicos ni precios**: los cuatro datos bajo el hero (256 mm, 4 colores…) y la píldora con el precio del producto se quitaron; a quien compra un regalo no le dicen nada.
- **Llena la pantalla exacta**: aviso superior + hero = `100svh` (`--aviso-h` y `--nav-h` en `globals.css`). En teléfonos chicos crece si el texto no cabe; nunca deja ver la sección siguiente a medias.
- La foto **se funde con el marino** con una máscara (`hero-photo`): se desvanece hacia la izquierda y hacia abajo, sin capa de color encima. Detrás va la retícula de plano técnico del logotipo (`blueprint`), apenas visible.
- La foto sale del contenido: `image_url` del bloque `hero`, o la foto del producto de `product_slug`. El campo `facts` del bloque `hero` se conserva en el esquema para leer contenido guardado, pero ya no se muestra ni se edita.
- El fundido solo funciona con fotos de fondo marino. Con una foto clara se ve un halo: para el hero hay que usar una foto de estudio.

### Barra de navegación

- Una sola barra (`components/store/store-nav.tsx`, componente de cliente): logotipo, enlaces, carrito y cuenta. En móvil los enlaces y la cuenta van en un menú que se abre con un botón; ya no hay una segunda fila de enlaces.
- Se queda **fija arriba al bajar**. En la portada va **encima del hero y transparente** hasta que la página se mueve o se abre el menú; en las demás páginas siempre es marino.
- Quién decide: la primera sección de la página lleva `data-overlay-header` (hoy solo el hero, y solo si abre la portada) y `globals.css` lo lee con `.store:has(...)`. Así la barra no depende de la ruta y sigue saliendo en el HTML estático.
- El aviso superior mide siempre una línea (`--aviso-h`); el texto largo se corta con puntos suspensivos y en móvil no lleva el enlace «Cotizar una pieza».

### La portada le habla al cliente

- Lo técnico (impresora, materiales, colores cargados) **sale de «Del taller» y pasa a «Preguntas»** como respuestas cerradas: «¿Con qué materiales imprimen?», «¿Qué colores hay?» y «¿Con qué impresora trabajan?». Se generan con los campos `materials` y `facts` del bloque `workshop` y con los colores disponibles; no se escriben a mano en las preguntas.
- «Del taller» queda en título, un párrafo y el time-lapse (o la ilustración).
- La migración `20261210000001_textos_para_clientes.sql` cambia dos textos sembrados que hablaban de rebanado y filamento («Del taller» y «Pedidos especiales»), solo si nadie los editó.

### Fotos de catálogo sobre marino

- Las fotos de muestra de `public/catalogo/` se regradaron de carbón cálido a marino (solo el fondo neutro oscuro; la pieza no cambia). Quedaron fuera `litofania.jpg` (es una escena, no un fondo de estudio) y `soporte-celular.jpg` (la pieza es negra y no se puede separar del fondo por color). Los originales están en el historial de git.
- El generador de fotos del panel (`lib/catalog/studio-prompt.ts`) ahora pide fondo marino en las opciones «estudio» y «colgado», para que las fotos nuevas salgan iguales.

### Temporada y tarjetas

- El banner de temporada es un panel marino dentro de la sección crema: texto a la izquierda y la foto a la derecha con un fundido **marino sobre foto oscura**. Nunca se funde un color claro sobre una foto oscura. La página `/temporada/[slug]` usa el mismo fundido.
- `ProductCard` deja de ser una caja: foto con esquinas redondeadas y, debajo, nombre, entrega, colores y precio sobre el fondo de la sección (como pedía §5.1). El texto hereda el color de la sección, así la misma tarjeta sirve sobre crema y sobre marino. En la foto solo queda la etiqueta «Personalizable»; la entrega pasa al texto y se quita «Ver pieza» (toda la tarjeta es el enlace).

## Consecuencias

- Las fotos que se suban con otro fondo (por ejemplo, el cactus sobre madera) se ven bien en las tarjetas, porque van enmarcadas; solo el hero exige fondo marino.
- La spec (§5.1) y `AGENTS.md` describen la tipografía nueva. La justificación «la anchura expandida evoca la extrusión» se retira.
- Cambiar de familia es un cambio en `app/layout.tsx` y en `--font-sans` de `globals.css`.
