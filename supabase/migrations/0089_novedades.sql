-- Novedades de quienes sigue la cuenta: canciones y eventos nuevos. Se calculan al
-- consultarlas, así que un perfil suspendido, un bloqueo o dejar de seguir las
-- retiran solos. Sólo se guarda cuándo se miraron por última vez.
begin;

create table private.news_reads (
  user_id uuid primary key references auth.users(id) on delete cascade,
  seen_at timestamptz not null default clock_timestamp()
);
alter table private.news_reads enable row level security;
revoke all on private.news_reads from public, anon, authenticated;

create function public.mis_novedades()
returns table (tipo text, id uuid, titulo text, imagen text, autor text, username text, fecha timestamptz, ocurre_at timestamptz, zona text, lugar text, nueva boolean)
language sql stable security definer set search_path = '' as $$
  with seguidos as materialized (
    select p.id, coalesce(nullif(btrim(p.display_name), ''), p.username::text) as nombre, p.username::text as username,
      -- Lo que ya estaba publicado al empezar a seguir no es una novedad.
      max(f.created_at) as desde
    from private.profile_follows f
    join public.profiles mio on mio.id = f.follower_id and mio.user_id = auth.uid()
    join public.profiles p on p.id = f.followed_id
    where auth.uid() is not null and p.is_suspended is not true and p.username is not null
      and not private.convocatoria_oculta(p.id)
    group by p.id
  ), visto as (select max(r.seen_at) as at from private.news_reads r where r.user_id = auth.uid())
  select n.tipo, n.id, n.titulo, n.imagen, n.nombre, n.username, n.fecha, n.ocurre_at, n.zona, n.lugar,
    n.fecha > coalesce((select at from visto), '-infinity'::timestamptz)
  from (
    select 'cancion' as tipo, m.id, m.title as titulo, m.cover_image_url as imagen, s.nombre, s.username, m.created_at as fecha,
      null::timestamptz as ocurre_at, null::text as zona, null::text as lugar
    from seguidos s join public.music_feed m on m.profile_id = s.id and m.created_at > s.desde
    union all
    select 'evento', e.id, e.titulo, null, s.nombre, s.username, e.creada_at, e.inicia_at, e.zona, concat_ws(', ', e.lugar, e.ciudad)
    from seguidos s join public.eventos e on e.profile_id = s.id and e.creada_at > s.desde
    -- Un concierto que ya pasó o se canceló deja de ser noticia.
    where e.estado = 'programado' and e.inicia_at > clock_timestamp()
  ) n
  where n.fecha > clock_timestamp() - interval '60 days'
  order by n.fecha desc, n.id limit 30;
$$;

create function public.mis_novedades_nuevas() returns bigint
language sql stable security definer set search_path = '' as $$
  select count(*) from public.mis_novedades() n where n.nueva;
$$;

create function public.marcar_novedades_vistas() returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'sesion_requerida' using errcode = '42501'; end if;
  insert into private.news_reads as r (user_id) values (auth.uid())
    on conflict (user_id) do update set seen_at = clock_timestamp();
  return true;
end;
$$;

revoke all on function public.mis_novedades(), public.mis_novedades_nuevas(), public.marcar_novedades_vistas() from public, anon, authenticated;
grant execute on function public.mis_novedades(), public.mis_novedades_nuevas(), public.marcar_novedades_vistas() to authenticated;
notify pgrst, 'reload schema';
commit;
