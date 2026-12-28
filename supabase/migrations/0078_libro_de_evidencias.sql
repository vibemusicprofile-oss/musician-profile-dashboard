-- 0078: libro público de evidencias, encadenado y sólo-añadir.
--
-- Cada constancia de huella (author_certificates) deja una entrada en un libro
-- que cualquiera puede leer y recalcular fuera de Vibe. Cada entrada incluye el
-- hash de la anterior: cambiar o quitar una entrada vieja rompe todas las
-- siguientes, y eso se detecta con openssl/sha256sum sin confiar en la base.
--
-- FORMA CANÓNICA v1 (documentada también en lib/evidence.ts y /verificar):
--   texto UTF-8, seis campos separados por un salto de línea "\n" (0x0A), sin
--   salto final:
--     vibe-evidencia-v1
--     <seq en decimal, sin ceros a la izquierda>
--     <file_hash: 64 hex en minúscula>
--     <prev_hash: 64 hex en minúscula; la primera entrada usa 64 ceros>
--     <fecha: UTC, AAAA-MM-DDTHH:MM:SS.ffffffZ, siempre 6 decimales>
--     <origen: "registro" | "migracion">
--   entry_hash = sha256(texto) en hex minúscula.
--
-- "migracion" marca las constancias anteriores a este libro: su fecha es la
-- del registro interno original y quedaron encadenadas al aplicar 0078.
--
-- Qué NO guarda: perfil, usuario, título ni nombre. Sólo la huella del archivo
-- y el id opaco del certificado (sin FK), así la entrada sobrevive al borrado
-- de la cuenta y deja de mostrar cualquier nombre en cuanto el certificado
-- desaparece.
begin;

create table private.evidence_ledger (
  seq bigint primary key check (seq >= 1),
  file_hash text not null check (file_hash ~ '^[0-9a-f]{64}$'),
  prev_hash text not null check (prev_hash ~ '^[0-9a-f]{64}$'),
  entry_hash text not null unique check (entry_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null,
  origen text not null check (origen in ('registro', 'migracion')),
  certificate_id bigint not null unique
);
create index evidence_ledger_file_hash_idx on private.evidence_ledger(file_hash);
alter table private.evidence_ledger enable row level security;
revoke all on table private.evidence_ledger from public, anon, authenticated;

-- Sellos externos (OpenTimestamps) de una entrada. Sólo bytes .ots: sin datos
-- personales. Se escriben únicamente por RPC con comprobación de dueño.
create table private.evidence_timestamps (
  seq bigint primary key references private.evidence_ledger(seq),
  ots bytea not null check (octet_length(ots) between 66 and 65536),
  confirmado boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table private.evidence_timestamps enable row level security;
revoke all on table private.evidence_timestamps from public, anon, authenticated;

create function private.evidence_canonical(
  p_seq bigint, p_file_hash text, p_prev_hash text, p_created_at timestamptz, p_origen text
) returns text language sql immutable set search_path = '' as $$
  select 'vibe-evidencia-v1' || chr(10) || p_seq::text || chr(10) || p_file_hash || chr(10)
    || p_prev_hash || chr(10)
    || pg_catalog.to_char(p_created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
    || chr(10) || p_origen;
$$;
revoke all on function private.evidence_canonical(bigint, text, text, timestamptz, text) from public, anon, authenticated;

create function private.evidence_hash(p_text text) returns text
language sql immutable set search_path = '' as $$
  select pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(p_text, 'UTF8')), 'hex');
$$;
revoke all on function private.evidence_hash(text) from public, anon, authenticated;

-- Añade una entrada. El advisory lock serializa a todos los escritores: el
-- número y el enlace con la anterior se calculan ya con el lock tomado, así
-- dos transacciones simultáneas nunca comparten seq ni prev_hash.
create function private.evidence_append(
  p_certificate_id bigint, p_file_hash text, p_created_at timestamptz, p_origen text
) returns void language plpgsql security definer set search_path = '' as $$
declare v_last record; v_seq bigint; v_prev text; v_at timestamptz;
begin
  if p_file_hash is null or p_file_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'huella_invalida' using errcode = '23514';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(9078, 1);
  select seq, entry_hash, created_at into v_last
    from private.evidence_ledger order by seq desc limit 1;
  v_seq := coalesce(v_last.seq, 0) + 1;
  v_prev := coalesce(v_last.entry_hash, pg_catalog.repeat('0', 64));
  -- Microsegundos exactos (los que se publican) y nunca antes que la anterior.
  v_at := pg_catalog.date_trunc('microseconds', p_created_at);
  if v_last.created_at is not null and v_at < v_last.created_at then v_at := v_last.created_at; end if;
  insert into private.evidence_ledger(seq, file_hash, prev_hash, entry_hash, created_at, origen, certificate_id)
  values (v_seq, p_file_hash, v_prev,
    private.evidence_hash(private.evidence_canonical(v_seq, p_file_hash, v_prev, v_at, p_origen)),
    v_at, p_origen, p_certificate_id);
end;
$$;
revoke all on function private.evidence_append(bigint, text, timestamptz, text) from public, anon, authenticated;

create function private.evidence_from_certificate() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.file_hash is null or new.file_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'huella_invalida' using errcode = '23514';
  end if;
  perform private.evidence_append(new.id, new.file_hash, pg_catalog.clock_timestamp(), 'registro');
  return null;
end;
$$;
revoke all on function private.evidence_from_certificate() from public, anon, authenticated;

create function private.evidence_append_only() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'libro_solo_anadir' using errcode = '42501';
end;
$$;
revoke all on function private.evidence_append_only() from public, anon, authenticated;

create trigger evidence_ledger_no_update before update or delete on private.evidence_ledger
  for each row execute function private.evidence_append_only();
create trigger evidence_ledger_no_truncate before truncate on private.evidence_ledger
  for each statement execute function private.evidence_append_only();

-- Backfill ordenado. El lock impide constancias nuevas hasta el commit, que
-- ya encontrarán el trigger instalado.
lock table public.author_certificates in share row exclusive mode;
do $$
declare v_row record; v_omitidas integer := 0;
begin
  for v_row in select id, file_hash, created_at from public.author_certificates order by created_at, id loop
    if v_row.file_hash ~ '^[0-9a-f]{64}$' then
      perform private.evidence_append(v_row.id, v_row.file_hash, v_row.created_at, 'migracion');
    else
      v_omitidas := v_omitidas + 1;
    end if;
  end loop;
  if v_omitidas > 0 then
    raise notice '0078: % constancias con huella no canónica quedaron fuera del libro', v_omitidas;
  end if;
end;
$$;

create trigger author_certificates_evidence after insert on public.author_certificates
  for each row execute function private.evidence_from_certificate();

-- ─── Lecturas públicas ────────────────────────────────────────────────────
create function public.evidencia_por_huella(p_file_hash text)
returns table (seq bigint, file_hash text, prev_hash text, entry_hash text,
  fecha text, origen text, artista text)
language sql stable security definer set search_path = '' as $$
  select l.seq, l.file_hash, l.prev_hash, l.entry_hash,
    pg_catalog.to_char(l.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
    l.origen,
    -- Nombre sólo con certificado vivo y perfil activo (no suspendido).
    (select nullif(pg_catalog.btrim(p.display_name), '')
       from public.author_certificates c join public.profiles p on p.id = c.profile_id
      where c.id = l.certificate_id and p.is_suspended is not true)
  from private.evidence_ledger l
  where l.file_hash = pg_catalog.lower(pg_catalog.btrim(p_file_hash))
    and pg_catalog.lower(pg_catalog.btrim(p_file_hash)) ~ '^[0-9a-f]{64}$'
  order by l.seq
  limit 20;
$$;
revoke all on function public.evidencia_por_huella(text) from public, anon, authenticated;
grant execute on function public.evidencia_por_huella(text) to anon, authenticated;

create function public.evidencia_cadena(p_desde bigint default 1, p_limite integer default 100)
returns table (seq bigint, file_hash text, prev_hash text, entry_hash text, fecha text, origen text)
language sql stable security definer set search_path = '' as $$
  select l.seq, l.file_hash, l.prev_hash, l.entry_hash,
    pg_catalog.to_char(l.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), l.origen
  from private.evidence_ledger l
  where l.seq >= greatest(coalesce(p_desde, 1), 1)
  order by l.seq
  limit least(greatest(coalesce(p_limite, 100), 1), 500);
$$;
revoke all on function public.evidencia_cadena(bigint, integer) from public, anon, authenticated;
grant execute on function public.evidencia_cadena(bigint, integer) to anon, authenticated;

-- ─── Lecturas y escrituras del dueño ──────────────────────────────────────
create function private.evidence_owned_seq(p_seq bigint) returns text
language plpgsql stable security definer set search_path = '' as $$
declare v_hash text;
begin
  select l.entry_hash into v_hash from private.evidence_ledger l
    join public.author_certificates c on c.id = l.certificate_id
    join public.profiles p on p.id = c.profile_id
   where l.seq = p_seq and auth.uid() is not null and (p.user_id = auth.uid() or p.owner_user_id = auth.uid());
  if v_hash is null then raise exception 'evidencia_no_autorizada' using errcode = '42501'; end if;
  return v_hash;
end;
$$;
revoke all on function private.evidence_owned_seq(bigint) from public, anon, authenticated;

create function public.evidencia_de_certificado(p_certificate_id bigint)
returns table (seq bigint, file_hash text, prev_hash text, entry_hash text, fecha text, origen text,
  sello_confirmado boolean)
language sql stable security definer set search_path = '' as $$
  select l.seq, l.file_hash, l.prev_hash, l.entry_hash,
    pg_catalog.to_char(l.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), l.origen,
    t.confirmado
  from private.evidence_ledger l
  join public.author_certificates c on c.id = l.certificate_id
  join public.profiles p on p.id = c.profile_id
  left join private.evidence_timestamps t on t.seq = l.seq
  where l.certificate_id = p_certificate_id and auth.uid() is not null and (p.user_id = auth.uid() or p.owner_user_id = auth.uid());
$$;
revoke all on function public.evidencia_de_certificado(bigint) from public, anon, authenticated;
grant execute on function public.evidencia_de_certificado(bigint) to authenticated;

-- Prepara un sellado: dueño + límite propio (30 por hora) en la tabla
-- compartida de ventanas. Devuelve el sello guardado si ya existe.
create function public.evidencia_sello_preparar(p_seq bigint)
returns table (permitido boolean, reintentar_en integer, entry_hash text, ots text, confirmado boolean)
language plpgsql security definer set search_path = '' as $$
declare v_hash text; v_started timestamptz; v_count integer; v_now timestamptz := pg_catalog.now();
begin
  v_hash := private.evidence_owned_seq(p_seq);
  insert into public.rate_limit_windows as w(bucket, user_id, started_at, request_count)
    values ('evidence-stamp', auth.uid(), v_now, 1)
    on conflict (bucket, user_id) do update set
      started_at = case when w.started_at <= v_now - interval '1 hour' then v_now else w.started_at end,
      request_count = case when w.started_at <= v_now - interval '1 hour' then 1 else w.request_count + 1 end
    returning w.started_at, w.request_count into v_started, v_count;
  if v_count > 30 then
    return query select false,
      greatest(1, ceil(extract(epoch from (v_started + interval '1 hour' - v_now))))::integer,
      null::text, null::text, null::boolean;
    return;
  end if;
  return query select true, 0, v_hash, pg_catalog.encode(t.ots, 'hex'), t.confirmado
    from (select 1) uno left join private.evidence_timestamps t on t.seq = p_seq;
end;
$$;
revoke all on function public.evidencia_sello_preparar(bigint) from public, anon, authenticated;
grant execute on function public.evidencia_sello_preparar(bigint) to authenticated;

create function public.evidencia_sello_obtener(p_seq bigint)
returns table (ots text, confirmado boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.evidence_owned_seq(p_seq);
  return query select pg_catalog.encode(t.ots, 'hex'), t.confirmado
    from private.evidence_timestamps t where t.seq = p_seq;
end;
$$;
revoke all on function public.evidencia_sello_obtener(bigint) from public, anon, authenticated;
grant execute on function public.evidencia_sello_obtener(bigint) to authenticated;

-- Guarda el .ots. La base exige que la cabecera sea OpenTimestamps v1 con
-- SHA-256 y que el resumen sea exactamente el entry_hash de esa entrada:
-- nadie puede colgar un sello de otro documento en este número.
create function public.evidencia_sello_guardar(p_seq bigint, p_ots text, p_confirmado boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_hash text; v_ots bytea;
  v_magic constant bytea := '\x004f70656e54696d657374616d7073000050726f6f6600bf89e2e884e89294'::bytea;
begin
  v_hash := private.evidence_owned_seq(p_seq);
  perform private.assert_account_writable(auth.uid());
  if p_ots is null or p_ots !~ '^([0-9a-f]{2})+$' or char_length(p_ots) > 131072 then
    raise exception 'sello_invalido' using errcode = '23514';
  end if;
  v_ots := pg_catalog.decode(p_ots, 'hex');
  if octet_length(v_ots) < 66 or pg_catalog.substring(v_ots, 1, 31) <> v_magic
    or pg_catalog.get_byte(v_ots, 31) <> 1 or pg_catalog.get_byte(v_ots, 32) <> 8
    or pg_catalog.encode(pg_catalog.substring(v_ots, 34, 32), 'hex') <> v_hash then
    raise exception 'sello_invalido' using errcode = '23514';
  end if;
  insert into private.evidence_timestamps(seq, ots, confirmado)
    values (p_seq, v_ots, coalesce(p_confirmado, false))
    on conflict (seq) do update set ots = excluded.ots, confirmado = excluded.confirmado,
      updated_at = pg_catalog.now();
end;
$$;
revoke all on function public.evidencia_sello_guardar(bigint, text, boolean) from public, anon, authenticated;
grant execute on function public.evidencia_sello_guardar(bigint, text, boolean) to authenticated;

-- /verificar es una ruta de la app: nadie puede reservarla como usuario.
insert into public.reserved_usernames(name) values ('verificar') on conflict do nothing;

notify pgrst, 'reload schema';
commit;
