-- El titular del hero pasa a ser el lema de la marca: «Tu imaginación en otra dimensión.».
-- Solo cambia el titular sembrado: uno ya editado desde el panel queda como está.
update public.site_content
set
  draft = case
    when draft ->> 'title' = 'Lo que pides, impreso en el taller.'
      then jsonb_set(draft, '{title}', to_jsonb('Tu imaginación en otra dimensión.'::text))
    else draft
  end,
  published = case
    when published ->> 'title' = 'Lo que pides, impreso en el taller.'
      then jsonb_set(published, '{title}', to_jsonb('Tu imaginación en otra dimensión.'::text))
    else published
  end
where section = 'hero';
