-- Avisos de convocatorias y copia de datos propia.
-- Copia de datos propia: añade red profesional, me gusta, convocatorias y evidencias.
-- Función aparte y no otra versión de exportar_mis_datos(): aquella es una sola
-- sentencia larga y copiarla entera en cada migración ya produjo seis versiones.
begin;
create function public.exportar_mi_actividad_profesional() returns jsonb
language sql stable security definer set search_path = '' as $$
  with me as materialized (
    select p.id from public.profiles p
    where auth.uid() is not null and (p.user_id = auth.uid() or p.owner_user_id = auth.uid())
  )
  select jsonb_build_object(
    'red', public.exportar_mi_red(),
    'me_gusta', public.exportar_mis_me_gusta(),
    'convocatorias', (select coalesce(jsonb_agg(to_jsonb(c) order by c.creada_at, c.id), '[]'::jsonb)
      from public.convocatorias c where c.profile_id in (select id from me)),
    -- Las recibidas contienen mensajes de otras personas: sólo las propias.
    'postulaciones_enviadas', (select coalesce(jsonb_agg(to_jsonb(p) order by p.creada_at, p.id), '[]'::jsonb)
      from public.postulaciones p where p.profile_id in (select id from me)));
$$;
revoke all on function public.exportar_mi_actividad_profesional() from public, anon, authenticated;
grant execute on function public.exportar_mi_actividad_profesional() to authenticated;

-- Postulaciones sin abrir en las convocatorias que gestiona la cuenta.
create function public.mis_postulaciones_nuevas() returns bigint
language sql stable security definer set search_path = '' as $$
  select count(*) from public.postulaciones p join public.convocatorias c on c.id = p.convocatoria_id
  where p.estado = 'enviada' and private.gestiona_perfil(c.profile_id);
$$;
revoke all on function public.mis_postulaciones_nuevas() from public, anon, authenticated;
grant execute on function public.mis_postulaciones_nuevas() to authenticated;
commit;
