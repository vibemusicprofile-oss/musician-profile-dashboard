-- Copia de datos propia: añade las listas (0086) y la agenda (0087) a la de 0081.
begin;
create or replace function public.exportar_mi_actividad_profesional() returns jsonb
language sql stable security definer set search_path = '' as $$
  with me as materialized (
    select p.id from public.profiles p
    where auth.uid() is not null and (p.user_id = auth.uid() or p.owner_user_id = auth.uid())
  )
  select jsonb_build_object(
    'red', public.exportar_mi_red(),
    'me_gusta', public.exportar_mis_me_gusta(),
    'listas', public.exportar_mis_listas(),
    'eventos', (select coalesce(jsonb_agg(to_jsonb(e) order by e.inicia_at, e.id), '[]'::jsonb)
      from public.eventos e where e.profile_id in (select id from me)),
    'letras', (select coalesce(jsonb_agg(jsonb_build_object('cancion', m.title, 'letra', y.body) order by m.title, m.id), '[]'::jsonb)
      from private.song_lyrics y join public.music_feed m on m.id = y.track_id where m.profile_id in (select id from me)),
    'convocatorias', (select coalesce(jsonb_agg(to_jsonb(c) order by c.creada_at, c.id), '[]'::jsonb)
      from public.convocatorias c where c.profile_id in (select id from me)),
    -- Las recibidas contienen mensajes de otras personas: sólo las propias.
    'postulaciones_enviadas', (select coalesce(jsonb_agg(to_jsonb(p) order by p.creada_at, p.id), '[]'::jsonb)
      from public.postulaciones p where p.profile_id in (select id from me)));
$$;
revoke all on function public.exportar_mi_actividad_profesional() from public, anon, authenticated;
grant execute on function public.exportar_mi_actividad_profesional() to authenticated;
notify pgrst, 'reload schema';
commit;
