-- La banda de Navidad cuelga las piezas del taller: la huella, el nombre, el árbol y el nacimiento.
update public.collections
set hero_image = '/catalogo/navidad-piezas.jpg'
where slug = 'navidad';
