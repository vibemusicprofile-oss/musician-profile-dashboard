-- Las canciones publicadas en un perfil llegan solas al feed.
--
-- Hasta aquí `music_feed` sólo se llenaba con un formulario aparte donde había que
-- pegar la dirección del audio: quien subía su música al perfil nunca aparecía en
-- el feed. Los bloques siguen siendo la fuente; esta tabla es su reflejo.
--
-- Identidad: el archivo de audio. Cambiar título, portada u orden, o republicar,
-- conserva la fila y con ella sus comentarios y me gusta. Quitar la canción del
-- perfil la retira del feed. Lo agregado a mano (item_key nulo) no se toca.
begin;

alter table public.music_feed add column item_key text
  check (item_key is null or char_length(item_key) = 32);
create unique index music_feed_profile_item_idx on public.music_feed(profile_id, item_key) where item_key is not null;
comment on column public.music_feed.item_key is
  'Huella del archivo cuando la fila refleja una pista del perfil; nulo si se agregó a mano. La escribe sólo la sincronización.';

-- Misma canción aunque cambie el prefijo o la firma de su dirección.
create function private.audio_key(p_url text) returns text
language sql immutable set search_path = '' as $$
  select md5(coalesce(substring(p_url from '((?:storage/assets/)?audio/[^?#]+)'), split_part(split_part(p_url, '#', 1), '?', 1)));
$$;

create function private.profile_songs(p_profile_id uuid)
returns table (item_key text, title text, audio_url text, cover text, seconds integer, published_at timestamptz)
language sql stable security definer set search_path = '' as $$
  with songs as (
    select b.position_index as p0, a.pos as p1, t.pos as p2, b.created_at,
      t.track->>'title' as title, t.track->>'audioUrl' as audio_url,
      coalesce(nullif(t.track->>'image', ''), nullif(a.album->>'cover', '')) as cover, t.track->>'duration' as duration
    from public.profile_blocks b
    cross join lateral jsonb_array_elements(case when jsonb_typeof(b.content->'albums') = 'array'
      then b.content->'albums' else '[]'::jsonb end) with ordinality as a(album, pos)
    cross join lateral jsonb_array_elements(case when jsonb_typeof(a.album->'tracks') = 'array'
      then a.album->'tracks' else '[]'::jsonb end) with ordinality as t(track, pos)
    where b.profile_id = p_profile_id and b.block_type = 'tracks' and b.is_visible is true
      -- Los álbumes de ejemplo del editor no son música del artista.
      and a.album->'isExample' is distinct from 'true'::jsonb
    union all
    select b.position_index, 0, 0, b.created_at, b.content->>'title', b.content->>'audioUrl',
      nullif(b.content->>'cover', ''), b.content->>'duration'
    from public.profile_blocks b
    where b.profile_id = p_profile_id and b.block_type = 'single' and b.is_visible is true
  )
  select distinct on (private.audio_key(s.audio_url)) private.audio_key(s.audio_url),
    left(coalesce(nullif(btrim(s.title), ''), 'Sin título'), 200), s.audio_url,
    case when s.cover ~ '^(https://|/api/media/)' and char_length(s.cover) <= 2048 then s.cover end,
    case when s.duration ~ '^\d{1,3}:[0-5]\d$'
      then split_part(s.duration, ':', 1)::integer * 60 + split_part(s.duration, ':', 2)::integer end,
    s.created_at
  from songs s
  where s.audio_url ~ '^(https://|/api/media/)' and char_length(s.audio_url) <= 2048
  order by private.audio_key(s.audio_url), s.p0, s.p1, s.p2;
$$;

create function private.sync_profile_songs(p_profile uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- Borrar un perfil arrastra sus bloques: ya no hay nada que reflejar.
  if not exists (select 1 from public.profiles p where p.id = p_profile) then return; end if;
  perform pg_advisory_xact_lock(hashtextextended('vibe:profile_songs:' || p_profile::text, 0));

  delete from public.music_feed m where m.profile_id = p_profile and m.item_key is not null
    and not exists (select 1 from private.profile_songs(p_profile) s where s.item_key = m.item_key);

  insert into public.music_feed as m (profile_id, item_key, title, audio_url, cover_image_url, duration_seconds, created_at)
  select p_profile, s.item_key, s.title, s.audio_url, s.cover, s.seconds, coalesce(s.published_at, clock_timestamp())
  from private.profile_songs(p_profile) s
  where not exists (select 1 from public.music_feed manual where manual.profile_id = p_profile
    and manual.item_key is null and private.audio_key(manual.audio_url) = s.item_key)
  on conflict (profile_id, item_key) where item_key is not null do update
    set title = excluded.title, audio_url = excluded.audio_url,
      cover_image_url = excluded.cover_image_url, duration_seconds = excluded.duration_seconds
    where (m.title, m.audio_url, m.cover_image_url, m.duration_seconds)
      is distinct from (excluded.title, excluded.audio_url, excluded.cover_image_url, excluded.duration_seconds);
end;
$$;

create function private.profile_blocks_sync_songs() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if TG_OP <> 'DELETE' then perform private.sync_profile_songs(new.profile_id); end if;
  if TG_OP = 'DELETE' or old.profile_id is distinct from new.profile_id then
    perform private.sync_profile_songs(old.profile_id);
  end if;
  return null;
end;
$$;

-- `item_key` la decide la base: un cliente que pudiera escribirla borraría o
-- suplantaría filas en la siguiente sincronización.
create function private.protect_song_item_key() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('anon', 'authenticated')
    and (TG_OP = 'INSERT' and new.item_key is not null
      or TG_OP = 'UPDATE' and new.item_key is distinct from old.item_key) then
    raise exception 'item_key_reservada' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function private.audio_key(text), private.profile_songs(uuid), private.sync_profile_songs(uuid),
  private.profile_blocks_sync_songs(), private.protect_song_item_key() from public, anon, authenticated;
create trigger protect_song_item_key before insert or update on public.music_feed
  for each row execute function private.protect_song_item_key();

-- Diferidos al final de la transacción, y es esencial: publicar borra y reinserta
-- los bloques. Mirar a mitad de camino quitaría la canción con sus comentarios.
create constraint trigger sync_songs_insert after insert or delete on public.profile_blocks
  deferrable initially deferred for each row execute function private.profile_blocks_sync_songs();
create constraint trigger sync_songs_update after update on public.profile_blocks
  deferrable initially deferred for each row execute function private.profile_blocks_sync_songs();

-- Lo ya publicado entra al feed con la fecha de su bloque.
do $$
declare v_profile uuid;
begin
  for v_profile in select distinct b.profile_id from public.profile_blocks b
    where b.block_type in ('tracks', 'single') and b.profile_id is not null loop
    perform private.sync_profile_songs(v_profile);
  end loop;
end;
$$;
commit;
