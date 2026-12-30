-- ═══════════════════════════════════════════════════════════════════════════
-- 0086_musica_listas_y_escuchas.sql — Página de canción, buscador, listas de
-- reproducción, letras y estadísticas para el artista.
--
-- Escuchas y visitas: sólo existe el TOTAL POR DÍA. Para no contar dos veces a la
-- misma persona se guarda un seudónimo con clave (nunca la IP ni la cuenta) que
-- caduca a las 24 horas. Entra únicamente con un comprobante firmado por el Worker,
-- igual que los reportes anónimos (0040): la clave pública no alcanza para inflarlas.
--
-- Listas: privadas por defecto. Escritura sólo por RPC. Forward-only.
-- ═══════════════════════════════════════════════════════════════════════════
begin;

insert into public.reserved_usernames(name) values
  ('musica'), ('cancion'), ('canciones'), ('lista'), ('listas'), ('eventos'), ('evento'), ('agenda'), ('estadisticas')
on conflict (name) do nothing;

-- ─── Tablas ───────────────────────────────────────────────────────────────

create table private.playlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80 and name = btrim(name)),
  description text check (description is null or (char_length(description) between 1 and 300 and description = btrim(description))),
  is_public boolean not null default false,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);
create index playlists_user_idx on private.playlists(user_id, updated_at desc);

create table private.playlist_tracks (
  playlist_id uuid not null references private.playlists(id) on delete cascade,
  track_id uuid not null references public.music_feed(id) on delete cascade,
  position integer not null check (position > 0),
  added_at timestamptz not null default clock_timestamp(),
  primary key (playlist_id, track_id)
);
create index playlist_tracks_order_idx on private.playlist_tracks(playlist_id, position);
create index playlist_tracks_track_idx on private.playlist_tracks(track_id);

create table private.song_lyrics (
  track_id uuid primary key references public.music_feed(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 8000 and body = btrim(body)),
  updated_at timestamptz not null default clock_timestamp()
);

create table private.daily_metrics (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  -- Nulo = visita al perfil. Con valor = escucha de esa canción.
  track_id uuid references public.music_feed(id) on delete cascade,
  day date not null,
  total integer not null check (total > 0),
  constraint daily_metrics_key unique nulls not distinct (profile_id, track_id, day)
);
create index daily_metrics_track_idx on private.daily_metrics(track_id, day) where track_id is not null;

create table private.metric_windows (
  subject text not null check (subject ~ '^[0-9a-f]{64}$'),
  -- Canción, perfil o el contador general de esa red.
  item text not null check (char_length(item) between 1 and 60),
  started_at timestamptz not null,
  request_count integer not null default 1 check (request_count > 0),
  primary key (subject, item)
);
create index metric_windows_expiry_idx on private.metric_windows(started_at);

-- Sin depender del esquema de citext, que 0013 mueve según la instalación.
create index profiles_username_lower_idx on public.profiles(lower(username::text));

-- La escucha llega con la dirección del audio: es lo único que conoce el motor.
create index music_feed_item_key_idx on public.music_feed(item_key) where item_key is not null;

alter table private.playlists enable row level security;
alter table private.playlist_tracks enable row level security;
alter table private.song_lyrics enable row level security;
alter table private.daily_metrics enable row level security;
alter table private.metric_windows enable row level security;
revoke all on private.playlists, private.playlist_tracks, private.song_lyrics, private.daily_metrics,
  private.metric_windows from public, anon, authenticated;

-- ─── Canciones ────────────────────────────────────────────────────────────

-- Una sola forma de fila para buscador, página de canción, listas y favoritos.
create type public.song_row as (
  id uuid, profile_id uuid, title text, audio_url text, cover_image_url text, duration_seconds integer,
  created_at timestamptz, artist_name text, username text, is_group boolean, plays bigint, likes bigint
);

create function private.song_rows(p_ids uuid[]) returns setof public.song_row
language sql stable security definer set search_path = '' as $$
  select m.id, m.profile_id, m.title, m.audio_url, m.cover_image_url, m.duration_seconds, m.created_at,
    coalesce(nullif(p.display_name, ''), p.username::text), p.username::text, p.profile_type = 'band',
    coalesce((select sum(d.total) from private.daily_metrics d where d.track_id = m.id), 0)::bigint,
    (select count(*) from private.feed_likes l where l.kind = 'track' and l.item_id = m.id::text)
  from unnest(p_ids) with ordinality as wanted(id, pos)
  join public.music_feed m on m.id = wanted.id
  join public.profiles p on p.id = m.profile_id
  where p.is_suspended is not true and p.username is not null and not private.convocatoria_oculta(p.id)
  order by wanted.pos;
$$;

create function public.buscar_musica(p_consulta text default null, p_orden text default 'recientes', p_desde integer default 0)
returns setof public.song_row
language plpgsql stable security definer set search_path = '' as $$
declare v_q text := nullif(public.normalizar_busqueda(coalesce(p_consulta, '')), '');
begin
  if char_length(coalesce(p_consulta, '')) > 120 or p_orden is null or p_orden not in ('recientes', 'populares')
    or p_desde is null or p_desde not between 0 and 2000 then
    raise exception 'solicitud_invalida' using errcode = '22023';
  end if;
  return query select r.* from private.song_rows(array(
    select m.id from public.music_feed m join public.profiles p on p.id = m.profile_id
    left join lateral (
      -- Popular = escuchas del último mes más los me gusta, que valen por varias.
      select coalesce((select sum(d.total) from private.daily_metrics d
          where d.track_id = m.id and d.day > private.hoy_lima() - 30), 0)
        + 3 * (select count(*) from private.feed_likes l where l.kind = 'track' and l.item_id = m.id::text) as score
    ) rank on p_orden = 'populares'
    where p.is_suspended is not true and p.username is not null and not private.convocatoria_oculta(p.id)
      and (v_q is null or strpos(public.normalizar_busqueda(m.title || ' ' || coalesce(p.display_name, '') || ' ' || p.username::text), v_q) > 0)
    order by rank.score desc nulls last, m.created_at desc, m.id desc
    -- Una de más: así el cliente sabe si hay otra página.
    limit 25 offset p_desde
  )) r;
end;
$$;

create function public.cancion_publica(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select to_jsonb(r) || jsonb_build_object('lyrics', (select y.body from private.song_lyrics y where y.track_id = r.id))
  from private.song_rows(array[p_id]) r;
$$;

create function public.guardar_letra(p_track_id uuid, p_letra text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_body text := nullif(btrim(coalesce(p_letra, '')), '');
begin
  if auth.uid() is null then raise exception 'sesion_requerida' using errcode = '42501'; end if;
  if not exists (select 1 from public.music_feed m where m.id = p_track_id and private.gestiona_perfil(m.profile_id)) then
    raise exception 'sin_permiso' using errcode = '42501';
  end if;
  perform private.social_write('letras', 60, 3600);
  if v_body is null then
    delete from private.song_lyrics where track_id = p_track_id;
  else
    insert into private.song_lyrics as y (track_id, body) values (p_track_id, v_body)
      on conflict (track_id) do update set body = excluded.body, updated_at = clock_timestamp();
  end if;
  return v_body is not null;
end;
$$;

-- ─── Favoritos y listas ───────────────────────────────────────────────────

create function public.mis_canciones_favoritas(p_desde integer default 0) returns setof public.song_row
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'sesion_requerida' using errcode = '42501'; end if;
  if p_desde is null or p_desde not between 0 and 10000 then raise exception 'solicitud_invalida' using errcode = '22023'; end if;
  return query select r.* from private.song_rows(array(
    select m.id from private.feed_likes l join public.music_feed m on m.id::text = l.item_id
    where l.user_id = auth.uid() and l.kind = 'track'
    order by l.created_at desc, m.id limit 51 offset p_desde)) r;
end;
$$;

create function private.playlist_visible(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.playlists l where l.id = p_id and (l.user_id = auth.uid()
    -- Pública: sólo mientras su autor tenga un perfil activo que la respalde.
    or (l.is_public and exists (select 1 from public.profiles p where p.user_id = l.user_id and p.username is not null
      and p.is_suspended is not true and not private.convocatoria_oculta(p.id)))));
$$;

create function public.mis_listas(p_track_id uuid default null)
returns table (id uuid, name text, description text, is_public boolean, total bigint, contains boolean, cover text, updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select l.id, l.name, l.description, l.is_public,
    (select count(*) from private.playlist_tracks t where t.playlist_id = l.id),
    p_track_id is not null and exists (select 1 from private.playlist_tracks t where t.playlist_id = l.id and t.track_id = p_track_id),
    (select m.cover_image_url from private.playlist_tracks t join public.music_feed m on m.id = t.track_id
      where t.playlist_id = l.id and m.cover_image_url is not null order by t.position limit 1),
    l.updated_at
  from private.playlists l where auth.uid() is not null and l.user_id = auth.uid()
  order by l.updated_at desc, l.id;
$$;

create function public.guardar_lista(p_id uuid, p_nombre text, p_descripcion text, p_publica boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_desc text := nullif(btrim(coalesce(p_descripcion, '')), '');
begin
  if auth.uid() is null then raise exception 'sesion_requerida' using errcode = '42501'; end if;
  perform private.social_write('listas', 120, 3600);
  -- Lo que se publica con el nombre de alguien exige un perfil activo.
  if coalesce(p_publica, false) and not exists (select 1 from public.profiles p
      where p.user_id = auth.uid() and p.username is not null and p.is_suspended is not true) then
    raise exception 'perfil_requerido' using errcode = '42501';
  end if;
  if p_id is null then
    perform pg_advisory_xact_lock(hashtextextended('vibe:listas:' || auth.uid()::text, 0));
    if (select count(*) from private.playlists l where l.user_id = auth.uid()) >= 100 then
      raise exception 'limite_de_listas' using errcode = 'check_violation';
    end if;
    insert into private.playlists(user_id, name, description, is_public)
      values (auth.uid(), btrim(p_nombre), v_desc, coalesce(p_publica, false)) returning playlists.id into v_id;
    return v_id;
  end if;
  update private.playlists l set name = btrim(p_nombre), description = v_desc, is_public = coalesce(p_publica, false),
    updated_at = clock_timestamp() where l.id = p_id and l.user_id = auth.uid() returning l.id into v_id;
  if v_id is null then raise exception 'sin_permiso' using errcode = '42501'; end if;
  return v_id;
end;
$$;

create function public.borrar_lista(p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'sesion_requerida' using errcode = '42501'; end if;
  delete from private.playlists l where l.id = p_id and l.user_id = auth.uid();
  return found;
end;
$$;

create function public.poner_en_lista(p_id uuid, p_track_id uuid, p_dentro boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'sesion_requerida' using errcode = '42501'; end if;
  if p_dentro is null then raise exception 'solicitud_invalida' using errcode = '22023'; end if;
  perform 1 from private.playlists l where l.id = p_id and l.user_id = auth.uid() for update;
  if not found then raise exception 'sin_permiso' using errcode = '42501'; end if;
  perform private.social_write('listas-canciones', 600, 3600);
  if p_dentro then
    if not exists (select 1 from private.song_rows(array[p_track_id])) then
      raise exception 'contenido_no_disponible' using errcode = '42501';
    end if;
    if (select count(*) from private.playlist_tracks t where t.playlist_id = p_id) >= 500 then
      raise exception 'lista_llena' using errcode = 'check_violation';
    end if;
    insert into private.playlist_tracks(playlist_id, track_id, position)
      select p_id, p_track_id, coalesce(max(t.position), 0) + 1 from private.playlist_tracks t where t.playlist_id = p_id
      on conflict do nothing;
  else
    delete from private.playlist_tracks t where t.playlist_id = p_id and t.track_id = p_track_id;
  end if;
  update private.playlists l set updated_at = clock_timestamp() where l.id = p_id;
  return p_dentro;
end;
$$;

-- Recibe el orden completo: un arrastre a medias nunca deja posiciones repetidas.
create function public.ordenar_lista(p_id uuid, p_track_ids uuid[]) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'sesion_requerida' using errcode = '42501'; end if;
  if p_track_ids is null or cardinality(p_track_ids) > 500 then raise exception 'solicitud_invalida' using errcode = '22023'; end if;
  perform 1 from private.playlists l where l.id = p_id and l.user_id = auth.uid() for update;
  if not found then raise exception 'sin_permiso' using errcode = '42501'; end if;
  perform private.social_write('listas-canciones', 600, 3600);
  -- Lo que no viene en la petición (oculto o agregado en otra pestaña) va al final.
  update private.playlist_tracks t set position = o.nuevo from (
    select x.track_id, row_number() over (order by array_position(p_track_ids, x.track_id) nulls last, x.position)::integer as nuevo
    from private.playlist_tracks x where x.playlist_id = p_id) o
  where t.playlist_id = p_id and t.track_id = o.track_id and t.position <> o.nuevo;
  update private.playlists l set updated_at = clock_timestamp() where l.id = p_id;
  return true;
end;
$$;

create function public.lista_de_canciones(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', l.id, 'name', l.name, 'description', l.description, 'is_public', l.is_public,
    'is_owner', l.user_id is not distinct from auth.uid(), 'updated_at', l.updated_at,
    'author', (select jsonb_build_object('username', p.username, 'name', coalesce(nullif(p.display_name, ''), p.username::text))
      from public.profiles p where p.user_id = l.user_id and p.username is not null and p.is_suspended is not true
      order by p.profile_type = 'artist' desc limit 1),
    'tracks', (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from private.song_rows(array(
      select t.track_id from private.playlist_tracks t where t.playlist_id = l.id order by t.position, t.added_at)) r))
  from private.playlists l where l.id = p_id and private.playlist_visible(l.id);
$$;

-- ─── Escuchas y visitas ───────────────────────────────────────────────────

create function public.registrar_metrica(p_payload text, p_signature text) returns boolean
language plpgsql security definer set search_path = '' set lock_timeout = '2s' as $$
declare
  v jsonb; v_key text; v_expected bytea; v_given bytea; v_diff integer := 0;
  v_subject text; v_profile uuid; v_track uuid; v_item text; v_count integer; v_now timestamptz := clock_timestamp();
begin
  if p_payload is null or octet_length(p_payload) > 4096 or p_signature is null or p_signature !~ '^[0-9a-f]{64}$' then
    raise exception 'comprobante_invalido' using errcode = '42501';
  end if;
  begin v := p_payload::jsonb; exception when invalid_text_representation then
    raise exception 'comprobante_invalido' using errcode = '42501'; end;
  select secret_hex into v_key from private.anonymous_gateway_keys where key_id = v->>'keyId';
  if v_key is null then raise exception 'servicio_no_disponible' using errcode = 'PT503'; end if;
  v_expected := extensions.hmac(convert_to(E'vibe-metric\n' || p_payload, 'UTF8'), decode(v_key, 'hex'), 'sha256');
  v_given := decode(p_signature, 'hex');
  for i in 0..31 loop v_diff := v_diff | (get_byte(v_expected, i) # get_byte(v_given, i)); end loop;
  v_subject := v->>'subject';
  if v_diff <> 0 or v->>'version' is distinct from '1' or not coalesce(v->>'issuedAt' ~ '^[0-9]{1,12}$', false)
    or not coalesce(v_subject ~ '^[0-9a-f]{64}$', false) or not coalesce(v->>'kind' in ('escucha', 'visita'), false) then
    raise exception 'comprobante_invalido' using errcode = '42501';
  end if;
  if abs(extract(epoch from v_now) - (v->>'issuedAt')::numeric) > 30 then
    raise exception 'comprobante_vencido' using errcode = '42501';
  end if;

  if v->>'kind' = 'escucha' then
    select m.id, m.profile_id into v_track, v_profile from public.music_feed m
      where m.item_key = private.audio_key(v->>'value') order by m.created_at limit 1;
    if v_track is null then
      -- Agregadas a mano, sin huella guardada: se compara la dirección exacta.
      select m.id, m.profile_id into v_track, v_profile from public.music_feed m
        where m.item_key is null and m.audio_url = v->>'value' order by m.created_at limit 1;
    end if;
    v_item := v_track::text;
  else
    select p.id into v_profile from public.profiles p where lower(p.username::text) = lower(v->>'value');
    v_item := 'p:' || v_profile::text;
  end if;
  -- Lo propio no cuenta: escucharse no es audiencia.
  if v_profile is null or not private.profile_is_active(v_profile) or private.gestiona_perfil(v_profile) then return false; end if;

  delete from private.metric_windows where (subject, item) in (select w.subject, w.item from private.metric_windows w
    where w.started_at < v_now - interval '1 day' order by w.started_at limit 64 for update skip locked);

  -- Techo por red: 240 por hora alcanza para una radio encendida, no para un bot.
  insert into private.metric_windows as w (subject, item, started_at) values (v_subject, 'total', v_now)
  on conflict (subject, item) do update set
    started_at = case when w.started_at <= v_now - interval '1 hour' then v_now else w.started_at end,
    request_count = case when w.started_at <= v_now - interval '1 hour' then 1 else least(w.request_count + 1, 1000) end
  returning request_count into v_count;
  if v_count > 240 then return false; end if;

  -- Repetir la misma canción cuenta a la media hora; volver al perfil, al otro día.
  insert into private.metric_windows as w (subject, item, started_at) values (v_subject, v_item, v_now)
  on conflict (subject, item) do update set started_at = excluded.started_at
    where w.started_at <= v_now - case when v_track is null then interval '1 day' else interval '30 minutes' end;
  if not found then return false; end if;

  insert into private.daily_metrics as d (profile_id, track_id, day, total) values (v_profile, v_track, private.hoy_lima(), 1)
    on conflict on constraint daily_metrics_key do update set total = d.total + 1;
  return true;
end;
$$;

create function public.estadisticas_perfil(p_profile_id uuid, p_dias integer default 28) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_hoy date := private.hoy_lima(); v_desde date; v_corte timestamptz;
begin
  if not private.gestiona_perfil(p_profile_id) then raise exception 'sin_permiso' using errcode = '42501'; end if;
  if p_dias is null or p_dias not in (7, 28, 90) then raise exception 'solicitud_invalida' using errcode = '22023'; end if;
  v_desde := v_hoy - (p_dias - 1);
  v_corte := v_desde::timestamp at time zone 'America/Lima';
  return jsonb_build_object(
    'dias', (select jsonb_agg(jsonb_build_object('dia', g.dia::date,
        'escuchas', coalesce((select sum(d.total) from private.daily_metrics d where d.profile_id = p_profile_id and d.track_id is not null and d.day = g.dia::date), 0),
        'visitas', coalesce((select sum(d.total) from private.daily_metrics d where d.profile_id = p_profile_id and d.track_id is null and d.day = g.dia::date), 0)) order by g.dia)
      from generate_series(v_desde::timestamp, v_hoy::timestamp, interval '1 day') g(dia)),
    'escuchas_antes', (select coalesce(sum(d.total), 0) from private.daily_metrics d where d.profile_id = p_profile_id
      and d.track_id is not null and d.day >= v_desde - p_dias and d.day < v_desde),
    'visitas_antes', (select coalesce(sum(d.total), 0) from private.daily_metrics d where d.profile_id = p_profile_id
      and d.track_id is null and d.day >= v_desde - p_dias and d.day < v_desde),
    'seguidores', (select count(*) from private.profile_follows f where f.followed_id = p_profile_id),
    'seguidores_nuevos', (select count(*) from private.profile_follows f where f.followed_id = p_profile_id and f.created_at >= v_corte),
    'me_gusta_nuevos', (select count(*) from private.feed_likes l join public.music_feed m on l.kind = 'track' and l.item_id = m.id::text
      where m.profile_id = p_profile_id and l.created_at >= v_corte),
    'canciones', (select coalesce(jsonb_agg(to_jsonb(s) order by s.escuchas desc, s.total desc, s.title), '[]'::jsonb) from (
      select m.id, m.title, m.cover_image_url,
        coalesce((select sum(d.total) from private.daily_metrics d where d.track_id = m.id and d.day >= v_desde), 0) as escuchas,
        coalesce((select sum(d.total) from private.daily_metrics d where d.track_id = m.id), 0) as total,
        (select count(*) from private.feed_likes l where l.kind = 'track' and l.item_id = m.id::text) as me_gusta,
        (select count(*) from private.playlist_tracks t where t.track_id = m.id) as en_listas
      from public.music_feed m where m.profile_id = p_profile_id
      order by escuchas desc, total desc, m.title limit 50) s));
end;
$$;

-- ─── Copia de datos propia ────────────────────────────────────────────────
create function public.exportar_mis_listas() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('nombre', l.name, 'descripcion', l.description, 'publica', l.is_public,
    'creada', l.created_at, 'canciones', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'titulo', m.title) order by t.position), '[]'::jsonb)
      from private.playlist_tracks t join public.music_feed m on m.id = t.track_id where t.playlist_id = l.id)) order by l.created_at), '[]'::jsonb)
  from private.playlists l where l.user_id = auth.uid();
$$;

-- ─── Permisos ─────────────────────────────────────────────────────────────
revoke all on function private.song_rows(uuid[]), private.playlist_visible(uuid),
  public.buscar_musica(text, text, integer), public.cancion_publica(uuid), public.guardar_letra(uuid, text),
  public.mis_canciones_favoritas(integer), public.mis_listas(uuid), public.guardar_lista(uuid, text, text, boolean),
  public.borrar_lista(uuid), public.poner_en_lista(uuid, uuid, boolean), public.ordenar_lista(uuid, uuid[]),
  public.lista_de_canciones(uuid), public.registrar_metrica(text, text), public.estadisticas_perfil(uuid, integer),
  public.exportar_mis_listas() from public, anon, authenticated;
grant execute on function public.buscar_musica(text, text, integer), public.cancion_publica(uuid),
  public.lista_de_canciones(uuid), public.registrar_metrica(text, text) to anon, authenticated;
grant execute on function public.guardar_letra(uuid, text), public.mis_canciones_favoritas(integer), public.mis_listas(uuid),
  public.guardar_lista(uuid, text, text, boolean), public.borrar_lista(uuid), public.poner_en_lista(uuid, uuid, boolean),
  public.ordenar_lista(uuid, uuid[]), public.estadisticas_perfil(uuid, integer), public.exportar_mis_listas() to authenticated;

notify pgrst, 'reload schema';
commit;
