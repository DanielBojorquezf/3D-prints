# 0010. Hero con el lema en dos líneas y una sola acción

Fecha: 2026-12-14

## Contexto

El titular del hero era el lema completo a 80px y se partía en tres líneas. Al lado competían dos botones del mismo peso, y el árbol quedaba centrado a media altura, lejos de la barra.

## Decisión

- El lema baja a 72px como máximo (`4.5rem`) y se parte en dos líneas. «otra dimensión.» va en naranja. El naranja sobre marino cumple contraste AA; en el resto de los titulares no se pinta una palabra de otro color.
- Una acción principal: «Ver el catálogo». «Pedir una pieza a medida» es un enlace subrayado, con flecha.
- Debajo, una línea fina y tres datos en fila: «Hecho en México», «Personalizado con tu nombre» y «Precio final sin sorpresas». Sin cifras.
- La foto es el recorte sin fondo, a la derecha y un poco debajo de la barra. El borde izquierdo se funde con el marino. No hay chips en el hero.
- El carrito de la barra vuelve a ser la palabra «Carrito» en una píldora con borde fino. El contador solo aparece si hay piezas.

## Consecuencias

- Si el titular del hero deja de ser el lema, se muestra entero, sin el naranja, y el lema vuelve arriba en cursiva.
- La foto tiene que seguir siendo un recorte de fondo transparente. Un JPEG con fondo se vería como un rectángulo.
