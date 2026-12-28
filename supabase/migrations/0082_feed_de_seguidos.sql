-- Feed «Siguiendo»: lo publicado por los perfiles que sigue la cuenta.
--
-- Filtrar en el navegador sólo encontraba lo que ya se había descargado del feed
-- general. Las dos funciones son definer porque `private.profile_follows` no es
-- legible para nadie; por eso repiten explícitamente visibilidad y suspensión.
begin;

create function public.canciones_de_seguidos(
  p_limite integer default 30, p_despues_fecha timestamptz default null, p_despues_id uuid default null)
returns table (
  id uuid, profile_id uuid, title text, audio_url text, cover_image_url text, duration_seconds integer,
  created_at timestamptz, display_name text, username text, musician_roles jsonb, profile_type text)
language sql stable security definer set search_path = '' as $$
  select m.id, m.profile_id, m.title, m.audio_url, m.cover_image_url, m.duration_seconds::integer, m.created_at,
    p.display_name, p.username::text, to_jsonb(p.musician_roles), p.profile_type::text
  from public.music_feed m
  join public.profiles p on p.id = m.profile_id
  where p.is_suspended is not true
    and m.profile_id in (select f.followed_id from private.profile_follows f
      join public.profiles me on me.id = f.follower_id
      where me.user_id = auth.uid() and me.profile_type = 'artist' and me.is_suspended is not true)
    and (p_despues_fecha is null or (m.created_at, m.id) <
      (p_despues_fecha, coalesce(p_despues_id, '00000000-0000-0000-0000-000000000000'::uuid)))
  order by m.created_at desc, m.id desc
  limit least(greatest(coalesce(p_limite, 30), 1), 100);
$$;

create function public.publicaciones_de_seguidos(
  p_limite integer default 30, p_despues_fecha timestamptz default null, p_despues_id uuid default null)
returns table (
  id uuid, post_key text, profile_id uuid, display_name text, username text, musician_roles jsonb, profile_type text,
  media_type text, url text, thumbnail text, caption text, published_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.id, r.post_key, p.id, p.display_name, p.username::text, to_jsonb(p.musician_roles), p.profile_type::text,
    i.item->>'type', i.item->>'url', i.item->>'thumbnail', i.item->>'caption', r.published_at
  from public.profile_posts r
  join public.profile_blocks b on b.id = r.block_id and b.profile_id = r.profile_id
    and b.block_type = 'publicaciones' and b.is_visible is true
  join public.profiles p on p.id = r.profile_id
  cross join lateral (select b.content->'items'->r.item_position as item) i
  where p.is_suspended is not true and i.item is not null
    and r.profile_id in (select f.followed_id from private.profile_follows f
      join public.profiles me on me.id = f.follower_id
      where me.user_id = auth.uid() and me.profile_type = 'artist' and me.is_suspended is not true)
    and (p_despues_fecha is null or (r.published_at, r.id) <
      (p_despues_fecha, coalesce(p_despues_id, '00000000-0000-0000-0000-000000000000'::uuid)))
  order by r.published_at desc, r.id desc
  limit least(greatest(coalesce(p_limite, 30), 1), 100);
$$;

revoke all on function public.canciones_de_seguidos(integer, timestamptz, uuid),
  public.publicaciones_de_seguidos(integer, timestamptz, uuid) from public, anon, authenticated;
grant execute on function public.canciones_de_seguidos(integer, timestamptz, uuid),
  public.publicaciones_de_seguidos(integer, timestamptz, uuid) to authenticated;
commit;
