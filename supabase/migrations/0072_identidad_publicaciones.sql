-- ═══════════════════════════════════════════════════════════════════════════
-- 0072_identidad_publicaciones.sql — Identidad y fecha propias por publicación.
--
-- `publish_profile` (0018) borra y reinserta los bloques, así que cada
-- publicación del perfil les asigna ids nuevos. El feed armaba la clave de una
-- publicación como `<id del bloque>:<id del ítem>` y guardaba los comentarios
-- con ella: cambiar sólo el nombre del artista dejaba huérfanos los comentarios
-- de fotos y videos que nadie había tocado, y les ponía fecha de hoy.
--
-- Arrastraba un segundo defecto: el cierre de cuenta (0036) localiza los
-- comentarios por id de bloque, así que los huérfanos sobrevivían al borrado.
--
-- Por qué un registro y no conservar el id del bloque: con el id, la fecha del
-- bloque también quedaría fija, y una foto nueva dentro de un bloque antiguo
-- nunca volvería a la cabecera del feed. La identidad es de la PUBLICACIÓN.
--
-- Nada se reescribe: cada publicación vigente adopta como clave permanente la
-- que ya usa hoy, de modo que sus comentarios actuales siguen siendo suyos. Los
-- comentarios que YA estaban huérfanos no se tocan: ver
-- supabase/diagnosticos/comentarios_huerfanos.sql.
--
-- Aditiva. Correr DESPUÉS de 0071 y ANTES de desplegar el cliente nuevo. El
-- cliente anterior sigue funcionando con su clave antigua.
-- ═══════════════════════════════════════════════════════════════════════════
begin;

-- Nadie publica entre la creación de los triggers y la carga inicial.
lock table public.profile_blocks in share row exclusive mode;

create table public.profile_posts (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  -- Identidad de la publicación dentro de su perfil (id del ítem del editor).
  item_key text not null check (char_length(item_key) between 1 and 200),
  -- Identidad pública y permanente: es `feed_post_comments.post_id`.
  post_key text not null unique default gen_random_uuid()::text
    check (char_length(post_key) between 1 and 200),
  published_at timestamptz not null default clock_timestamp(),
  -- Dónde vive hoy. NULL = retirada: conserva la identidad, no se muestra.
  -- Sin FK a propósito: publicar borra y reinserta los bloques.
  block_id bigint,
  item_position integer,
  unique (profile_id, item_key)
);

create index profile_posts_feed_idx on public.profile_posts (published_at desc, id desc)
  where block_id is not null;
create index profile_posts_block_idx on public.profile_posts (block_id)
  where block_id is not null;

comment on table public.profile_posts is
  'Identidad y fecha permanentes de cada publicación. Sólo la escriben los triggers de profile_blocks.';

alter table public.profile_posts enable row level security;
revoke all on public.profile_posts from public, anon, authenticated;
grant select on public.profile_posts to anon, authenticated;

-- El EXISTS pasa por la RLS de profile_blocks: un perfil suspendido o un bloque
-- oculto no exponen sus publicaciones por esta tabla.
create policy profile_posts_select_public on public.profile_posts
  for select to anon, authenticated
  using (block_id is not null and exists (
    select 1 from public.profile_blocks b
    where b.id = profile_posts.block_id
      and b.profile_id = profile_posts.profile_id
      and b.block_type = 'publicaciones' and b.is_visible is true
  ));


-- ─── Publicaciones vigentes de un perfil ─────────────────────────────────

-- `raw_id` repite la normalización del editor (lib/blocks.ts): a un ítem sin id
-- le asigna `publicacion-<n>`, y ese valor es el que guarda al republicar.
--
-- Si un id se repite dentro del perfil no identifica a nadie. Se desempata por
-- archivo y no por posición: con posición, reordenar cruzaría los comentarios.
-- Del archivo se usa su ruta estable: el editor convierte la dirección pública
-- histórica en `/api/media/<ruta>` al volver a publicar.
create function private.profile_post_items(p_profile_id uuid)
returns table (item_key text, raw_id text, block_id bigint, item_position integer, block_created_at timestamptz)
language sql stable set search_path = '' as $$
  with items as (
    select b.id as block_id, b.created_at, b.position_index, (i.pos - 1)::integer as item_position,
      coalesce(nullif(i.item->>'id', ''), 'publicacion-' || i.pos) as raw_id,
      regexp_replace(i.item->>'url', '^.*/((images|video)/[^?#]+).*$', '\1') as archivo
    from public.profile_blocks b
    cross join lateral jsonb_array_elements(case
      when jsonb_typeof(b.content->'items') = 'array' then b.content->'items'
      else '[]'::jsonb end) with ordinality as i(item, pos)
    where b.profile_id = p_profile_id
      and b.block_type = 'publicaciones' and b.is_visible is true
      and jsonb_typeof(i.item) = 'object'
      and i.item->>'type' in ('image', 'video')
      and coalesce(i.item->>'url', '') <> ''
  ), contados as (
    select *, count(*) over (partition by items.raw_id) as repeticiones from items
  ), identificados as (
    select *, case
      when c.repeticiones > 1 then left(c.raw_id, 120) || '#' || md5(c.raw_id || E'\n' || c.archivo)
      when char_length(c.raw_id) > 160 then left(c.raw_id, 120) || '#' || md5(c.raw_id)
      else c.raw_id end as clave
    from contados c
  )
  select distinct on (d.clave) d.clave, d.raw_id, d.block_id, d.item_position, d.created_at
  from identificados d
  order by d.clave, d.position_index, d.block_id, d.item_position;
$$;
revoke all on function private.profile_post_items(uuid) from public, anon, authenticated;


-- ─── Sincronización ──────────────────────────────────────────────────────

create function private.sync_profile_posts(p_profiles uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare v_profile uuid;
begin
  for v_profile in
    select distinct p from unnest(p_profiles) p where p is not null order by p
  loop
    -- Bloqueo consultivo y no FOR UPDATE sobre profiles: la FK de los bloques ya
    -- tomó KEY SHARE, y dos escrituras directas se bloquearían mutuamente.
    perform pg_advisory_xact_lock(hashtextextended('vibe:profile_posts:' || v_profile::text, 0));

    insert into public.profile_posts as r (profile_id, item_key, block_id, item_position)
    select v_profile, i.item_key, i.block_id, i.item_position
    from private.profile_post_items(v_profile) i
    on conflict (profile_id, item_key) do update
      set block_id = excluded.block_id, item_position = excluded.item_position
      where (r.block_id, r.item_position) is distinct from (excluded.block_id, excluded.item_position);

    update public.profile_posts r set block_id = null, item_position = null
    where r.profile_id = v_profile and r.block_id is not null
      and not exists (
        select 1 from private.profile_post_items(v_profile) i where i.item_key = r.item_key);

    -- Una retirada sin comentarios no tiene nada que conservar. Podarla acota la
    -- tabla a lo vigente más lo comentado, aunque alguien rote ids sin parar.
    delete from public.profile_posts r
    where r.profile_id = v_profile and r.block_id is null
      and not exists (select 1 from public.feed_post_comments c where c.post_id = r.post_key);
  end loop;
end;
$$;
revoke all on function private.sync_profile_posts(uuid[]) from public, anon, authenticated;

create function private.profile_blocks_sync_posts() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if TG_OP = 'INSERT' then
    -- Todos los perfiles y no sólo los que traen "publicaciones": publicar un
    -- perfil que acaba de quitar ese bloque inserta únicamente los demás.
    perform private.sync_profile_posts(array(select distinct profile_id from new_blocks));
  else
    perform private.sync_profile_posts(array(
      select profile_id from new_blocks where block_type = 'publicaciones'
      union select profile_id from old_blocks where block_type = 'publicaciones'));
  end if;
  return null;
end;
$$;
revoke all on function private.profile_blocks_sync_posts() from public, anon, authenticated;

-- Sin trigger de DELETE, y es esencial: publicar borra y reinserta en la misma
-- transacción. Sincronizar tras el borrado retiraría todo y perdería las fechas.
-- Un borrado directo no expone nada, porque la lectura exige el bloque vivo.
create trigger sync_posts_insert after insert on public.profile_blocks
  referencing new table as new_blocks
  for each statement execute function private.profile_blocks_sync_posts();
create trigger sync_posts_update after update on public.profile_blocks
  referencing old table as old_blocks new table as new_blocks
  for each statement execute function private.profile_blocks_sync_posts();


-- ─── Carga inicial: adoptar la clave que ya se usa ───────────────────────

insert into public.profile_posts (profile_id, item_key, post_key, published_at, block_id, item_position)
select v.profile_id, v.item_key,
  case when v.orden = 1 and char_length(v.clave_actual) <= 200
    then v.clave_actual else gen_random_uuid()::text end,
  v.block_created_at, v.block_id, v.item_position
from (
  select p.profile_id, i.*, i.block_id::text || ':' || i.raw_id as clave_actual,
    row_number() over (partition by i.block_id, i.raw_id order by i.item_position) as orden
  from (select distinct profile_id from public.profile_blocks
    where block_type = 'publicaciones' and profile_id is not null) p
  cross join lateral private.profile_post_items(p.profile_id) i
) v;


-- ─── Lectura pública, una fila por publicación ───────────────────────────

create function public.publicaciones_publicas_pagina(
  p_limite integer default 60,
  p_despues_fecha timestamptz default null,
  p_despues_id uuid default null
)
returns table (
  id uuid, post_key text, profile_id uuid, display_name text, username text,
  musician_roles jsonb, profile_type text,
  media_type text, url text, thumbnail text, caption text, published_at timestamptz
)
language sql stable security invoker set search_path = '' as $$
  select r.id, r.post_key, pr.id, pr.display_name, pr.username::text,
    to_jsonb(pr.musician_roles), pr.profile_type,
    i.item->>'type', i.item->>'url', i.item->>'thumbnail', i.item->>'caption', r.published_at
  from public.profile_posts r
  join public.profile_blocks b on b.id = r.block_id and b.profile_id = r.profile_id
    and b.block_type = 'publicaciones' and b.is_visible is true
  join public.profiles pr on pr.id = r.profile_id
  cross join lateral (select b.content->'items'->r.item_position as item) i
  where not coalesce(pr.is_suspended, false)
    and i.item is not null
    and ((p_despues_fecha is null and p_despues_id is null)
      or (r.published_at, r.id) < (p_despues_fecha, p_despues_id))
  order by r.published_at desc, r.id desc
  limit least(greatest(coalesce(p_limite, 60), 1), 100);
$$;
revoke all on function public.publicaciones_publicas_pagina(integer, timestamptz, uuid) from public, anon, authenticated;
grant execute on function public.publicaciones_publicas_pagina(integer, timestamptz, uuid) to anon, authenticated;
comment on function public.publicaciones_publicas_pagina(integer, timestamptz, uuid) is
  'Publicaciones del feed con identidad y fecha permanentes. RLS invoker, excluye suspendidos, keyset por (published_at, id), máximo100.';


-- ─── Congelación y cierre de cuenta ──────────────────────────────────────
-- Cuerpos de 0034 y 0036, sin más cambios que los marcados con "0072".

create or replace function private.guard_account_writes() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_doc jsonb; v_docs jsonb[] := '{}'; v_name text; v_value text;
  v_owners uuid[] := array[auth.uid()]; v_profiles uuid[] := '{}'; v_owner uuid;
begin
  -- Sólo mantenimiento administrativo/fixtures, nunca una identidad de la app.
  if (auth.uid() is null and coalesce(auth.role(),'') <> 'anon')
    or private.media_internal_operation(auth.uid()) then
    if TG_OP = 'DELETE' then return old; else return new; end if;
  end if;
  if TG_OP <> 'INSERT' then v_docs := array_append(v_docs,to_jsonb(old)); end if;
  if TG_OP <> 'DELETE' then v_docs := array_append(v_docs,to_jsonb(new)); end if;
  foreach v_doc in array v_docs loop
    foreach v_name in array array['user_id','owner_user_id','member_user_id',
      'asker_user_id','reporter_user_id','blocker_user_id'] loop
      v_value := v_doc->>v_name;
      if v_value is not null then v_owners := array_append(v_owners,v_value::uuid); end if;
    end loop;
    foreach v_name in array array['profile_id','band_profile_id','seller_id',
      'owner_profile_id','requester_profile_id','reported_profile_id','blocked_profile_id'] loop
      v_value := v_doc->>v_name;
      if v_value is not null then v_profiles := array_append(v_profiles,v_value::uuid); end if;
    end loop;
    if TG_TABLE_NAME = 'profiles' then
      v_profiles := array_append(v_profiles,(v_doc->>'id')::uuid);
    elsif TG_TABLE_NAME = 'feed_comments' then
      v_profiles := v_profiles || array(select profile_id from public.music_feed where id = (v_doc->>'track_id')::uuid);
    elsif TG_TABLE_NAME = 'feed_post_comments' then
      -- 0072: manda la identidad permanente. <id del bloque>:<id del item> sólo
      -- queda para clientes anteriores y comentarios que ya estaban huérfanos.
      v_value := split_part(v_doc->>'post_id',':',1);
      if exists(select 1 from public.profile_posts where post_key = v_doc->>'post_id') then
        v_profiles := v_profiles || array(select profile_id from public.profile_posts
          where post_key = v_doc->>'post_id');
      elsif v_value ~ '^[0-9]{1,18}$' then
        v_profiles := v_profiles || array(select profile_id from public.profile_blocks where id = v_value::bigint);
      end if;
    end if;
  end loop;
  select v_owners || coalesce(array_agg(owner_id),'{}') into v_owners from (
    select user_id owner_id from public.profiles where id = any(v_profiles)
    union select owner_user_id from public.profiles where id = any(v_profiles)
  ) owners;
  -- El mismo bloqueo que reserva/cierre, también para colaboradores y receptores.
  for v_owner in select distinct id from unnest(v_owners) id where id is not null order by id loop
    perform private.assert_account_writable(v_owner);
  end loop;
  if TG_OP = 'DELETE' then return old; else return new; end if;
end;
$$;
revoke all on function private.guard_account_writes() from public, anon, authenticated;

create or replace function private.complete_media_closure(p_owner uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := p_owner; v_batch jsonb; v_profiles uuid[];
begin
  -- Incluso la RPC antigua exige el protocolo completo. El cliente no puede
  -- sustituir una prueba de almacenamiento por declarar bytes=0.
  v_batch := private.media_closure_batch(v_uid,1);
  if v_batch->>'blocked' is distinct from 'false' or v_batch->>'remaining' is distinct from '0' then
    raise exception 'archivos_pendientes' using errcode = 'PT409';
  end if;
  insert into private.media_operation_context values(txid_current(),v_uid);
  select coalesce(array_agg(id),'{}') into v_profiles from public.profiles
    where user_id = v_uid or owner_user_id = v_uid;
  -- Estas dos relaciones históricas no tienen ON DELETE CASCADE.
  delete from public.products where seller_id = any(v_profiles);
  delete from public.services where profile_id = any(v_profiles);
  -- 0072: por identidad permanente, incluidas las publicaciones ya retiradas.
  delete from public.feed_post_comments c where exists(select 1 from public.profile_posts r
    where r.profile_id = any(v_profiles) and r.post_key = c.post_id);
  delete from public.feed_post_comments c where exists(select 1 from public.profile_blocks b
    where b.profile_id = any(v_profiles) and split_part(c.post_id,':',1) = b.id::text);
  delete from public.profiles where id = any(v_profiles);
  insert into public.audit_log(actor_user_id,action,target_table,target_id,metadata)
    values(v_uid,'cuenta_eliminada','auth.users',v_uid::text,'{}');
  update private.media_account_state set state = 'closed',closure_finished_at = clock_timestamp()
    where owner_user_id = v_uid;
  delete from auth.users where id = v_uid;
  delete from private.media_operation_context where transaction_id = txid_current() and owner_user_id = v_uid;
end;
$$;
revoke all on function private.complete_media_closure(uuid) from public,anon,authenticated;

notify pgrst, 'reload schema';
commit;

-- Verificación (sólo lectura): debe devolver 0.
-- select count(*) from public.profile_posts r where r.block_id is not null
--   and not exists (select 1 from public.profile_blocks b where b.id = r.block_id);
