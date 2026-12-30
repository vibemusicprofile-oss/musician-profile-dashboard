-- ═══════════════════════════════════════════════════════════════════════════
-- 0087_eventos.sql — Agenda de conciertos.
--
-- Un perfil (persona o grupo) publica sus próximas fechas: dónde, cuándo y
-- cómo conseguir entradas. Cualquiera las ve en /eventos, en la página del
-- evento y en la sección "Próximos eventos" del perfil público.
--
-- Lectura: RLS evaluada con auth.uid(). El visitante ve los eventos (futuros,
-- pasados y cancelados: un enlace compartido debe decir "cancelado", no
-- desaparecer) de perfiles no suspendidos. Quien tiene un bloqueo con el autor,
-- en cualquier sentido, no los ve. Quien gestiona el perfil los ve siempre.
--
-- Escritura: SÓLO por RPC, igual que 0079. Las tablas no conceden
-- insert/update/delete a nadie. Cada RPC comprueba la cuenta (0034), el límite
-- de escritura (0011, vía private.social_write de 0077) y la gestión del perfil.
--
-- Forward-only. Correr DESPUÉS de 0079 (usa sus ayudantes privados).
-- ═══════════════════════════════════════════════════════════════════════════
begin;

-- ─── Tabla ────────────────────────────────────────────────────────────────

create table public.eventos (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  titulo text not null
    check (char_length(titulo) between 4 and 120 and titulo = btrim(titulo)),
  descripcion text
    check (descripcion is null or (char_length(descripcion) between 10 and 2000 and descripcion = btrim(descripcion))),
  -- Instante absoluto. La hora que ve la gente es la de `zona`, no la del servidor.
  inicia_at timestamptz not null
    check (inicia_at >= timestamptz '2000-01-01 00:00:00+00' and inicia_at < timestamptz '2100-01-01 00:00:00+00'),
  -- Nombre IANA. La existencia se comprueba en la RPC (un check no puede consultar tablas).
  zona text not null default 'America/Lima'
    check (zona ~ '^[A-Za-z][A-Za-z0-9_+-]*(/[A-Za-z0-9_+-]+){0,2}$' and char_length(zona) <= 64),
  lugar text not null
    check (char_length(lugar) between 2 and 120 and lugar = btrim(lugar)),
  direccion text
    check (direccion is null or (char_length(direccion) between 3 and 200 and direccion = btrim(direccion))),
  ciudad text
    check (ciudad is null or (char_length(ciudad) between 2 and 80 and ciudad = btrim(ciudad))),
  pais text not null default 'Perú'
    check (char_length(pais) between 2 and 80 and pais = btrim(pais)),
  modalidad text not null default 'presencial' check (modalidad in ('presencial', 'en_linea')),
  -- Sólo https, sin espacios ni caracteres de control. lib/safe-url vuelve a filtrar al renderizar.
  url_entradas text
    check (url_entradas is null or (char_length(url_entradas) <= 500
      and url_entradas ~ '^https://[^/?#[:space:][:cntrl:]]+([/?#][^[:space:][:cntrl:]]*)?$')),
  precio text
    check (precio is null or (char_length(precio) between 1 and 60 and precio = btrim(precio))),
  estado text not null default 'programado' check (estado in ('programado', 'cancelado')),
  creada_at timestamptz not null default clock_timestamp(),
  actualizada_at timestamptz not null default clock_timestamp(),
  cancelada_at timestamptz,
  -- Un evento presencial sin ciudad no le sirve a nadie.
  constraint eventos_ciudad_presencial check (modalidad = 'en_linea' or ciudad is not null),
  constraint eventos_cancelacion_coherente check ((estado = 'cancelado') = (cancelada_at is not null))
);
create index eventos_proximos_idx on public.eventos (inicia_at, id) where estado = 'programado';
create index eventos_perfil_idx on public.eventos (profile_id, inicia_at desc);

alter table public.eventos enable row level security;

-- Supabase concede ALL a anon/authenticated en tablas nuevas: se retira todo y
-- se concede sólo lectura.
revoke all on public.eventos from public, anon, authenticated;
grant select on public.eventos to anon, authenticated;


-- ─── Políticas de lectura ─────────────────────────────────────────────────

-- anon no tiene acceso a `private`: la condición pública va escrita aquí.
create policy eventos_publicos on public.eventos for select to anon
using (exists (select 1 from public.profiles p
  where p.id = profile_id and p.is_suspended is not true and p.username is not null));

-- private.convocatoria_oculta (0079) es "bloqueo en cualquier sentido con el autor".
create policy eventos_visibles on public.eventos for select to authenticated
using (
  (exists (select 1 from public.profiles p
      where p.id = profile_id and p.is_suspended is not true and p.username is not null)
    and not private.convocatoria_oculta(profile_id))
  -- Quien gestiona el perfil los ve siempre (también con el perfil suspendido).
  or private.gestiona_perfil(profile_id)
);


-- ─── Escritura ────────────────────────────────────────────────────────────

create function public.guardar_evento(
  p_id uuid,
  p_profile_id uuid,
  p_titulo text,
  p_descripcion text,
  p_inicia_at timestamptz,
  p_zona text,
  p_lugar text,
  p_direccion text,
  p_ciudad text,
  p_pais text,
  p_modalidad text,
  p_url_entradas text,
  p_precio text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_actual public.eventos;
  v_id uuid;
  v_zona text := coalesce(nullif(btrim(coalesce(p_zona, '')), ''), 'America/Lima');
  v_descripcion text := nullif(btrim(coalesce(p_descripcion, '')), '');
  v_direccion text := nullif(btrim(coalesce(p_direccion, '')), '');
  v_ciudad text := nullif(btrim(coalesce(p_ciudad, '')), '');
  v_url text := nullif(btrim(coalesce(p_url_entradas, '')), '');
  v_precio text := nullif(btrim(coalesce(p_precio, '')), '');
begin
  if auth.uid() is null then raise exception 'sesion_requerida' using errcode = '42501'; end if;
  if p_inicia_at is null then raise exception 'fecha_invalida' using errcode = '22023'; end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = v_zona) then
    raise exception 'zona_invalida' using errcode = '22023';
  end if;

  if p_id is null then
    if not private.gestiona_perfil(p_profile_id) or not private.profile_is_active(p_profile_id) then
      raise exception 'sin_permiso' using errcode = '42501';
    end if;
    perform private.social_write('eventos', 30, 86400);
    -- Una agenda no es un canal de spam: tope de eventos programados por venir.
    if (select count(*) from public.eventos e
        where e.profile_id = p_profile_id and e.estado = 'programado' and e.inicia_at > clock_timestamp()) >= 60 then
      raise exception 'limite_de_escritura: demasiados eventos por venir' using errcode = 'check_violation';
    end if;
    if p_inicia_at <= clock_timestamp() or p_inicia_at > clock_timestamp() + interval '3 years' then
      raise exception 'fecha_invalida' using errcode = '22023';
    end if;
    insert into public.eventos (profile_id, titulo, descripcion, inicia_at, zona, lugar, direccion, ciudad,
        pais, modalidad, url_entradas, precio)
      values (p_profile_id, btrim(p_titulo), v_descripcion, p_inicia_at, v_zona, btrim(p_lugar), v_direccion,
        v_ciudad, btrim(p_pais), p_modalidad, v_url, v_precio)
      returning id into v_id;
    return v_id;
  end if;

  select * into v_actual from public.eventos where id = p_id for update;
  if not found or not private.gestiona_perfil(v_actual.profile_id)
      or (p_profile_id is not null and p_profile_id <> v_actual.profile_id) then
    raise exception 'sin_permiso' using errcode = '42501';
  end if;
  perform private.social_write('eventos-editar', 120, 3600);
  -- Corregir el lugar de un concierto que ya pasó no exige una fecha futura;
  -- mover la fecha sí.
  if p_inicia_at is distinct from v_actual.inicia_at
      and (p_inicia_at <= clock_timestamp() or p_inicia_at > clock_timestamp() + interval '3 years') then
    raise exception 'fecha_invalida' using errcode = '22023';
  end if;
  update public.eventos set titulo = btrim(p_titulo), descripcion = v_descripcion, inicia_at = p_inicia_at,
      zona = v_zona, lugar = btrim(p_lugar), direccion = v_direccion, ciudad = v_ciudad, pais = btrim(p_pais),
      modalidad = p_modalidad, url_entradas = v_url, precio = v_precio, actualizada_at = clock_timestamp()
    where id = p_id;
  return p_id;
end;
$$;

create function public.cancelar_evento(p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare v_actual public.eventos;
begin
  if auth.uid() is null then raise exception 'sesion_requerida' using errcode = '42501'; end if;
  select * into v_actual from public.eventos where id = p_id for update;
  if not found or not private.gestiona_perfil(v_actual.profile_id) then
    raise exception 'sin_permiso' using errcode = '42501';
  end if;
  if v_actual.estado = 'cancelado' then return 'cancelado'; end if;
  perform private.social_write('eventos-editar', 120, 3600);
  update public.eventos set estado = 'cancelado', cancelada_at = clock_timestamp(), actualizada_at = clock_timestamp()
    where id = p_id;
  return 'cancelado';
end;
$$;

-- Reprogramar mueve la fecha y, si estaba cancelado, lo vuelve a programar.
create function public.reprogramar_evento(p_id uuid, p_inicia_at timestamptz, p_zona text default null) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_actual public.eventos;
  v_zona text;
begin
  if auth.uid() is null then raise exception 'sesion_requerida' using errcode = '42501'; end if;
  select * into v_actual from public.eventos where id = p_id for update;
  if not found or not private.gestiona_perfil(v_actual.profile_id) then
    raise exception 'sin_permiso' using errcode = '42501';
  end if;
  v_zona := coalesce(nullif(btrim(coalesce(p_zona, '')), ''), v_actual.zona);
  if p_inicia_at is null or p_inicia_at <= clock_timestamp() or p_inicia_at > clock_timestamp() + interval '3 years'
      or not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = v_zona) then
    raise exception 'fecha_invalida' using errcode = '22023';
  end if;
  perform private.social_write('eventos-editar', 120, 3600);
  if v_actual.estado = 'cancelado' then
    if not private.profile_is_active(v_actual.profile_id) then
      raise exception 'sin_permiso' using errcode = '42501';
    end if;
    -- Reactivar también cuenta para el tope de eventos por venir.
    if (select count(*) from public.eventos e
        where e.profile_id = v_actual.profile_id and e.estado = 'programado' and e.inicia_at > clock_timestamp()) >= 60 then
      raise exception 'limite_de_escritura: demasiados eventos por venir' using errcode = 'check_violation';
    end if;
  end if;
  update public.eventos set inicia_at = p_inicia_at, zona = v_zona, estado = 'programado', cancelada_at = null,
      actualizada_at = clock_timestamp()
    where id = p_id;
  return 'programado';
end;
$$;

create function public.borrar_evento(p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_actual public.eventos;
begin
  if auth.uid() is null then raise exception 'sesion_requerida' using errcode = '42501'; end if;
  select * into v_actual from public.eventos where id = p_id for update;
  if not found or not private.gestiona_perfil(v_actual.profile_id) then
    raise exception 'sin_permiso' using errcode = '42501';
  end if;
  perform private.social_write('eventos-editar', 120, 3600);
  delete from public.eventos where id = p_id;
  return true;
end;
$$;


-- ─── Lecturas (security invoker: la RLS de quien consulta decide) ────────

-- Próximos eventos programados, del más cercano al más lejano. Paginación por
-- cursor (inicia_at, id): los pasados y cancelados se leen por id o por perfil.
create function public.buscar_eventos(
  p_texto text default null,
  p_ciudad text default null,
  p_desde date default null,
  p_limite integer default 20,
  p_despues_inicia timestamptz default null,
  p_despues_id uuid default null
)
returns table (
  id uuid, profile_id uuid, titulo text, descripcion text, inicia_at timestamptz, zona text, lugar text,
  direccion text, ciudad text, pais text, modalidad text, url_entradas text, precio text, estado text,
  creada_at timestamptz, autor_username text, autor_nombre text, autor_tipo text
)
language sql stable security invoker set search_path = '' as $$
  with consulta as materialized (
    select public.normalizar_busqueda(left(p_ciudad, 80)) as ciudad,
      -- "Desde" es un día del calendario de Lima, la misma referencia que las convocatorias.
      greatest(clock_timestamp(), coalesce((p_desde::timestamp at time zone 'America/Lima'), clock_timestamp())) as desde,
      coalesce((select array_agg(distinct w) from regexp_split_to_table(
        public.normalizar_busqueda(left(p_texto, 120)), '[^a-z0-9&]+') w
        where char_length(w) >= 2), '{}'::text[]) as palabras
  )
  select e.id, e.profile_id, e.titulo, e.descripcion, e.inicia_at, e.zona, e.lugar, e.direccion, e.ciudad,
    e.pais, e.modalidad, e.url_entradas, e.precio, e.estado, e.creada_at,
    pr.username::text, coalesce(nullif(btrim(pr.display_name), ''), pr.username::text), pr.profile_type::text
  from public.eventos e
  join public.profiles pr on pr.id = e.profile_id
  cross join consulta q
  where e.estado = 'programado'
    and e.inicia_at >= q.desde
    and pr.is_suspended is not true and pr.username is not null
    and (q.ciudad = '' or strpos(public.normalizar_busqueda(concat_ws(' ', e.ciudad, e.pais)), q.ciudad) > 0)
    and (cardinality(q.palabras) = 0 or not exists (
      select 1 from unnest(q.palabras) w
      where strpos(public.normalizar_busqueda(concat_ws(' ', e.titulo, e.descripcion, e.lugar, e.ciudad,
        pr.display_name)), w) = 0))
    and (p_despues_inicia is null or (e.inicia_at, e.id) > (p_despues_inicia, coalesce(p_despues_id,
      '00000000-0000-0000-0000-000000000000'::uuid)))
  order by e.inicia_at asc, e.id asc
  limit least(greatest(coalesce(p_limite, 20), 1), 50);
$$;

-- Panel del autor: toda su agenda (cualquier estado, futura y pasada).
create function public.mis_eventos()
returns table (
  id uuid, profile_id uuid, titulo text, descripcion text, inicia_at timestamptz, zona text, lugar text,
  direccion text, ciudad text, pais text, modalidad text, url_entradas text, precio text, estado text,
  creada_at timestamptz, autor_username text, autor_nombre text, autor_tipo text
)
language sql stable security invoker set search_path = '' as $$
  select e.id, e.profile_id, e.titulo, e.descripcion, e.inicia_at, e.zona, e.lugar, e.direccion, e.ciudad,
    e.pais, e.modalidad, e.url_entradas, e.precio, e.estado, e.creada_at,
    pr.username::text, coalesce(nullif(btrim(pr.display_name), ''), pr.username::text), pr.profile_type::text
  from public.eventos e
  join public.profiles pr on pr.id = e.profile_id
  where private.gestiona_perfil(e.profile_id)
  order by e.inicia_at desc, e.id desc
  limit 300;
$$;

-- Copia de datos propia: definer porque el perfil de un grupo se gestiona sin ser su user_id.
create function public.exportar_mis_eventos() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when auth.uid() is null then '[]'::jsonb else (
    select coalesce(jsonb_agg(to_jsonb(e) order by e.inicia_at, e.id), '[]'::jsonb)
    from public.eventos e where private.gestiona_perfil(e.profile_id)) end;
$$;


-- ─── Permisos explícitos ──────────────────────────────────────────────────
revoke all on function
  public.guardar_evento(uuid, uuid, text, text, timestamptz, text, text, text, text, text, text, text, text),
  public.cancelar_evento(uuid), public.reprogramar_evento(uuid, timestamptz, text), public.borrar_evento(uuid),
  public.buscar_eventos(text, text, date, integer, timestamptz, uuid),
  public.mis_eventos(), public.exportar_mis_eventos()
from public, anon, authenticated;

grant execute on function
  public.guardar_evento(uuid, uuid, text, text, timestamptz, text, text, text, text, text, text, text, text),
  public.cancelar_evento(uuid), public.reprogramar_evento(uuid, timestamptz, text), public.borrar_evento(uuid),
  public.mis_eventos(), public.exportar_mis_eventos()
to authenticated;
grant execute on function public.buscar_eventos(text, text, date, integer, timestamptz, uuid)
  to anon, authenticated;

comment on table public.eventos is
  'Agenda de conciertos. Lectura por RLS; escritura sólo por RPC (guardar_evento, cancelar_evento, reprogramar_evento, borrar_evento).';

notify pgrst, 'reload schema';
commit;
