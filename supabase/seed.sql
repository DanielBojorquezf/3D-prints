-- Datos locales. `supabase db reset` carga este archivo después de las migraciones.
-- Cuenta local del owner: dueno@impresiones.local / impresiones-local (solo en tu máquina).

-- Owner local
do $$
declare
  owner_id uuid := '00000000-0000-4000-8000-000000000001';
begin
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, email_change, email_change_token_new, recovery_token
  ) values (
    '00000000-0000-0000-0000-000000000000', owner_id, 'authenticated', 'authenticated',
    'dueno@impresiones.local', extensions.crypt('impresiones-local', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"],"invited_role":"owner"}',
    '{"full_name":"Dueño del taller"}', now(), now(), '', '', '', ''
  );

  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (
    gen_random_uuid(), owner_id, owner_id::text,
    jsonb_build_object('sub', owner_id::text, 'email', 'dueno@impresiones.local', 'email_verified', true),
    'email', now(), now(), now()
  );
end;
$$;

-- Categorías y temporada
insert into public.categories (name, slug, sort) values
  ('Llaveros', 'llaveros', 1),
  ('Adornos', 'adornos', 2),
  ('Cocina', 'cocina', 3),
  ('Decoración', 'decoracion', 4),
  ('Escritorio', 'escritorio', 5),
  ('Figuras articuladas', 'figuras', 6);

insert into public.collections (name, slug, description, starts_at, ends_at, priority, is_visible) values
  ('Navidad', 'navidad', 'Adornos y regalos con nombre. Pedidos hasta el 18 de diciembre.',
   '2026-11-01 06:00:00+00', '2026-12-25 06:00:00+00', 10, true);

-- Modelos propios (paramétricos de printlab). Licencia `own`: se pueden vender.
insert into public.models (name, slug, source_type, license, license_name, author, tags) values
  ('Llavero con nombre', 'llavero-nombre', 'parametric', 'own', 'Diseño propio', 'Eje Z Craft', '{llavero,nombre,personalizable}'),
  ('Adorno esfera con nombre', 'adorno-esfera', 'parametric', 'own', 'Diseño propio', 'Eje Z Craft', '{adorno,navidad,personalizable}'),
  ('Cortador estrella', 'cortador-estrella', 'parametric', 'own', 'Diseño propio', 'Eje Z Craft', '{cortador,galletas}'),
  ('Litofanía rectangular', 'litofania-rect', 'parametric', 'own', 'Diseño propio', 'Eje Z Craft', '{litofania,foto}'),
  ('Maceta geométrica', 'maceta-geometrica', 'parametric', 'own', 'Diseño propio', 'Eje Z Craft', '{maceta,decoracion}'),
  ('Letrero de puerta', 'letrero-puerta', 'parametric', 'own', 'Diseño propio', 'Eje Z Craft', '{letrero,nombre,personalizable}'),
  ('Set de cortadores navideños', 'cortadores-navidad', 'parametric', 'own', 'Diseño propio', 'Eje Z Craft', '{cortador,navidad}'),
  ('Soporte para celular', 'soporte-celular', 'parametric', 'own', 'Diseño propio', 'Eje Z Craft', '{escritorio,soporte}');

-- Modelos de la colección «3MF» de MakerWorld (https://makerworld.com/es/collections/2611164-3mf).
-- Licencia y autor tomados de cada página el 17 de noviembre de 2026. Ninguno permite vender
-- impresiones con su licencia actual: quedan en la biblioteca y sus productos en borrador.
insert into public.models (name, slug, source_type, license, license_name, license_url, author, attribution_text, source_url, thumbnail_url, has_third_party_ip, tags) values
  ('Spinning Catloaf OIIA Cat', 'mw-oiia-cat', 'mesh_3mf', 'nc', 'MakerWorld Exclusive License', 'https://makerworld.com/en/models/1605050-spinning-catloaf-oiia-cat', '阿达', '«Spinning Catloaf OIIA CAT» por 阿达 en MakerWorld.', 'https://makerworld.com/en/models/1605050-spinning-catloaf-oiia-cat', 'https://makerworld.bblmw.com/makerworld/model/US937efc4cf56b47/design/2025-07-18_e772a012083698.gif?x-oss-process=image/resize,w_600/format,webp', false, '{gato,giratorio,juguete}'),
  ('Cuddly Friends Raccoon', 'mw-raccoon', 'mesh_3mf', 'nc', 'Standard Digital File License (solo uso personal)', 'https://makerworld.com/en/models/1181760-cuddly-friends-raccoon', 'TomczukCustoms', '«Cuddly Friends – Raccoon» por TomczukCustoms en MakerWorld.', 'https://makerworld.com/en/models/1181760-cuddly-friends-raccoon', 'https://makerworld.bblmw.com/makerworld/model/USb94368234056eb/design/2025-03-06_d9b6a9b9a1998.png?x-oss-process=image/resize,w_600/format,webp', false, '{mapache,articulado,flexi}'),
  ('Kuromi Keychain', 'mw-kuromi', 'mesh_3mf', 'nc', 'Standard Digital File License (solo uso personal)', 'https://makerworld.com/en/models/1137240-kuromi-keychain', 'Bill', '«Kuromi Keychain» por Bill en MakerWorld. Personaje de Sanrio.', 'https://makerworld.com/en/models/1137240-kuromi-keychain', 'https://makerworld.bblmw.com/makerworld/model/US14567aeca67fbc/design/98e4b356-1049-40ad-a50a-9f70e032d4dc.webp?x-oss-process=image/resize,w_600/format,webp', true, '{llavero,personaje}'),
  ('Flexi Humpback Whale', 'mw-humpback-whale', 'mesh_3mf', 'nc', 'CC BY-NC-ND 4.0', 'https://creativecommons.org/licenses/by-nc-nd/4.0/', '3D_Flexseeds (True of true)', '«Flexi Humpback Whale (print-in-place)» por 3D_Flexseeds en MakerWorld, CC BY-NC-ND 4.0.', 'https://makerworld.com/en/models/458333-flexi-humpback-whale-print-in-place', 'https://makerworld.bblmw.com/makerworld/model/USd0d4e8bc39f1a6/design/2024-05-09_fgoon9wpyhl2.jpg?x-oss-process=image/resize,w_600/format,webp', false, '{ballena,flexi,articulado}'),
  ('Flexi Whale Shark', 'mw-whale-shark', 'mesh_3mf', 'nc', 'CC BY-NC-ND 4.0', 'https://creativecommons.org/licenses/by-nc-nd/4.0/', '3D_Flexseeds (True of true)', '«Flexi Whale Shark (Print-in-place)» por 3D_Flexseeds en MakerWorld, CC BY-NC-ND 4.0.', 'https://makerworld.com/en/models/458323-flexi-whale-shark-print-in-place', 'https://makerworld.bblmw.com/makerworld/model/USaf598fc5af3115/design/2024-05-09_117d8ecb3c4.jpg?x-oss-process=image/resize,w_600/format,webp', false, '{tiburon,flexi,articulado}'),
  ('Articulated Dragon with Movable Jaw', 'mw-dragon-jaw', 'mesh_3mf', 'nc', 'CC BY-NC-SA 4.0', 'https://creativecommons.org/licenses/by-nc-sa/4.0/', 'Tomasz Janota | TomsDragonPaws', '«Articulated dragon with movable jaw» por Tomasz Janota en MakerWorld, CC BY-NC-SA 4.0.', 'https://makerworld.com/en/models/138823-articulated-dragon-with-movable-jaw', 'https://makerworld.bblmw.com/makerworld/model/US471ec2863e879e/design/2024-01-14_759d098b1e3b2.gif?x-oss-process=image/resize,w_600/format,webp', false, '{dragon,articulado}'),
  ('Funko Pop Luffy', 'mw-funko-luffy', 'mesh_3mf', 'cc_by', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/', 'Litolunar', '«Funko Pop Luffy – Multicolor» por Litolunar en MakerWorld, CC BY-SA 4.0. Personaje de One Piece, estilo Funko.', 'https://makerworld.com/en/models/1051569-funko-pop-luffy-multicolor-separated-into-parts', 'https://makerworld.bblmw.com/makerworld/model/US9bf8c78ed0032/design/2025-01-29_e6396a7d51e9f.jpg?x-oss-process=image/resize,w_600/format,webp', true, '{figura,personaje}'),
  ('Ghostbusters Logo Wall Hanging', 'mw-ghostbusters', 'mesh_3mf', 'nc', 'Standard Digital File License (solo uso personal)', 'https://makerworld.com/en/models/784769-amazing-ghostbusters-logo-wall-hanging', 'dosdv', '«Amazing Ghostbusters LOGO» por dosdv en MakerWorld. Marca registrada de terceros.', 'https://makerworld.com/en/models/784769-amazing-ghostbusters-logo-wall-hanging', 'https://makerworld.bblmw.com/makerworld/model/US765f30271df0cc/design/2024-11-13_3ebae391379b9.jpg?x-oss-process=image/resize,w_600/format,webp', true, '{logo,pared}'),
  ('Dummy REPO Robot', 'mw-repo-robot', 'mesh_3mf', 'nc', 'CC BY-NC-SA 4.0', 'https://creativecommons.org/licenses/by-nc-sa/4.0/', 'SILKBRAIN', '«Dummy REPO Robot Articulated» por SILKBRAIN en MakerWorld, CC BY-NC-SA 4.0. Personaje del videojuego R.E.P.O.', 'https://makerworld.com/en/models/1280549-dummy-repo-robot-articulated-crouch-to-stand', 'https://makerworld.bblmw.com/makerworld/model/US52329bbdf5deda/design/2025-04-03_b840836eabc3f.jpg?x-oss-process=image/resize,w_600/format,webp', true, '{robot,articulado,personaje}'),
  ('Violin 4/4', 'mw-violin', 'mesh_3mf', 'nc', 'Standard Digital File License (solo uso personal)', 'https://makerworld.com/en/models/1228928-4-4-violin', 'viu.logic', '«4/4 Violin» por viu.logic en MakerWorld.', 'https://makerworld.com/en/models/1228928-4-4-violin', 'https://makerworld.bblmw.com/makerworld/model/US52a37d0dbd93e6/design/2025-04-04_43c330bb3bf97.jpg?x-oss-process=image/resize,w_600/format,webp', false, '{violin,instrumento}'),
  ('NIKKE Rapi', 'mw-nikke-rapi', 'mesh_3mf', 'nc', 'Standard Digital File License (solo uso personal)', 'https://makerworld.com/en/models/1188189-nikke-rapi', '牧岛皞月', '«NIKKE Rapi» por 牧岛皞月 en MakerWorld. Personaje del videojuego NIKKE.', 'https://makerworld.com/en/models/1188189-nikke-rapi', 'https://makerworld.bblmw.com/makerworld/model/US4ec54311f00d8f/design/2025-03-09_a0f6323b537c78.jpg?x-oss-process=image/resize,w_600/format,webp', true, '{figura,personaje}'),
  ('Hulk (high detail)', 'mw-hulk', 'mesh_3mf', 'nc', 'Standard Digital File License (solo uso personal)', 'https://makerworld.com/en/models/712092-hulk-high-detail', 'Budahazi_Design', '«Hulk (high detail)» por Budahazi_Design en MakerWorld. Personaje de Marvel.', 'https://makerworld.com/en/models/712092-hulk-high-detail', 'https://makerworld.bblmw.com/makerworld/model/US7a28f5f2d49c08/design/2024-10-18_7437e59c531038.png?x-oss-process=image/resize,w_600/format,webp', true, '{figura,personaje}'),
  ('Iron Man', 'mw-iron-man', 'mesh_3mf', 'nc', 'Standard Digital File License (solo uso personal)', 'https://makerworld.com/en/models/745774-iron-man', 'Budahazi_Design', '«Iron man» por Budahazi_Design en MakerWorld. Personaje de Marvel.', 'https://makerworld.com/en/models/745774-iron-man', 'https://makerworld.bblmw.com/makerworld/model/US125b79f9c6b84b/design/2024-10-31_d98f4551102708.png?x-oss-process=image/resize,w_600/format,webp', true, '{figura,personaje}'),
  ('Minecraft-inspired Cat Mini Figure', 'mw-minecraft-cat', 'mesh_3mf', 'nc', 'CC BY-NC-ND 4.0', 'https://creativecommons.org/licenses/by-nc-nd/4.0/', 'chiz_m', '«Minecraft-inspired Cat Mini Figure Kit» por chiz_m en MakerWorld, CC BY-NC-ND 4.0. Estética de Minecraft.', 'https://makerworld.com/en/models/38615-minecraft-inspired-cat-mini-figure-kit-keychain', 'https://makerworld.bblmw.com/makerworld/model/USe941e2f536273f/design/2023-10-10_973987801f8c.jpg?x-oss-process=image/resize,w_600/format,webp', true, '{llavero,figura}'),
  ('Articulated Toothblade Dragon (36 cm)', 'mw-toothblade-36', 'mesh_3mf', 'nc', 'Standard Digital File License (solo uso personal)', 'https://makerworld.com/en/models/601435-articulated-toothblade-dragon-36cm', 'hollowmaker', '«Articulated Toothblade Dragon (36cm)» por hollowmaker en MakerWorld.', 'https://makerworld.com/en/models/601435-articulated-toothblade-dragon-36cm', 'https://makerworld.bblmw.com/makerworld/model/US11c08a52dc9890/design/2024-08-22_345be12f568d.jpg?x-oss-process=image/resize,w_600/format,webp', false, '{dragon,articulado}'),
  ('Mini Toothblade Dragon', 'mw-toothblade-mini', 'mesh_3mf', 'nc', 'Standard Digital File License (solo uso personal)', 'https://makerworld.com/en/models/629181-mini-toothblade-dragon', 'hollowmaker', '«Mini Toothblade Dragon» por hollowmaker en MakerWorld.', 'https://makerworld.com/en/models/629181-mini-toothblade-dragon', 'https://makerworld.bblmw.com/makerworld/model/US853bdd9be456d1/design/2024-09-08_38df2a2eba898.jpg?x-oss-process=image/resize,w_600/format,webp', false, '{dragon,articulado}'),
  ('Flexi-Bricks Long Dragon Set', 'mw-flexi-bricks-dragon', 'mesh_3mf', 'nc', 'Standard Digital File License (solo uso personal)', 'https://makerworld.com/en/models/800620-flexi-bricks-long-dragon-set', 'hollowmaker', '«Flexi-Bricks: Long Dragon Set» por hollowmaker en MakerWorld.', 'https://makerworld.com/en/models/800620-flexi-bricks-long-dragon-set', 'https://makerworld.bblmw.com/makerworld/model/US2c07132eaeb235/design/2024-11-18_fef8f9366fce4.jpg?x-oss-process=image/resize,w_600/format,webp', false, '{dragon,flexi}'),
  ('The Bone Shaper Dragon', 'mw-bone-shaper', 'mesh_3mf', 'nc', 'Standard Digital File License (solo uso personal)', 'https://makerworld.com/en/models/883990-the-bone-shaper-articulated-dragon', 'hollowmaker', '«The Bone Shaper - Articulated Dragon» por hollowmaker en MakerWorld.', 'https://makerworld.com/en/models/883990-the-bone-shaper-articulated-dragon', 'https://makerworld.bblmw.com/makerworld/model/US3817e964056e7d/design/2024-12-15_741a2f9fd0075.jpg?x-oss-process=image/resize,w_600/format,webp', false, '{dragon,articulado}'),
  ('The Bone Shaper Dragon (largo)', 'mw-bone-shaper-long', 'mesh_3mf', 'nc', 'Standard Digital File License (solo uso personal)', 'https://makerworld.com/en/models/916480-the-bone-shaper-dragon-long-version', 'hollowmaker', '«The Bone Shaper Dragon - Long Version» por hollowmaker en MakerWorld.', 'https://makerworld.com/en/models/916480-the-bone-shaper-dragon-long-version', 'https://makerworld.bblmw.com/makerworld/model/US71516df67ba914/design/2024-12-26_c47a49303b8e8.jpg?x-oss-process=image/resize,w_600/format,webp', false, '{dragon,articulado}'),
  ('Articulated Duskscale Snake', 'mw-duskscale-snake', 'mesh_3mf', 'nc', 'Standard Digital File License (solo uso personal)', 'https://makerworld.com/en/models/956437-articulated-duskscale-snake', 'hollowmaker', '«Articulated Duskscale Snake» por hollowmaker en MakerWorld.', 'https://makerworld.com/en/models/956437-articulated-duskscale-snake', 'https://makerworld.bblmw.com/makerworld/model/USfedcabd2f5e876/design/2025-01-05_4b0e7ddc6040d.jpg?x-oss-process=image/resize,w_600/format,webp', false, '{serpiente,articulado}');

-- Una versión por modelo. Los archivos llegan al subirlos en el Lab (F7).
insert into public.model_versions (model_id, version, change_summary)
select id, 1, case when source_type = 'parametric' then 'Plantilla paramétrica inicial.' else 'Referencia de MakerWorld. Falta subir el 3MF.' end
from public.models;

-- Productos propios (activos y visibles)
insert into public.products (name, slug, description_md, category_id, status, is_visible_in_store, is_featured, featured_sort, fulfillment, lead_time_days, materials, care, seo_title, seo_description) values
  ('Llavero con nombre', 'llavero-con-nombre',
   'Una placa con aro y el nombre en relieve. Escribe el nombre, elige el color y lo imprimimos en PLA.',
   (select id from public.categories where slug = 'llaveros'), 'draft', false, true, 1, 'made_to_order', 2,
   'PLA. 6 cm de largo, 3 mm de grueso.', 'No lo dejes dentro del coche al sol: el PLA se deforma arriba de 55 °C.',
   'Llavero con nombre impreso en 3D', 'Llavero personalizado con nombre en relieve. Listo en 2 días.'),
  ('Adorno navideño con nombre', 'adorno-navideno-con-nombre',
   'Esfera para el árbol con el nombre al frente y gancho integrado. Dos colores en una sola impresión.',
   (select id from public.categories where slug = 'adornos'), 'draft', false, true, 2, 'made_to_order', 3,
   'PLA. 7 cm de diámetro.', 'Límpialo con un paño seco.',
   'Adorno navideño con nombre', 'Esfera navideña impresa en 3D con el nombre que tú elijas.'),
  ('Cortador de galletas estrella', 'cortador-de-galletas-estrella',
   'Cortador con filo delgado y borde ancho para apoyar la mano. Ideal para galletas de mantequilla y fondant.',
   (select id from public.categories where slug = 'cocina'), 'draft', false, true, 3, 'both', 2,
   'PLA apto para contacto breve con masa.', 'Lávalo a mano con agua tibia. No uses lavavajillas.',
   'Cortador de galletas estrella', 'Cortador de galletas en forma de estrella, chico o grande.'),
  ('Litofanía con tu foto', 'litofania-con-tu-foto',
   'Tu foto convertida en relieve: se ve completa al ponerla frente a la luz. Envíanos la imagen después de pagar.',
   (select id from public.categories where slug = 'decoracion'), 'draft', false, true, 4, 'made_to_order', 4,
   'PLA blanco. 10 × 15 cm.', 'Colócala frente a una lámpara o ventana.',
   'Litofanía personalizada', 'Litofanía impresa en 3D a partir de tu foto.'),
  ('Maceta geométrica', 'maceta-geometrica',
   'Maceta facetada con plato y orificio de drenaje, para suculentas y cactus pequeños.',
   (select id from public.categories where slug = 'decoracion'), 'draft', false, true, 5, 'stock', 2,
   'PETG. 9 cm de alto.', 'Resiste el agua. No la expongas al sol directo todo el día.',
   'Maceta geométrica impresa en 3D', 'Maceta facetada para suculentas con plato incluido.'),
  ('Letrero de puerta con nombre', 'letrero-de-puerta-con-nombre',
   'Letrero para la puerta del cuarto con el nombre en relieve y dos perforaciones para colgarlo.',
   (select id from public.categories where slug = 'decoracion'), 'draft', false, false, 0, 'made_to_order', 3,
   'PLA. 20 × 8 cm.', 'Límpialo con un paño seco.',
   'Letrero de puerta con nombre', 'Letrero personalizado para puerta impreso en 3D.'),
  ('Set de cortadores navideños', 'set-de-cortadores-navidenos',
   'Cuatro cortadores: árbol, estrella, muñeco de jengibre y bastón.',
   (select id from public.categories where slug = 'cocina'), 'draft', false, false, 0, 'both', 3,
   'PLA apto para contacto breve con masa.', 'Lávalos a mano con agua tibia.',
   'Set de cortadores navideños', 'Cuatro cortadores de galletas con formas navideñas.'),
  ('Soporte para celular', 'soporte-para-celular',
   'Soporte de escritorio con ángulo para videollamadas y hueco para el cable del cargador.',
   (select id from public.categories where slug = 'escritorio'), 'draft', false, false, 0, 'stock', 2,
   'PLA. Para celulares de hasta 9 mm de grueso con funda.', 'Límpialo con un paño seco.',
   'Soporte para celular de escritorio', 'Soporte para celular impreso en 3D.');

insert into public.variants (product_id, sku, name, price_cents, model_version_id, customizable, default_params, sort)
select p.id, v.sku, v.name, v.price_cents,
       (select mv.id from public.model_versions mv join public.models m on m.id = mv.model_id where m.slug = v.model_slug),
       v.customizable, v.params::jsonb, v.sort
from (values
  ('llavero-con-nombre', 'LLA-NOM-1C', 'Un color', 18900, 'llavero-nombre', true, '{"text":"Sofía"}', 1),
  ('llavero-con-nombre', 'LLA-NOM-2C', 'Dos colores', 21900, 'llavero-nombre', true, '{"text":"Sofía"}', 2),
  ('adorno-navideno-con-nombre', 'ADO-ESF-NOM', 'Esfera', 24900, 'adorno-esfera', true, '{"text":"Mateo"}', 1),
  ('cortador-de-galletas-estrella', 'COR-EST-08', 'Chico, 8 cm', 15900, 'cortador-estrella', false, '{}', 1),
  ('cortador-de-galletas-estrella', 'COR-EST-12', 'Grande, 12 cm', 18900, 'cortador-estrella', false, '{}', 2),
  ('litofania-con-tu-foto', 'LIT-10x15', '10 × 15 cm', 32900, 'litofania-rect', false, '{}', 1),
  ('maceta-geometrica', 'MAC-GEO-09', '9 cm', 27900, 'maceta-geometrica', false, '{}', 1),
  ('letrero-de-puerta-con-nombre', 'LET-PUE-20', '20 cm', 34900, 'letrero-puerta', true, '{"text":"Valeria"}', 1),
  ('set-de-cortadores-navidenos', 'COR-NAV-SET4', 'Set de 4', 29900, 'cortadores-navidad', false, '{}', 1),
  ('soporte-para-celular', 'SOP-CEL-01', 'Único', 14900, 'soporte-celular', false, '{}', 1)
) as v(product_slug, sku, name, price_cents, model_slug, customizable, params, sort)
join public.products p on p.slug = v.product_slug;

insert into public.product_images (product_id, storage_path, alt, sort, kind)
select p.id, i.path, i.alt, 0, 'render'
from (values
  ('llavero-con-nombre', '/catalogo/llavero-con-nombre.jpg', 'Llavero impreso en 3D, color hueso, con el nombre Sofía en azul'),
  ('adorno-navideno-con-nombre', '/catalogo/adorno-navideno.jpg', 'Esfera navideña roja colgada, con el nombre Mateo en relieve'),
  ('cortador-de-galletas-estrella', '/catalogo/cortador-estrella.jpg', 'Cortador de galletas verde en forma de estrella'),
  ('litofania-con-tu-foto', '/catalogo/litofania.jpg', 'Litofanía iluminada desde atrás, con un retrato visible'),
  ('maceta-geometrica', '/catalogo/maceta-geometrica.jpg', 'Maceta facetada gris con una suculenta pequeña'),
  ('letrero-de-puerta-con-nombre', '/catalogo/letrero-puerta.jpg', 'Letrero de puerta color hueso con el nombre Valeria en rojo'),
  ('set-de-cortadores-navidenos', '/catalogo/cortadores-navidad.jpg', 'Cuatro cortadores: árbol, estrella, muñeco de jengibre y bastón'),
  ('soporte-para-celular', '/catalogo/soporte-celular.jpg', 'Soporte de escritorio impreso en 3D con un celular')
) as i(product_slug, path, alt)
join public.products p on p.slug = i.product_slug;

-- Publica los productos propios (pasa por el bloqueo de licencias).
update public.products
set status = 'active', is_visible_in_store = true
where slug in ('llavero-con-nombre', 'adorno-navideno-con-nombre', 'cortador-de-galletas-estrella',
  'litofania-con-tu-foto', 'maceta-geometrica', 'letrero-de-puerta-con-nombre',
  'set-de-cortadores-navidenos', 'soporte-para-celular');

insert into public.product_collections (product_id, collection_id, sort)
select p.id, c.id, row_number() over ()
from public.products p, public.collections c
where c.slug = 'navidad'
  and p.slug in ('adorno-navideno-con-nombre', 'set-de-cortadores-navidenos', 'llavero-con-nombre', 'letrero-de-puerta-con-nombre');

-- Productos en borrador a partir de MakerWorld (sin personajes de terceros). Precio estimado
-- antes de rebanar; el admin bloquea publicarlos hasta registrar una licencia comercial.
insert into public.products (name, slug, description_md, category_id, status, is_visible_in_store, fulfillment, lead_time_days, materials)
select v.name, v.slug, v.description, (select id from public.categories where slug = 'figuras'), 'draft', false, 'made_to_order', v.days,
       'Precio estimado. Confírmalo al rebanar el 3MF en el Lab.'
from (values
  ('Gato giratorio', 'gato-giratorio', 'Gato que gira sobre su base. Modelo de 阿达 en MakerWorld.', 2),
  ('Mapache articulado', 'mapache-articulado', 'Mapache con textura tejida y extremidades móviles. Modelo de TomczukCustoms.', 3),
  ('Ballena jorobada flexible', 'ballena-jorobada-flexible', 'Ballena articulada que se imprime en una pieza. Modelo de 3D_Flexseeds.', 2),
  ('Tiburón ballena flexible', 'tiburon-ballena-flexible', 'Tiburón ballena articulado de una pieza. Modelo de 3D_Flexseeds.', 2),
  ('Dragón con mandíbula móvil', 'dragon-mandibula-movil', 'Dragón articulado con mandíbula que abre. Modelo de Tomasz Janota.', 3),
  ('Violín 4/4', 'violin-4-4', 'Violín de tamaño completo para armar. Modelo de viu.logic.', 7),
  ('Dragón Toothblade de 36 cm', 'dragon-toothblade-36', 'Dragón articulado de 36 cm. Modelo de hollowmaker.', 4),
  ('Dragón Toothblade mini', 'dragon-toothblade-mini', 'Versión chica del dragón Toothblade. Modelo de hollowmaker.', 2),
  ('Dragón largo de bloques flexibles', 'dragon-bloques-flexibles', 'Dragón largo de piezas tipo bloque. Modelo de hollowmaker.', 4),
  ('Dragón Bone Shaper', 'dragon-bone-shaper', 'Dragón de huesos articulado. Modelo de hollowmaker.', 4),
  ('Dragón Bone Shaper largo', 'dragon-bone-shaper-largo', 'Versión larga del dragón de huesos. Modelo de hollowmaker.', 5),
  ('Serpiente articulada Duskscale', 'serpiente-duskscale', 'Serpiente articulada con boca móvil. Modelo de hollowmaker.', 3)
) as v(name, slug, description, days);

insert into public.variants (product_id, sku, name, price_cents, model_version_id, sort)
select p.id, v.sku, 'Único', v.price_cents,
       (select mv.id from public.model_versions mv join public.models m on m.id = mv.model_id where m.slug = v.model_slug), 1
from (values
  ('gato-giratorio', 'MW-OIIA', 19900, 'mw-oiia-cat'),
  ('mapache-articulado', 'MW-RACCOON', 24900, 'mw-raccoon'),
  ('ballena-jorobada-flexible', 'MW-HUMPBACK', 22900, 'mw-humpback-whale'),
  ('tiburon-ballena-flexible', 'MW-WHALESHARK', 22900, 'mw-whale-shark'),
  ('dragon-mandibula-movil', 'MW-DRAGONJAW', 34900, 'mw-dragon-jaw'),
  ('violin-4-4', 'MW-VIOLIN', 189900, 'mw-violin'),
  ('dragon-toothblade-36', 'MW-TOOTH36', 54900, 'mw-toothblade-36'),
  ('dragon-toothblade-mini', 'MW-TOOTHMINI', 24900, 'mw-toothblade-mini'),
  ('dragon-bloques-flexibles', 'MW-FLEXIBRICKS', 39900, 'mw-flexi-bricks-dragon'),
  ('dragon-bone-shaper', 'MW-BONESHAPER', 44900, 'mw-bone-shaper'),
  ('dragon-bone-shaper-largo', 'MW-BONESHAPERL', 54900, 'mw-bone-shaper-long'),
  ('serpiente-duskscale', 'MW-SNAKE', 29900, 'mw-duskscale-snake')
) as v(product_slug, sku, price_cents, model_slug)
join public.products p on p.slug = v.product_slug;

insert into public.product_images (product_id, storage_path, alt, sort, kind)
select p.id, m.thumbnail_url, 'Foto de referencia del autor en MakerWorld: ' || m.name, 0, 'photo'
from public.products p
join public.variants v on v.product_id = p.id
join public.model_versions mv on mv.id = v.model_version_id
join public.models m on m.id = mv.model_id
where m.source_type = 'mesh_3mf';

-- Contenido de la landing (§5.2). Borrador y publicado empiezan iguales.
insert into public.site_content (section, sort, is_visible, draft, published, published_at)
select section, sort, true, content::jsonb, content::jsonb, now()
from (values
  ('announcement', 0, '{"text":"Pedidos para Navidad hasta el 18 de diciembre."}'),
  ('hero', 1, '{"title":"Lo que pides, impreso en el taller.","subtitle":"Un taller chico en México. Hacemos regalos, piezas de temporada y refacciones. El precio que ves es el que pagas.","product_slug":"adorno-navideno-con-nombre","default_text":"Mateo","mode":"image","image_url":"/catalogo/adorno-navideno.jpg","image_alt":"Esfera navideña roja con el nombre Mateo en relieve","colors":[{"name":"Marfil","hex":"#F3EFE4"},{"name":"Negro","hex":"#1C1C1C"},{"name":"Azul","hex":"#1F4FD8"},{"name":"Rojo","hex":"#C53434"},{"name":"Verde","hex":"#2F7D4A"}]}'),
  ('season', 2, '{"collection_slug":"navidad"}'),
  ('featured', 3, '{"title":"Lo más pedido"}'),
  ('how', 4, '{"title":"Cómo funciona","steps":[{"title":"Eliges","body":"Un llavero, un adorno o un cortador del catálogo."},{"title":"Personalizas","body":"Escribes el nombre y ves la pieza antes de pagar."},{"title":"Pagas","body":"Tarjeta, OXXO o SPEI. El precio no sube después."},{"title":"Lo recibes","body":"Lo imprimimos y lo recoges o te lo enviamos."}]}'),
  ('special_orders', 5, '{"title":"Pedidos especiales","body":"Sube una foto o describe la pieza. Te cotizamos con el filamento y el tiempo reales."}'),
  ('faq', 6, '{"title":"Preguntas","items":[{"q":"¿Cuánto tarda?","a":"Una pieza chica suele estar lista en 2 días. En Navidad pide con más margen."},{"q":"¿Puedo pagar en OXXO?","a":"Sí. Tarjeta, OXXO y SPEI entran en el checkout."},{"q":"¿El color es el de la pantalla?","a":"La muestra es una aproximación. El filamento real se elige en el taller."},{"q":"¿Hacen envíos?","a":"Sí. Recoges en el taller, entregamos en la zona o enviamos por paquetería."}]}'),
  ('footer', 7, '{"blurb":"Impresión 3D bajo pedido. Recoges en el taller o te lo enviamos.","whatsapp":"","instagram":"","facebook":"https://www.facebook.com/eje.z.craft"}')
) as s(section, sort, content);

-- La sección «Del taller» espera time-lapses reales; queda oculta hasta subirlos.
insert into public.site_content (section, sort, is_visible, draft, published)
values ('workshop', 5, false, '{"title":"Del taller"}', '{"title":"Del taller"}');

insert into public.settings (key, value) values
  ('business', '{"name":"Eje Z Craft","timezone":"America/Mexico_City","currency":"MXN"}');

-- Inventario (F4): filamentos PLA Basic de Bambu Lab, carretes y las 4 ranuras del AMS.
-- Los saldos se cargan con las funciones del libro mayor para que la conciliación cuadre.
insert into public.filaments (material, brand, name, color_name, color_hex, cost_per_kg_cents, min_grams, is_available_for_customers, sort) values
  ('PLA', 'Bambu Lab', 'PLA Basic', 'Marfil', '#F3EFE4', 39900, 250, true, 1),
  ('PLA', 'Bambu Lab', 'PLA Basic', 'Negro', '#1C1C1C', 39900, 250, true, 2),
  ('PLA', 'Bambu Lab', 'PLA Basic', 'Azul', '#1F4FD8', 39900, 250, true, 3),
  ('PLA', 'Bambu Lab', 'PLA Basic', 'Rojo', '#C53434', 39900, 250, true, 4),
  ('PLA', 'Bambu Lab', 'PLA Basic', 'Verde', '#2F7D4A', 39900, 200, true, 5),
  ('PLA', 'Bambu Lab', 'PLA Basic', 'Blanco', '#FFFFFF', 39900, 250, true, 6),
  ('PLA', 'Bambu Lab', 'PLA Basic', 'Gris', '#8E9089', 39900, 200, true, 7),
  ('PLA', 'Bambu Lab', 'PLA Basic', 'Amarillo', '#F4C430', 39900, 200, true, 8),
  ('PLA', 'Bambu Lab', 'PLA Basic', 'Naranja', '#F28C28', 39900, 200, true, 9),
  ('PLA', 'Bambu Lab', 'PLA Basic', 'Morado', '#6B3FA0', 39900, 200, true, 10),
  ('PETG', 'Bambu Lab', 'PETG HF', 'Gris oscuro', '#4A4F55', 44900, 300, false, 20)
on conflict (material, brand, name, color_name) do nothing;

do $$
declare
  s public.spools;
  fil uuid;
  spec record;
begin
  if exists (select 1 from public.spools) then
    return;
  end if;
  -- color, gramos que quedan, ranura del AMS (null = en el anaquel), sellado
  for spec in
    select * from (values
      ('PLA', 'Marfil', 640.0, 1, false),
      ('PLA', 'Negro', 820.0, 2, false),
      ('PLA', 'Azul', 510.0, 3, false),
      ('PLA', 'Rojo', 145.0, 4, false),
      ('PLA', 'Verde', 1000.0, null, true),
      ('PLA', 'Blanco', 1000.0, null, true),
      ('PLA', 'Gris', 300.0, null, false),
      ('PLA', 'Amarillo', 1000.0, null, true),
      ('PLA', 'Naranja', 150.0, null, false),
      ('PETG', 'Gris oscuro', 900.0, null, false)
    ) as t(material, color, remaining, slot, sealed)
  loop
    select id into fil from public.filaments
    where material = spec.material::public.filament_material and color_name = spec.color;
    s := public.register_spool(fil, 1000, case when spec.material = 'PETG' then 44900 else 39900 end,
      current_date - 15, 'Carrete inicial');
    if spec.remaining < 1000 then
      perform public.set_spool_weight(s.id, spec.remaining, 'Pesaje inicial');
    end if;
    if not spec.sealed then
      perform public.set_spool_state(s.id, 'open', spec.slot::smallint);
    end if;
  end loop;
end;
$$;

-- Producto terminado para los productos de existencias.
insert into public.stock_items (variant_id, label, min_qty, location)
select v.id, t.label, t.min_qty, 'Anaquel A'
from (values
  ('MAC-GEO-09', 'Gris oscuro', 2),
  ('SOP-CEL-01', 'Negro', 2),
  ('COR-EST-08', 'Verde', 3),
  ('COR-EST-12', 'Verde', 2),
  ('COR-NAV-SET4', 'Rojo', 1)
) as t(sku, label, min_qty)
join public.variants v on v.sku = t.sku
on conflict (variant_id, params_hash) do nothing;

do $$
declare
  item record;
begin
  for item in
    select s.id, t.qty from public.stock_items s
    join public.variants v on v.id = s.variant_id
    join (values ('MAC-GEO-09', 3), ('SOP-CEL-01', 1), ('COR-EST-08', 6), ('COR-NAV-SET4', 2)) as t(sku, qty) on t.sku = v.sku
    where s.qty_on_hand = 0 and not exists (select 1 from public.inventory_movements m where m.stock_item_id = s.id)
  loop
    perform public.adjust_stock(item.id, item.qty, 'Inventario inicial', 'production');
  end loop;
end;
$$;

-- F3 (tienda): mismos cambios que la migración 20261117000010_tienda.sql, que en una base nueva
-- corre antes de este seed. Las filas legales ya las inserta la migración.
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

-- Banner de la temporada de Navidad (ilustración en /public; el admin puede subir una foto).
update public.collections set hero_image = '/catalogo/navidad-arboles.jpg'
where slug = 'navidad';

-- Manifiestos de los paramétricos propios (migración 20261117000009). Solo llena los vacíos.
select public.apply_default_manifests();
