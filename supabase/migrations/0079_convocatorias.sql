-- ═══════════════════════════════════════════════════════════════════════════
-- 0079_convocatorias.sql — Tablón de convocatorias y postulaciones.
--
-- Un perfil (persona o grupo) publica lo que busca: integrante, músico de
-- sesión, show, clases, producción o colaboración. Otros perfiles postulan con
-- un mensaje y el autor revisa.
--
-- Lectura: RLS evaluada con auth.uid(). El visitante sólo ve convocatorias
-- abiertas, vigentes y de perfiles no suspendidos. Las postulaciones sólo las
-- ven quien postula y quien gestiona la convocatoria.
--
-- Escritura: SÓLO por RPC. Las tablas no conceden insert/update/delete a nadie;
-- así "el autor no edita el mensaje" y "el postulante no cambia su estado" no
-- dependen de una lista de columnas que alguien pueda olvidar al añadir otra.
-- Cada RPC comprueba la cuenta (0034), el límite de escritura (0011, vía
-- private.social_write de 0077) y los bloqueos en ambos sentidos.
--
-- Forward-only. Correr DESPUÉS de 0077 (usa sus ayudantes privados).
-- ═══════════════════════════════════════════════════════════════════════════
begin;

-- ─── Tablas ───────────────────────────────────────────────────────────────

create table public.convocatorias (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  titulo text not null
    check (char_length(titulo) between 6 and 120 and titulo = btrim(titulo)),
  descripcion text not null
    check (char_length(descripcion) between 30 and 4000 and descripcion = btrim(descripcion)),
  tipo text not null
    check (tipo in ('integrante', 'sesion', 'show', 'clases', 'produccion', 'colaboracion', 'otro')),
  -- Misma lista que profiles_musician_roles_check (0074). lib/convocatorias.test.ts
  -- la compara con lib/musician-roles.ts: un rol nuevo se añade en las dos.
  roles text[] not null
    check (cardinality(roles) between 1 and 5 and array_position(roles, null) is null
      and roles <@ array['autores', 'compositores', 'arreglistas', 'topliners', 'musicos', 'cantantes',
        'instrumentistas', 'djs', 'productores', 'beatmakers', 'grabacion', 'mezclas', 'masters',
        'sonido-vivo', 'directores', 'docentes', 'managers', 'booking', 'diseno-grafico', 'foto-video',
        'motion', 'xr-3d', 'web-creativa']::text[]),
  ciudad text
    check (ciudad is null or (char_length(ciudad) between 2 and 80 and ciudad = btrim(ciudad))),
  modalidad text not null check (modalidad in ('presencial', 'remota', 'mixta')),
  -- "sin_pago" es explícito: quien postula sabe de antemano que es colaboración.
  pago text not null check (pago in ('monto', 'a_convenir', 'sin_pago')),
  monto numeric(12, 2) check (monto is null or (monto > 0 and monto <= 1000000)),
  moneda text check (moneda is null or moneda in ('USD', 'PEN', 'MXN', 'COP', 'ARS', 'EUR')),
  pago_unidad text check (pago_unidad is null or pago_unidad in ('total', 'hora', 'fecha', 'mes')),
  fecha_limite date,
  estado text not null default 'abierta' check (estado in ('abierta', 'cerrada')),
  creada_at timestamptz not null default clock_timestamp(),
  actualizada_at timestamptz not null default clock_timestamp(),
  cerrada_at timestamptz,
  constraint convocatorias_pago_coherente check (
    (pago = 'monto' and monto is not null and moneda is not null and pago_unidad is not null)
    or (pago <> 'monto' and monto is null and moneda is null and pago_unidad is null)),
  -- Presencial o mixta sin ciudad no le sirve a nadie.
  constraint convocatorias_ciudad_presencial check (modalidad = 'remota' or ciudad is not null),
  constraint convocatorias_cierre_coherente check ((estado = 'cerrada') = (cerrada_at is not null))
);
create index convocatorias_abiertas_idx on public.convocatorias (creada_at desc, id desc) where estado = 'abierta';
create index convocatorias_perfil_idx on public.convocatorias (profile_id, creada_at desc);

create table public.postulaciones (
  id uuid primary key default gen_random_uuid(),
  convocatoria_id uuid not null references public.convocatorias(id) on delete cascade,
  -- Perfil que postula (persona o grupo). Una postulación por perfil.
  profile_id uuid not null references public.profiles(id) on delete cascade,
  mensaje text not null
    check (char_length(mensaje) between 20 and 2000 and mensaje = btrim(mensaje)),
  estado text not null default 'enviada'
    check (estado in ('enviada', 'vista', 'preseleccionada', 'rechazada', 'aceptada', 'retirada')),
  creada_at timestamptz not null default clock_timestamp(),
  actualizada_at timestamptz not null default clock_timestamp(),
  estado_at timestamptz not null default clock_timestamp(),
  constraint postulaciones_una_por_perfil unique (convocatoria_id, profile_id)
);
create index postulaciones_perfil_idx on public.postulaciones (profile_id, creada_at desc);

alter table public.convocatorias enable row level security;
alter table public.postulaciones enable row level security;

-- Supabase concede ALL a anon/authenticated en tablas nuevas: se retira todo y
-- se concede sólo lectura.
revoke all on public.convocatorias, public.postulaciones from public, anon, authenticated;
grant select on public.convocatorias to anon, authenticated;
grant select on public.postulaciones to authenticated;


-- ─── Ayudantes privados (security definer: cruzan tablas sin recursión RLS) ─

create function private.hoy_lima() returns date
language sql stable set search_path = '' as $$
  select (clock_timestamp() at time zone 'America/Lima')::date;
$$;

-- ¿Gestiona auth.uid() este perfil? Mismo criterio que services/products.
create function private.gestiona_perfil(p_profile uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and p_profile is not null and (exists (
    select 1 from public.profiles p where p.id = p_profile
      and (p.user_id = auth.uid() or p.owner_user_id = auth.uid()))
    or exists (select 1 from public.band_members bm
      where bm.band_profile_id = p_profile and bm.member_user_id = auth.uid()
        and bm.status = 'accepted' and bm.role in ('owner', 'admin')));
$$;

-- Bloqueo en cualquiera de los dos sentidos entre el autor y quien mira:
-- quien mira bloqueó al autor, o el autor bloqueó algún perfil de quien mira.
create function private.convocatoria_oculta(p_autor uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and (
    exists (select 1 from public.user_blocks b
      where b.blocker_user_id = auth.uid() and b.blocked_profile_id = p_autor)
    or exists (select 1 from public.profiles mio
      where (mio.user_id = auth.uid() or mio.owner_user_id = auth.uid())
        and private.blocked_between(p_autor, mio.id)));
$$;

create function private.gestiona_convocatoria(p_convocatoria uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.convocatorias c
    where c.id = p_convocatoria and private.gestiona_perfil(c.profile_id));
$$;

create function private.postulo_a(p_convocatoria uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.postulaciones po
    where po.convocatoria_id = p_convocatoria and private.gestiona_perfil(po.profile_id));
$$;

revoke all on function private.hoy_lima(), private.gestiona_perfil(uuid), private.convocatoria_oculta(uuid),
  private.gestiona_convocatoria(uuid), private.postulo_a(uuid) from public, anon, authenticated;
-- Las políticas de authenticated las evalúan con la identidad de quien consulta.
grant execute on function private.hoy_lima(), private.gestiona_perfil(uuid), private.convocatoria_oculta(uuid),
  private.gestiona_convocatoria(uuid), private.postulo_a(uuid) to authenticated;


-- ─── Políticas de lectura ─────────────────────────────────────────────────

-- anon no tiene acceso a `private`: la condición pública va escrita aquí.
create policy convocatorias_publicas on public.convocatorias for select to anon
using (
  estado = 'abierta'
  and (fecha_limite is null or fecha_limite >= (clock_timestamp() at time zone 'America/Lima')::date)
  and exists (select 1 from public.profiles p
    where p.id = profile_id and p.is_suspended is not true and p.username is not null)
);

create policy convocatorias_visibles on public.convocatorias for select to authenticated
using (
  (estado = 'abierta'
    and (fecha_limite is null or fecha_limite >= private.hoy_lima())
    and exists (select 1 from public.profiles p
      where p.id = profile_id and p.is_suspended is not true and p.username is not null)
    and not private.convocatoria_oculta(profile_id))
  -- Quien la gestiona la ve siempre (cerrada, vencida o con el perfil suspendido).
  or private.gestiona_perfil(profile_id)
  -- Quien postuló conserva el contexto de su postulación aunque se cierre.
  or private.postulo_a(id)
);

create policy postulaciones_partes on public.postulaciones for select to authenticated
using (private.gestiona_perfil(profile_id) or private.gestiona_convocatoria(convocatoria_id));


-- ─── Escritura de convocatorias ───────────────────────────────────────────

create function public.guardar_convocatoria(
  p_id uuid,
  p_profile_id uuid,
  p_titulo text,
  p_descripcion text,
  p_tipo text,
  p_roles text[],
  p_ciudad text,
  p_modalidad text,
  p_pago text,
  p_monto numeric,
  p_moneda text,
  p_pago_unidad text,
  p_fecha_limite date
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_roles text[];
  v_actual public.convocatorias;
  v_id uuid;
  v_ciudad text := nullif(btrim(coalesce(p_ciudad, '')), '');
  v_pagado boolean := p_pago = 'monto';
begin
  if auth.uid() is null then raise exception 'sesion_requerida' using errcode = '42501'; end if;
  select coalesce(array_agg(distinct btrim(r) order by btrim(r)), '{}') into v_roles
    from unnest(coalesce(p_roles, '{}')) r where nullif(btrim(r), '') is not null;

  if p_id is null then
    if not private.gestiona_perfil(p_profile_id) or not private.profile_is_active(p_profile_id) then
      raise exception 'sin_permiso' using errcode = '42501';
    end if;
    perform private.social_write('convocatorias', 20, 86400);
    -- Un tablón no es un canal de spam: tope de convocatorias abiertas a la vez.
    if (select count(*) from public.convocatorias c
        where c.profile_id = p_profile_id and c.estado = 'abierta') >= 15 then
      raise exception 'limite_de_escritura: demasiadas convocatorias abiertas' using errcode = 'check_violation';
    end if;
    if p_fecha_limite is not null and (p_fecha_limite < private.hoy_lima()
        or p_fecha_limite > private.hoy_lima() + 366) then
      raise exception 'fecha_limite_invalida' using errcode = '22023';
    end if;
    insert into public.convocatorias (profile_id, titulo, descripcion, tipo, roles, ciudad, modalidad,
        pago, monto, moneda, pago_unidad, fecha_limite)
      values (p_profile_id, btrim(p_titulo), btrim(p_descripcion), p_tipo, v_roles, v_ciudad, p_modalidad,
        p_pago, case when v_pagado then p_monto end, case when v_pagado then p_moneda end,
        case when v_pagado then p_pago_unidad end, p_fecha_limite)
      returning id into v_id;
    return v_id;
  end if;

  select * into v_actual from public.convocatorias where id = p_id for update;
  if not found or not private.gestiona_perfil(v_actual.profile_id)
      or (p_profile_id is not null and p_profile_id <> v_actual.profile_id) then
    raise exception 'sin_permiso' using errcode = '42501';
  end if;
  perform private.social_write('convocatorias-editar', 120, 3600);
  if p_fecha_limite is distinct from v_actual.fecha_limite and p_fecha_limite is not null
      and (p_fecha_limite < private.hoy_lima() or p_fecha_limite > private.hoy_lima() + 366) then
    raise exception 'fecha_limite_invalida' using errcode = '22023';
  end if;
  update public.convocatorias set titulo = btrim(p_titulo), descripcion = btrim(p_descripcion), tipo = p_tipo,
      roles = v_roles, ciudad = v_ciudad, modalidad = p_modalidad, pago = p_pago,
      monto = case when v_pagado then p_monto end, moneda = case when v_pagado then p_moneda end,
      pago_unidad = case when v_pagado then p_pago_unidad end, fecha_limite = p_fecha_limite,
      actualizada_at = clock_timestamp()
    where id = p_id;
  return p_id;
end;
$$;

create function public.cambiar_estado_convocatoria(p_id uuid, p_estado text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_actual public.convocatorias;
begin
  if auth.uid() is null then raise exception 'sesion_requerida' using errcode = '42501'; end if;
  if p_estado not in ('abierta', 'cerrada') then raise exception 'estado_invalido' using errcode = '22023'; end if;
  select * into v_actual from public.convocatorias where id = p_id for update;
  if not found or not private.gestiona_perfil(v_actual.profile_id) then
    raise exception 'sin_permiso' using errcode = '42501';
  end if;
  if v_actual.estado = p_estado then return p_estado; end if;
  perform private.social_write('convocatorias-editar', 120, 3600);
  if p_estado = 'abierta' and (not private.profile_is_active(v_actual.profile_id)
      or (v_actual.fecha_limite is not null and v_actual.fecha_limite < private.hoy_lima())) then
    raise exception 'fecha_limite_invalida' using errcode = '22023';
  end if;
  -- Reabrir también cuenta para el tope de abiertas a la vez.
  if p_estado = 'abierta' and (select count(*) from public.convocatorias c
      where c.profile_id = v_actual.profile_id and c.estado = 'abierta') >= 15 then
    raise exception 'limite_de_escritura: demasiadas convocatorias abiertas' using errcode = 'check_violation';
  end if;
  update public.convocatorias set estado = p_estado, actualizada_at = clock_timestamp(),
      cerrada_at = case when p_estado = 'cerrada' then clock_timestamp() end
    where id = p_id;
  return p_estado;
end;
$$;


-- ─── Escritura de postulaciones ───────────────────────────────────────────

-- Un solo mensaje para "no existe", "cerrada", "es tuya" y "hay un bloqueo":
-- distinguirlos le diría a alguien que fue bloqueado.
create function public.postular(p_convocatoria_id uuid, p_profile_id uuid, p_mensaje text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_conv public.convocatorias; v_id uuid;
begin
  if auth.uid() is null then raise exception 'sesion_requerida' using errcode = '42501'; end if;
  if not private.gestiona_perfil(p_profile_id) or not private.profile_is_active(p_profile_id) then
    raise exception 'sin_permiso' using errcode = '42501';
  end if;
  select * into v_conv from public.convocatorias where id = p_convocatoria_id for share;
  if not found or v_conv.estado <> 'abierta'
      or (v_conv.fecha_limite is not null and v_conv.fecha_limite < private.hoy_lima())
      or not private.profile_is_active(v_conv.profile_id)
      or v_conv.profile_id = p_profile_id
      or private.gestiona_perfil(v_conv.profile_id)
      or private.convocatoria_oculta(v_conv.profile_id)
      or private.blocked_between(v_conv.profile_id, p_profile_id) then
    raise exception 'convocatoria_no_disponible' using errcode = '42501';
  end if;
  perform private.social_write('postulaciones', 60, 3600);
  -- Volver a postular sólo después de retirarse; nunca reabre un rechazo.
  insert into public.postulaciones (convocatoria_id, profile_id, mensaje)
    values (p_convocatoria_id, p_profile_id, btrim(p_mensaje))
    on conflict on constraint postulaciones_una_por_perfil do update
      set mensaje = excluded.mensaje, estado = 'enviada',
        actualizada_at = clock_timestamp(), estado_at = clock_timestamp()
      where public.postulaciones.estado = 'retirada'
    returning id into v_id;
  if v_id is null then raise exception 'ya_postulaste' using errcode = '23505'; end if;
  return v_id;
end;
$$;

-- El postulante corrige su mensaje mientras el autor no lo haya abierto.
create function public.editar_postulacion(p_id uuid, p_mensaje text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_actual public.postulaciones;
begin
  if auth.uid() is null then raise exception 'sesion_requerida' using errcode = '42501'; end if;
  select * into v_actual from public.postulaciones where id = p_id for update;
  if not found or not private.gestiona_perfil(v_actual.profile_id) then
    raise exception 'sin_permiso' using errcode = '42501';
  end if;
  if v_actual.estado <> 'enviada' then raise exception 'postulacion_no_editable' using errcode = '22023'; end if;
  perform private.social_write('postulaciones', 60, 3600);
  update public.postulaciones set mensaje = btrim(p_mensaje), actualizada_at = clock_timestamp() where id = p_id;
  return true;
end;
$$;

create function public.retirar_postulacion(p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_actual public.postulaciones;
begin
  if auth.uid() is null then raise exception 'sesion_requerida' using errcode = '42501'; end if;
  select * into v_actual from public.postulaciones where id = p_id for update;
  if not found or not private.gestiona_perfil(v_actual.profile_id) then
    raise exception 'sin_permiso' using errcode = '42501';
  end if;
  if v_actual.estado = 'retirada' then return true; end if;
  -- Un rechazo no se "retira": así no se puede borrar y volver a postular.
  if v_actual.estado = 'rechazada' then raise exception 'postulacion_no_editable' using errcode = '22023'; end if;
  perform private.social_write('postulaciones', 60, 3600);
  update public.postulaciones set estado = 'retirada', actualizada_at = clock_timestamp(),
      estado_at = clock_timestamp() where id = p_id;
  return true;
end;
$$;

-- Sólo el autor cambia el estado, y nunca el mensaje.
create function public.revisar_postulacion(p_id uuid, p_estado text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_actual public.postulaciones;
begin
  if auth.uid() is null then raise exception 'sesion_requerida' using errcode = '42501'; end if;
  if p_estado not in ('vista', 'preseleccionada', 'rechazada', 'aceptada') then
    raise exception 'estado_invalido' using errcode = '22023';
  end if;
  select * into v_actual from public.postulaciones where id = p_id for update;
  if not found or not private.gestiona_convocatoria(v_actual.convocatoria_id) then
    raise exception 'sin_permiso' using errcode = '42501';
  end if;
  if v_actual.estado = 'retirada' then raise exception 'postulacion_no_editable' using errcode = '22023'; end if;
  -- "Vista" sólo marca lo nuevo: no deshace una decisión.
  if v_actual.estado = p_estado or (p_estado = 'vista' and v_actual.estado <> 'enviada') then
    return v_actual.estado;
  end if;
  perform private.social_write('postulaciones-revisar', 600, 3600);
  update public.postulaciones set estado = p_estado, estado_at = clock_timestamp() where id = p_id;
  return p_estado;
end;
$$;


-- ─── Lecturas (security invoker: la RLS de quien consulta decide) ────────

create function public.buscar_convocatorias(
  p_texto text default null,
  p_tipo text default null,
  p_rol text default null,
  p_ciudad text default null,
  p_modalidad text default null,
  p_pago text default null,
  p_limite integer default 20,
  p_antes_creada timestamptz default null,
  p_antes_id uuid default null
)
returns table (
  id uuid, profile_id uuid, titulo text, descripcion text, tipo text, roles text[], ciudad text,
  modalidad text, pago text, monto numeric, moneda text, pago_unidad text, fecha_limite date,
  creada_at timestamptz, autor_username text, autor_nombre text, autor_tipo text
)
language sql stable security invoker set search_path = '' as $$
  with consulta as materialized (
    select public.normalizar_busqueda(left(p_ciudad, 80)) as ciudad,
      coalesce((select array_agg(distinct w) from regexp_split_to_table(
        public.normalizar_busqueda(left(p_texto, 120)), '[^a-z0-9&]+') w
        where char_length(w) >= 2), '{}'::text[]) as palabras
  )
  select c.id, c.profile_id, c.titulo, c.descripcion, c.tipo, c.roles, c.ciudad, c.modalidad, c.pago,
    c.monto, c.moneda, c.pago_unidad, c.fecha_limite, c.creada_at,
    pr.username::text, coalesce(nullif(btrim(pr.display_name), ''), pr.username::text), pr.profile_type::text
  from public.convocatorias c
  join public.profiles pr on pr.id = c.profile_id
  cross join consulta q
  -- La RLS ya filtra; esto deja el listado en "abiertas y vigentes" también
  -- para quien gestiona sus propias convocatorias cerradas.
  where c.estado = 'abierta'
    and (c.fecha_limite is null or c.fecha_limite >= (clock_timestamp() at time zone 'America/Lima')::date)
    and pr.is_suspended is not true and pr.username is not null
    and (nullif(p_tipo, '') is null or c.tipo = p_tipo)
    and (nullif(p_rol, '') is null or c.roles && public.roles_que_abarca(p_rol))
    and (q.ciudad = '' or strpos(public.normalizar_busqueda(c.ciudad), q.ciudad) > 0)
    and (nullif(p_modalidad, '') is null or c.modalidad = p_modalidad
      or (p_modalidad in ('presencial', 'remota') and c.modalidad = 'mixta'))
    and (nullif(p_pago, '') is null or c.pago = p_pago)
    and (cardinality(q.palabras) = 0 or not exists (
      select 1 from unnest(q.palabras) w
      where strpos(public.normalizar_busqueda(concat_ws(' ', c.titulo, c.descripcion, c.ciudad,
        pr.display_name, array_to_string(c.roles, ' '))), w) = 0))
    and (p_antes_creada is null or (c.creada_at, c.id) < (p_antes_creada, coalesce(p_antes_id,
      'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid)))
  order by c.creada_at desc, c.id desc
  limit least(greatest(coalesce(p_limite, 20), 1), 50);
$$;

-- Panel del autor: todas sus convocatorias (cualquier estado) con contadores.
create function public.mis_convocatorias()
returns table (
  id uuid, profile_id uuid, titulo text, tipo text, estado text, fecha_limite date, creada_at timestamptz,
  autor_username text, autor_nombre text, postulaciones bigint, nuevas bigint
)
language sql stable security invoker set search_path = '' as $$
  select c.id, c.profile_id, c.titulo, c.tipo, c.estado, c.fecha_limite, c.creada_at,
    pr.username::text, coalesce(nullif(btrim(pr.display_name), ''), pr.username::text),
    count(po.id) filter (where po.estado <> 'retirada'),
    count(po.id) filter (where po.estado = 'enviada')
  from public.convocatorias c
  join public.profiles pr on pr.id = c.profile_id
  left join public.postulaciones po on po.convocatoria_id = c.id
  where private.gestiona_perfil(c.profile_id)
  group by c.id, pr.id
  order by c.estado, c.creada_at desc, c.id desc
  limit 200;
$$;

create function public.mis_postulaciones()
returns table (
  id uuid, convocatoria_id uuid, profile_id uuid, mensaje text, estado text, creada_at timestamptz,
  estado_at timestamptz, convocatoria_titulo text, convocatoria_estado text, convocatoria_fecha_limite date,
  autor_username text, autor_nombre text, postulante_nombre text
)
language sql stable security invoker set search_path = '' as $$
  select po.id, po.convocatoria_id, po.profile_id, po.mensaje, po.estado, po.creada_at, po.estado_at,
    c.titulo, c.estado, c.fecha_limite, au.username::text,
    coalesce(nullif(btrim(au.display_name), ''), au.username::text),
    coalesce(nullif(btrim(yo.display_name), ''), yo.username::text)
  from public.postulaciones po
  join public.convocatorias c on c.id = po.convocatoria_id
  join public.profiles au on au.id = c.profile_id
  join public.profiles yo on yo.id = po.profile_id
  where private.gestiona_perfil(po.profile_id)
  order by po.creada_at desc, po.id desc
  limit 200;
$$;

create function public.postulaciones_recibidas(p_convocatoria_id uuid)
returns table (
  id uuid, profile_id uuid, mensaje text, estado text, creada_at timestamptz, estado_at timestamptz,
  username text, nombre text, perfil_tipo text, roles jsonb
)
language sql stable security invoker set search_path = '' as $$
  select po.id, po.profile_id, po.mensaje, po.estado, po.creada_at, po.estado_at,
    pr.username::text, coalesce(nullif(btrim(pr.display_name), ''), pr.username::text),
    pr.profile_type::text, to_jsonb(pr.musician_roles)
  from public.postulaciones po
  join public.profiles pr on pr.id = po.profile_id
  where po.convocatoria_id = p_convocatoria_id
    and private.gestiona_convocatoria(p_convocatoria_id)
  order by (po.estado = 'retirada'), po.creada_at asc, po.id asc
  limit 500;
$$;


-- ─── Permisos explícitos ──────────────────────────────────────────────────
revoke all on function
  public.guardar_convocatoria(uuid, uuid, text, text, text, text[], text, text, text, numeric, text, text, date),
  public.cambiar_estado_convocatoria(uuid, text), public.postular(uuid, uuid, text),
  public.editar_postulacion(uuid, text), public.retirar_postulacion(uuid), public.revisar_postulacion(uuid, text),
  public.buscar_convocatorias(text, text, text, text, text, text, integer, timestamptz, uuid),
  public.mis_convocatorias(), public.mis_postulaciones(), public.postulaciones_recibidas(uuid)
from public, anon, authenticated;

grant execute on function
  public.guardar_convocatoria(uuid, uuid, text, text, text, text[], text, text, text, numeric, text, text, date),
  public.cambiar_estado_convocatoria(uuid, text), public.postular(uuid, uuid, text),
  public.editar_postulacion(uuid, text), public.retirar_postulacion(uuid), public.revisar_postulacion(uuid, text),
  public.mis_convocatorias(), public.mis_postulaciones(), public.postulaciones_recibidas(uuid)
to authenticated;
grant execute on function public.buscar_convocatorias(text, text, text, text, text, text, integer, timestamptz, uuid)
  to anon, authenticated;

comment on table public.convocatorias is
  'Tablón de convocatorias. Lectura por RLS; escritura sólo por RPC (guardar_convocatoria, cambiar_estado_convocatoria).';
comment on table public.postulaciones is
  'Postulaciones: visibles al postulante y a quien gestiona la convocatoria. Escritura sólo por RPC.';

notify pgrst, 'reload schema';
commit;
