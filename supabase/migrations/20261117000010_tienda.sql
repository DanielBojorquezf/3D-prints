-- F3: contenido más rico de la landing, páginas legales editables y banner de temporada.
-- Solo datos sobre tablas existentes (site_content, collections): sin tablas nuevas ni cambios de RLS.
-- En una base nueva estas filas aún no existen; seed.sql repite los mismos cambios al final.

-- Campos nuevos de las secciones (los esquemas Zod les dan valores por omisión si faltan).
update public.site_content
set draft = draft || s.patch::jsonb, published = published || s.patch::jsonb
from (values
  ('hero', '{"mode":"customizer","image_url":"","image_alt":"","video_url":"","facts":[{"value":"256 mm","label":"de lado en la placa de impresión"},{"value":"4 colores","label":"en una sola impresión con el AMS"},{"value":"2 días","label":"para una pieza chica bajo pedido"},{"value":"Precio fijo","label":"no sube después de pagar"}]}'),
  ('featured', '{"subtitle":"Las piezas que más imprimimos. Todas se pueden pedir en los colores que hay en el taller."}'),
  ('workshop', '{"body":"Todo sale de una sola impresora en nuestro taller. Rebanamos cada pieza con el perfil real antes de cotizar, por eso sabemos cuánto filamento y cuánto tiempo lleva.","facts":[{"value":"Bambu Lab P2S","label":"la impresora que hace cada pieza"},{"value":"AMS 2 Pro","label":"4 ranuras de filamento cargadas a la vez"},{"value":"0.2 mm","label":"altura de capa en la mayoría de las piezas"},{"value":"256 × 256 × 256","label":"milímetros: el tamaño máximo de una pieza"}],"materials":[{"name":"PLA","body":"Mate y de colores firmes. Para llaveros, adornos, letreros y decoración de interior."},{"name":"PETG","body":"Resiste el agua y algo más de calor. Para macetas, soportes y refacciones de uso diario."}]}'),
  ('special_orders', '{"examples":[{"title":"Perilla de estufa","body":"Mándanos una foto y la medida del eje. La imprimimos en PETG."},{"title":"Clip o soporte roto","body":"Lo copiamos a partir de la pieza original o de una foto junto a una regla."},{"title":"Tapones y regatones","body":"Para patas de silla, muebles y tubos. Varios tamaños en una misma placa."},{"title":"Tu archivo STL, 3MF o STEP","body":"Lo rebanamos con el perfil real y te damos precio y tiempo de entrega."}]}'),
  ('footer', '{"zone":"Recoges en el taller, entregamos en la zona o enviamos a todo México por paquetería.","hours":"","email":""}')
) as s(section, patch)
where public.site_content.section = s.section;

-- «Del taller» ya tiene contenido: se muestra aunque todavía no haya time-lapses.
update public.site_content set is_visible = true where section = 'workshop';

-- Páginas legales editables en /admin/contenido. Van al final del orden y la home no las pinta.
insert into public.site_content (section, sort, is_visible, draft, published, published_at)
select section, sort, true, content::jsonb, content::jsonb, now()
from (values
  ('legal_privacidad', 100, '{"title":"Aviso de privacidad","review_note":"Borrador pendiente de revisión por un abogado. No sustituye asesoría legal.","body":"Impresiones es responsable del tratamiento de los datos personales que nos compartes al hacer un pedido, pedir una cotización o crear una cuenta.\n\n## Qué datos pedimos\n\n- Nombre y forma de contacto (correo o WhatsApp).\n- Dirección de entrega, solo si pides envío.\n- Los textos, fotos o archivos que subes para personalizar una pieza.\n\n## Para qué los usamos\n\n- Fabricar y entregar tu pedido.\n- Responder tus cotizaciones y dudas.\n- Avisarte del estado de tu pedido.\n\nNo vendemos ni rentamos tus datos. Los pagos los procesa Mercado Pago: nosotros no guardamos los datos de tu tarjeta.\n\n## Tus derechos\n\nPuedes pedir en cualquier momento acceder, corregir o cancelar tus datos, u oponerte a su uso. Escríbenos por WhatsApp o desde tu cuenta y te respondemos en un máximo de 20 días hábiles."}'),
  ('legal_terminos', 101, '{"title":"Términos y condiciones","review_note":"Borrador pendiente de revisión por un abogado. No sustituye asesoría legal.","body":"Estos términos aplican a las compras en esta tienda.\n\n## Precios\n\n- Los precios están en pesos mexicanos e incluyen el filamento, la purga de los cambios de color, el tiempo de máquina y el trabajo.\n- El precio que ves al pagar es el que pagas. Si al fabricar la pieza nos cuesta más, no te cobramos la diferencia.\n\n## Piezas personalizadas\n\n- Revisa el texto antes de pagar: imprimimos exactamente lo que escribes.\n- La vista previa en pantalla es una aproximación. El color real depende del filamento del taller.\n- No imprimimos personajes, marcas ni logos sin permiso de su dueño.\n\n## Tiempos de entrega\n\nEl tiempo que mostramos empieza a contar cuando se confirma el pago. En temporadas altas puede crecer; te avisamos antes de cobrar."}'),
  ('legal_envios', 102, '{"title":"Envíos y devoluciones","review_note":"Borrador pendiente de revisión por un abogado. No sustituye asesoría legal.","body":"## Entregas\n\n- Recoges en el taller sin costo.\n- Entregamos en la zona o enviamos a todo México por paquetería. El costo del envío se calcula con tu código postal al pagar.\n\n## Si algo llega mal\n\nSi la pieza llega rota o con un defecto de impresión, mándanos una foto en los primeros 7 días y la volvemos a imprimir sin costo.\n\n## Devoluciones\n\n- Los productos del catálogo sin personalizar se pueden devolver en los primeros 7 días si están sin usar.\n- Las piezas personalizadas (con nombre, foto o medida a tu pedido) no tienen devolución, salvo defecto de fabricación."}')
) as s(section, sort, content)
on conflict (section) do nothing;

-- Banner de la temporada de Navidad (ilustración en /public; el admin puede subir una foto).
update public.collections set hero_image = '/catalogo/temporada-navidad.svg'
where slug = 'navidad' and hero_image is null;
