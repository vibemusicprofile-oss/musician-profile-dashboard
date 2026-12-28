-- "Me gusta" persistente del feed. Hasta aquí el corazón vivía en la memoria de la
-- pestaña: se perdía al recargar y el artista nunca se enteraba.
--
-- La tabla vive en `private`: quién dio "me gusta" a qué no se publica; hacia fuera
-- sólo sale el total y, para la propia persona, si ya lo dio.
begin;

create table private.feed_likes (
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('track', 'post')),
  -- music_feed.id o profile_posts.post_key. Los triggers de abajo retiran las
  -- filas cuando desaparece el contenido: post_key no admite una FK común.
  item_id text not null check (char_length(item_id) between 1 and 200),
  created_at timestamptz not null default clock_timestamp(),
  primary key (kind, item_id, user_id)
);
create index feed_likes_user_idx on private.feed_likes(user_id, created_at desc);
alter table private.feed_likes enable row level security;
revoke all on private.feed_likes from public, anon, authenticated;

create function private.drop_feed_likes() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if TG_TABLE_NAME = 'music_feed' then
    delete from private.feed_likes where kind = 'track' and item_id = old.id::text;
  else
    delete from private.feed_likes where kind = 'post' and item_id = old.post_key;
  end if;
  return old;
end;
$$;
revoke all on function private.drop_feed_likes() from public, anon, authenticated;
create trigger drop_feed_likes after delete on public.music_feed for each row execute function private.drop_feed_likes();
create trigger drop_feed_likes after delete on public.profile_posts for each row execute function private.drop_feed_likes();

create function public.set_feed_like(p_kind text, p_item_id text, p_liked boolean)
returns table (liked boolean, total bigint)
language plpgsql security definer set search_path = '' as $$
declare v_profile uuid;
begin
  if auth.uid() is null then raise exception 'sesion_requerida' using errcode = '42501'; end if;
  if p_liked is null or p_kind is null or p_kind not in ('track', 'post') then
    raise exception 'solicitud_invalida' using errcode = '22023';
  end if;
  perform private.social_write('me_gusta', 600, 3600);
  if p_liked then
    if p_kind = 'track' then
      select m.profile_id into v_profile from public.music_feed m where m.id::text = p_item_id;
    else
      select r.profile_id into v_profile from public.profile_posts r where r.post_key = p_item_id and r.block_id is not null;
    end if;
    if v_profile is null or not private.profile_is_active(v_profile) then
      raise exception 'contenido_no_disponible' using errcode = '42501';
    end if;
    insert into private.feed_likes(user_id, kind, item_id) values (auth.uid(), p_kind, p_item_id) on conflict do nothing;
  else
    delete from private.feed_likes l where l.user_id = auth.uid() and l.kind = p_kind and l.item_id = p_item_id;
  end if;
  return query select p_liked, (select count(*) from private.feed_likes l where l.kind = p_kind and l.item_id = p_item_id);
end;
$$;

create function public.feed_like_state(p_track_ids text[], p_post_ids text[])
returns table (kind text, item_id text, total bigint, liked boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if coalesce(cardinality(p_track_ids), 0) > 200 or coalesce(cardinality(p_post_ids), 0) > 200 then
    raise exception 'solicitud_invalida' using errcode = '22023';
  end if;
  return query
    select l.kind, l.item_id, count(*), coalesce(bool_or(l.user_id = auth.uid()), false)
    from private.feed_likes l
    where (l.kind = 'track' and l.item_id = any(p_track_ids)) or (l.kind = 'post' and l.item_id = any(p_post_ids))
    group by l.kind, l.item_id;
end;
$$;

create function public.exportar_mis_me_gusta() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('tipo', l.kind, 'contenido', l.item_id, 'desde', l.created_at) order by l.created_at), '[]'::jsonb)
  from private.feed_likes l where l.user_id = auth.uid();
$$;

revoke all on function public.set_feed_like(text, text, boolean), public.feed_like_state(text[], text[]),
  public.exportar_mis_me_gusta() from public, anon, authenticated;
grant execute on function public.set_feed_like(text, text, boolean), public.exportar_mis_me_gusta() to authenticated;
grant execute on function public.feed_like_state(text[], text[]) to anon, authenticated;
commit;
