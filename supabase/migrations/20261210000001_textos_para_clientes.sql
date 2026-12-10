-- La portada le habla al cliente, no al taller (docs/decisiones/0008-tipografia-hero-y-fotos-marino.md).
-- Solo cambian los textos sembrados: uno ya editado desde el panel queda como está.

-- «Del taller»: quién hace las piezas, sin hablar de rebanado ni filamento.
update public.site_content
set
  draft = case
    when draft ->> 'body' = 'Todo sale de una sola impresora en nuestro taller. Rebanamos cada pieza con el perfil real antes de cotizar, por eso sabemos cuánto filamento y cuánto tiempo lleva.'
      then jsonb_set(draft, '{body}', to_jsonb('Somos un taller chico en México. Cada pieza se imprime cuando la pides, con el nombre y el color que elegiste.'::text))
    else draft
  end,
  published = case
    when published ->> 'body' = 'Todo sale de una sola impresora en nuestro taller. Rebanamos cada pieza con el perfil real antes de cotizar, por eso sabemos cuánto filamento y cuánto tiempo lleva.'
      then jsonb_set(published, '{body}', to_jsonb('Somos un taller chico en México. Cada pieza se imprime cuando la pides, con el nombre y el color que elegiste.'::text))
    else published
  end
where section = 'workshop';

-- «Pedidos especiales»: lo que recibe quien pide, no cómo se calcula.
update public.site_content
set
  draft = case
    when draft ->> 'body' = 'Sube una foto o describe la pieza. Te cotizamos con el filamento y el tiempo reales.'
      then jsonb_set(draft, '{body}', to_jsonb('Sube una foto o describe la pieza. Te decimos el precio y el tiempo de entrega antes de que pagues.'::text))
    else draft
  end,
  published = case
    when published ->> 'body' = 'Sube una foto o describe la pieza. Te cotizamos con el filamento y el tiempo reales.'
      then jsonb_set(published, '{body}', to_jsonb('Sube una foto o describe la pieza. Te decimos el precio y el tiempo de entrega antes de que pagues.'::text))
    else published
  end
where section = 'special_orders';
