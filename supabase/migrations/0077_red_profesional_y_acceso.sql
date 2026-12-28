-- Red profesional (seguir, recomendar, escribir) y aceptación legal posterior al alta.
--
-- Por qué todo pasa por RPC: las tablas viven en `private`, sin concesión alguna.
-- El navegador no puede leer conversaciones ajenas ni fabricar seguidores aunque
-- falle una política, porque no tiene ninguna tabla que consultar. Cada función
-- resuelve la identidad con auth.uid(); ninguna acepta "quién soy" como dato.
--
-- Diferencia con los bloqueos previos: hasta aquí bloquear sólo ocultaba contenido
-- del feed. En la red, un bloqueo en cualquiera de los dos sentidos impide seguir,
-- recomendar y escribir.
begin;

-- ─── Aceptación legal cuando la cuenta nace fuera del formulario ──────────
-- Entrar con Google u otra red crea auth.users sin `vibe_legal`: 0071 impide,
-- con razón, crear el perfil. Aquí la persona declara después, una sola vez por
-- versión, con la misma constancia privada.
alter table private.legal_policy
  add column first_version date not null default '2026-11-09';

create function public.accept_legal_terms(p_terms text, p_privacy text, p_adult boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'sesion_requerida' using errcode = '42501'; end if;
  if p_adult is not true
    or coalesce(p_terms, '') !~ '^\d{4}-\d{2}-\d{2}$' or coalesce(p_privacy, '') !~ '^\d{4}-\d{2}-\d{2}$' then
    raise exception 'declaracion_invalida' using errcode = '22023';
  end if;
  -- La versión la manda el cliente: se acota a documentos que pudieron existir,
  -- para que la constancia no pueda decir 1900 ni una fecha futura.
  if not exists (select 1 from private.legal_policy l
    where least(p_terms::date, p_privacy::date) >= l.first_version
      and greatest(p_terms::date, p_privacy::date) <= (clock_timestamp() at time zone 'America/Lima')::date) then
    raise exception 'version_legal_desconocida' using errcode = '22023';
  end if;
  perform private.assert_account_writable(auth.uid());
  insert into private.legal_acceptances(user_id, terms_version, privacy_version, age_assurance)
    values (auth.uid(), p_terms, p_privacy, 'adult_self_declared') on conflict do nothing;
  return true;
end;
$$;

-- Rutas nuevas de primer nivel: nadie puede registrarlas como nombre de usuario.
insert into public.reserved_usernames(name) values
  ('acceso'), ('proteger'), ('verificar'), ('convocatorias'), ('mensajes'), ('red'), ('siguiendo'),
  ('recuperar'), ('biblioteca')
on conflict (name) do nothing;

-- ─── Tablas ───────────────────────────────────────────────────────────────
create table private.profile_follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  followed_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default clock_timestamp(),
  primary key (follower_id, followed_id),
  check (follower_id <> followed_id)
);
create index profile_follows_followed_idx on private.profile_follows(followed_id, created_at desc, follower_id);

create table private.profile_recommendations (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  relation text not null check (relation in ('banda', 'produccion', 'show', 'clases', 'cliente', 'otro')),
  body text not null check (char_length(body) between 30 and 1000),
  status text not null default 'pending' check (status in ('pending', 'published', 'hidden')),
  created_at timestamptz not null default clock_timestamp(),
  decided_at timestamptz,
  unique (author_id, recipient_id),
  check (author_id <> recipient_id)
);
create index profile_recommendations_recipient_idx on private.profile_recommendations(recipient_id, status, created_at desc);

create table private.conversations (
  id uuid primary key default gen_random_uuid(),
  profile_a uuid not null references public.profiles(id) on delete cascade,
  profile_b uuid not null references public.profiles(id) on delete cascade,
  started_by uuid not null,
  -- Nulo hasta que la otra persona responde: mientras tanto hay un tope de mensajes.
  accepted_at timestamptz,
  last_message_at timestamptz not null default clock_timestamp(),
  unique (profile_a, profile_b),
  check (profile_a < profile_b),
  check (started_by in (profile_a, profile_b))
);
create index conversations_b_idx on private.conversations(profile_b);

create table private.messages (
  id bigint generated always as identity primary key,
  conversation_id uuid not null references private.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default clock_timestamp()
);
create index messages_conversation_idx on private.messages(conversation_id, id desc);

create table private.conversation_reads (
  conversation_id uuid not null references private.conversations(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  last_read_id bigint not null default 0,
  primary key (conversation_id, profile_id)
);

alter table private.profile_follows enable row level security;
alter table private.profile_recommendations enable row level security;
alter table private.conversations enable row level security;
alter table private.messages enable row level security;
alter table private.conversation_reads enable row level security;
revoke all on private.profile_follows, private.profile_recommendations, private.conversations,
  private.messages, private.conversation_reads from public, anon, authenticated;

-- ─── Ayudantes privados ───────────────────────────────────────────────────
create function private.social_actor() returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'sesion_requerida' using errcode = '42501'; end if;
  select p.id into v_id from public.profiles p
    where p.user_id = auth.uid() and p.profile_type = 'artist' and p.is_suspended is not true limit 1;
  if v_id is null then raise exception 'perfil_requerido' using errcode = '42501'; end if;
  return v_id;
end;
$$;

create function private.profile_is_active(p_profile uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = p_profile and p.is_suspended is not true);
$$;

create function private.blocked_between(p_one uuid, p_two uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.user_blocks b join public.profiles p
      on p.user_id = b.blocker_user_id or p.owner_user_id = b.blocker_user_id
    where (p.id = p_one and b.blocked_profile_id = p_two) or (p.id = p_two and b.blocked_profile_id = p_one)
  );
$$;

create function private.social_write(p_bucket text, p_limit integer, p_window integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.assert_account_writable(auth.uid());
  if not public.check_write_rate_limit(p_bucket, 'user:' || auth.uid()::text, p_limit, p_window) then
    raise exception 'limite_de_escritura: demasiadas escrituras en %', p_bucket using errcode = 'check_violation';
  end if;
end;
$$;

-- Un solo mensaje para "no existe", "suspendido" y "te bloqueó": distinguirlos
-- le diría a alguien que fue bloqueado.
create function private.assert_reachable(p_actor uuid, p_target uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_target is null or p_actor = p_target or not private.profile_is_active(p_target)
    or private.blocked_between(p_actor, p_target) then
    raise exception 'perfil_no_disponible' using errcode = '42501';
  end if;
end;
$$;

revoke all on function private.social_actor(), private.profile_is_active(uuid), private.blocked_between(uuid, uuid),
  private.social_write(text, integer, integer), private.assert_reachable(uuid, uuid) from public, anon, authenticated;

-- Bloquear termina el vínculo que ya existía: sin esto, quien bloquea seguía
-- mostrando a esa persona entre sus seguidores.
create function private.unfollow_on_block() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from private.profile_follows f using public.profiles mine
    where (mine.user_id = new.blocker_user_id or mine.owner_user_id = new.blocker_user_id)
      and ((f.follower_id = mine.id and f.followed_id = new.blocked_profile_id)
        or (f.follower_id = new.blocked_profile_id and f.followed_id = mine.id));
  return new;
end;
$$;
revoke all on function private.unfollow_on_block() from public, anon, authenticated;
create trigger unfollow_on_block after insert on public.user_blocks
  for each row execute function private.unfollow_on_block();

-- ─── Seguir ───────────────────────────────────────────────────────────────
create function public.set_follow(p_profile_id uuid, p_follow boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := private.social_actor();
begin
  if p_follow is null then raise exception 'solicitud_invalida' using errcode = '22023'; end if;
  perform private.social_write('seguir', 300, 3600);
  if p_follow then
    perform private.assert_reachable(v_actor, p_profile_id);
    insert into private.profile_follows(follower_id, followed_id) values (v_actor, p_profile_id) on conflict do nothing;
  else
    -- Dejar de seguir siempre se puede, aunque el perfil ya no esté disponible.
    delete from private.profile_follows where follower_id = v_actor and followed_id = p_profile_id;
  end if;
  return p_follow;
end;
$$;

create function public.my_followed_profiles() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select f.followed_id from private.profile_follows f join public.profiles me on me.id = f.follower_id
  where me.user_id = auth.uid() and me.profile_type = 'artist'
  order by f.created_at desc limit 5000;
$$;

-- Los totales cuentan sólo perfiles visibles: si no, un perfil suspendido
-- seguiría sumando y el número no coincidiría con la lista.
create function public.social_summary(p_profile_id uuid)
returns table (followers bigint, following bigint, recommendations bigint, viewer_follows boolean)
language sql stable security definer set search_path = '' as $$
  select
    (select count(*) from private.profile_follows f join public.profiles p on p.id = f.follower_id
      where f.followed_id = p_profile_id and p.is_suspended is not true),
    (select count(*) from private.profile_follows f join public.profiles p on p.id = f.followed_id
      where f.follower_id = p_profile_id and p.is_suspended is not true),
    (select count(*) from private.profile_recommendations r join public.profiles p on p.id = r.author_id
      where r.recipient_id = p_profile_id and r.status = 'published' and p.is_suspended is not true),
    exists (select 1 from private.profile_follows f join public.profiles me on me.id = f.follower_id
      where f.followed_id = p_profile_id and me.user_id = auth.uid() and me.profile_type = 'artist')
  where private.profile_is_active(p_profile_id);
$$;

create function public.list_profile_network(p_profile_id uuid, p_kind text, p_before timestamptz default null, p_before_id uuid default null)
returns table (profile_id uuid, username text, display_name text, musician_roles jsonb, profile_type text, since timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, p.username::text, p.display_name, to_jsonb(p.musician_roles), p.profile_type::text, f.created_at
  from private.profile_follows f
  join public.profiles p on p.id = case when p_kind = 'followers' then f.follower_id else f.followed_id end
  where p_kind in ('followers', 'following') and private.profile_is_active(p_profile_id)
    and case when p_kind = 'followers' then f.followed_id else f.follower_id end = p_profile_id
    and p.is_suspended is not true
    and (p_before is null or (f.created_at, p.id) < (p_before, coalesce(p_before_id, '00000000-0000-0000-0000-000000000000'::uuid)))
  order by f.created_at desc, p.id desc limit 30;
$$;

-- ─── Recomendaciones: sólo se publican si las aprueba quien las recibe ────
create function public.write_recommendation(p_profile_id uuid, p_relation text, p_body text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := private.social_actor(); v_id uuid;
begin
  perform private.assert_reachable(v_actor, p_profile_id);
  -- Un grupo no tiene quién la apruebe: se recomienda a sus integrantes.
  if not exists (select 1 from public.profiles p where p.id = p_profile_id and p.profile_type = 'artist') then
    raise exception 'perfil_no_disponible' using errcode = '42501';
  end if;
  perform private.social_write('recomendaciones', 20, 86400);
  -- Reescribirla vuelve a pedir aprobación: el texto publicado es el aprobado.
  -- Una oculta sigue oculta: reescribir no sirve para insistir.
  insert into private.profile_recommendations as r (author_id, recipient_id, relation, body)
    values (v_actor, p_profile_id, p_relation, trim(p_body))
  on conflict (author_id, recipient_id) do update
    set relation = excluded.relation, body = excluded.body,
      status = case when r.status = 'hidden' then 'hidden' else 'pending' end,
      created_at = clock_timestamp(), decided_at = null
  returning id into v_id;
  return v_id;
end;
$$;

create function public.decide_recommendation(p_id uuid, p_status text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := private.social_actor();
begin
  if p_status is null or p_status not in ('published', 'hidden') then
    raise exception 'solicitud_invalida' using errcode = '22023';
  end if;
  perform private.social_write('recomendaciones_decision', 200, 3600);
  update private.profile_recommendations set status = p_status, decided_at = clock_timestamp()
    where id = p_id and recipient_id = v_actor;
  if not found then raise exception 'recomendacion_no_disponible' using errcode = '42501'; end if;
  return true;
end;
$$;

create function public.withdraw_recommendation(p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := private.social_actor();
begin
  perform private.assert_account_writable(auth.uid());
  delete from private.profile_recommendations where id = p_id and author_id = v_actor;
  return found;
end;
$$;

create function public.list_recommendations(p_profile_id uuid)
returns table (id uuid, author_username text, author_name text, author_roles jsonb, relation text, body text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.id, p.username::text, p.display_name, to_jsonb(p.musician_roles), r.relation, r.body, r.created_at
  from private.profile_recommendations r join public.profiles p on p.id = r.author_id
  where r.recipient_id = p_profile_id and r.status = 'published'
    and p.is_suspended is not true and private.profile_is_active(p_profile_id)
  order by r.created_at desc, r.id desc limit 50;
$$;

create function public.my_recommendations()
returns table (id uuid, direction text, other_username text, other_name text, relation text, body text, status text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.id, case when r.recipient_id = me.id then 'received' else 'sent' end,
    o.username::text, o.display_name, r.relation, r.body, r.status, r.created_at
  from public.profiles me
  join private.profile_recommendations r on me.id in (r.recipient_id, r.author_id)
  join public.profiles o on o.id = case when r.recipient_id = me.id then r.author_id else r.recipient_id end
  where me.user_id = auth.uid() and me.profile_type = 'artist' and o.is_suspended is not true
  order by r.created_at desc, r.id desc limit 200;
$$;

-- ─── Mensajes ─────────────────────────────────────────────────────────────
create function public.send_message(p_profile_id uuid, p_body text)
returns table (conversation_id uuid, message_id bigint, created_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := private.social_actor();
  v_conversation private.conversations;
  v_body text := trim(coalesce(p_body, ''));
  v_message private.messages;
begin
  if char_length(v_body) not between 1 and 2000 then raise exception 'mensaje_invalido' using errcode = '22023'; end if;
  perform private.assert_reachable(v_actor, p_profile_id);
  -- Los grupos no tienen buzón: escribe a sus integrantes.
  if not exists (select 1 from public.profiles p where p.id = p_profile_id and p.profile_type = 'artist') then
    raise exception 'perfil_no_disponible' using errcode = '42501';
  end if;
  perform private.social_write('mensajes', 120, 3600);

  select c.* into v_conversation from private.conversations c
    where c.profile_a = least(v_actor, p_profile_id) and c.profile_b = greatest(v_actor, p_profile_id) for update;
  if not found then
    -- Abrir conversaciones con desconocidos tiene su propio cupo, más estrecho.
    if not public.check_write_rate_limit('conversaciones_nuevas', 'user:' || auth.uid()::text, 25, 86400) then
      raise exception 'limite_de_escritura: demasiadas escrituras en conversaciones_nuevas' using errcode = 'check_violation';
    end if;
    insert into private.conversations as c (profile_a, profile_b, started_by)
      values (least(v_actor, p_profile_id), greatest(v_actor, p_profile_id), v_actor)
      on conflict (profile_a, profile_b) do update set last_message_at = c.last_message_at
      returning c.* into v_conversation;
  end if;

  if v_conversation.accepted_at is null then
    if v_conversation.started_by <> v_actor then
      update private.conversations c set accepted_at = clock_timestamp() where c.id = v_conversation.id;
    elsif (select count(*) from private.messages m where m.conversation_id = v_conversation.id) >= 3 then
      raise exception 'espera_respuesta' using errcode = 'PT409';
    end if;
  end if;

  insert into private.messages as m (conversation_id, sender_id, body)
    values (v_conversation.id, v_actor, v_body) returning m.* into v_message;
  update private.conversations c set last_message_at = v_message.created_at where c.id = v_conversation.id;
  insert into private.conversation_reads as r (conversation_id, profile_id, last_read_id)
    values (v_conversation.id, v_actor, v_message.id)
    on conflict on constraint conversation_reads_pkey do update set last_read_id = greatest(r.last_read_id, excluded.last_read_id);
  return query select v_conversation.id, v_message.id, v_message.created_at;
end;
$$;

create function public.list_conversations()
returns table (conversation_id uuid, other_profile_id uuid, other_username text, other_name text,
  other_available boolean, accepted boolean, started_by_me boolean, last_body text, last_from_me boolean,
  last_message_at timestamptz, unread bigint)
language sql stable security definer set search_path = '' as $$
  select c.id, o.id, o.username::text, o.display_name,
    -- Sólo la suspensión: decir «no disponible» por un bloqueo lo delataría.
    o.is_suspended is not true,
    c.accepted_at is not null, c.started_by = me.id, last.body, last.sender_id = me.id, c.last_message_at,
    (select count(*) from private.messages m where m.conversation_id = c.id and m.sender_id <> me.id
      and m.id > coalesce((select r.last_read_id from private.conversation_reads r
        where r.conversation_id = c.id and r.profile_id = me.id), 0))
  from public.profiles me
  join private.conversations c on me.id in (c.profile_a, c.profile_b)
  join public.profiles o on o.id = case when c.profile_a = me.id then c.profile_b else c.profile_a end
  join lateral (select m.body, m.sender_id from private.messages m
    where m.conversation_id = c.id order by m.id desc limit 1) last on true
  where me.user_id = auth.uid() and me.profile_type = 'artist'
  order by c.last_message_at desc, c.id limit 100;
$$;

create function public.list_messages(p_conversation_id uuid, p_before bigint default null)
returns table (id bigint, from_me boolean, body text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select m.id, m.sender_id = me.id, m.body, m.created_at
  from public.profiles me
  join private.conversations c on me.id in (c.profile_a, c.profile_b)
  join private.messages m on m.conversation_id = c.id
  where me.user_id = auth.uid() and me.profile_type = 'artist' and c.id = p_conversation_id
    and (p_before is null or m.id < p_before)
  order by m.id desc limit 50;
$$;

create function public.mark_conversation_read(p_conversation_id uuid, p_last_id bigint) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := private.social_actor(); v_max bigint;
begin
  if not exists (select 1 from private.conversations c
    where c.id = p_conversation_id and v_actor in (c.profile_a, c.profile_b)) then
    raise exception 'conversacion_no_disponible' using errcode = '42501';
  end if;
  -- Nunca marcar como leído algo que llegó después de lo que se mostró.
  select max(m.id) into v_max from private.messages m where m.conversation_id = p_conversation_id and m.id <= p_last_id;
  if v_max is null then return false; end if;
  insert into private.conversation_reads as r (conversation_id, profile_id, last_read_id)
    values (p_conversation_id, v_actor, v_max)
    on conflict on constraint conversation_reads_pkey do update set last_read_id = greatest(r.last_read_id, excluded.last_read_id);
  return true;
end;
$$;

create function public.my_social_pending() returns table (unread_messages bigint, pending_recommendations bigint)
language sql stable security definer set search_path = '' as $$
  select
    coalesce((select sum(l.unread) from public.list_conversations() l), 0)::bigint,
    (select count(*) from public.my_recommendations() r where r.direction = 'received' and r.status = 'pending');
$$;

-- ─── Copia de datos propia ────────────────────────────────────────────────
create function public.exportar_mi_red() returns jsonb
language sql stable security definer set search_path = '' as $$
  with me as (select p.id from public.profiles p where p.user_id = auth.uid() or p.owner_user_id = auth.uid())
  select jsonb_build_object(
    'sigues', (select coalesce(jsonb_agg(jsonb_build_object('perfil', f.followed_id, 'desde', f.created_at) order by f.created_at), '[]'::jsonb)
      from private.profile_follows f where f.follower_id in (select id from me)),
    'recomendaciones', (select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at), '[]'::jsonb)
      from private.profile_recommendations r where r.author_id in (select id from me) or r.recipient_id in (select id from me)),
    'mensajes', (select coalesce(jsonb_agg(jsonb_build_object('conversacion', m.conversation_id, 'remitente', m.sender_id,
        'texto', m.body, 'enviado', m.created_at) order by m.id), '[]'::jsonb)
      from private.messages m join private.conversations c on c.id = m.conversation_id
      where c.profile_a in (select id from me) or c.profile_b in (select id from me)));
$$;

-- ─── Permisos explícitos (Supabase concede EXECUTE a anon por defecto) ────
revoke all on function
  public.accept_legal_terms(text, text, boolean), public.set_follow(uuid, boolean), public.my_followed_profiles(),
  public.social_summary(uuid), public.list_profile_network(uuid, text, timestamptz, uuid),
  public.write_recommendation(uuid, text, text), public.decide_recommendation(uuid, text),
  public.withdraw_recommendation(uuid), public.list_recommendations(uuid), public.my_recommendations(),
  public.send_message(uuid, text), public.list_conversations(), public.list_messages(uuid, bigint),
  public.mark_conversation_read(uuid, bigint), public.my_social_pending(), public.exportar_mi_red()
from public, anon, authenticated;

grant execute on function
  public.accept_legal_terms(text, text, boolean), public.set_follow(uuid, boolean), public.my_followed_profiles(),
  public.write_recommendation(uuid, text, text), public.decide_recommendation(uuid, text),
  public.withdraw_recommendation(uuid), public.my_recommendations(),
  public.send_message(uuid, text), public.list_conversations(), public.list_messages(uuid, bigint),
  public.mark_conversation_read(uuid, bigint), public.my_social_pending(), public.exportar_mi_red()
to authenticated;
grant execute on function public.social_summary(uuid), public.list_profile_network(uuid, text, timestamptz, uuid),
  public.list_recommendations(uuid) to anon, authenticated;

commit;
