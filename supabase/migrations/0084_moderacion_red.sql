-- Reportar mensajes y convocatorias, retirar una convocatoria reportada y avisar
-- de mensajes nuevos sin esperar la consulta periódica.
--
-- Un mensaje es privado: quien modera no puede leer la conversación. Lo único que
-- recibe es la copia del mensaje reportado, tomada por la base en el momento del
-- reporte. No la envía el navegador: si la enviara, cualquiera podría inventarla.
--
-- Todo va por disparadores sobre content_reports y no por una RPC nueva, para que
-- las dos entradas que ya existen (con sesión y anónima atestiguada, 0040) queden
-- cubiertas por la misma comprobación.
--
-- Forward-only. Correr DESPUÉS de 0083 y ANTES del cliente que la usa.
begin;

-- ─── Tipos de contenido ───────────────────────────────────────────────────
alter table public.content_reports drop constraint content_reports_target_type_check;
alter table public.content_reports add constraint content_reports_target_type_check check (target_type in
  ('perfil', 'bloque', 'pista', 'publicacion', 'comentario', 'producto', 'servicio', 'mensaje', 'convocatoria'));

-- ─── Copia para moderación ────────────────────────────────────────────────
-- Se borra con el reporte: su retención es la de content_reports.
create table private.report_evidence (
  report_id uuid primary key references public.content_reports(id) on delete cascade,
  body text not null check (char_length(body) <= 4200),
  content_at timestamptz not null,
  captured_at timestamptz not null default clock_timestamp()
);

-- Convocatorias que cerró moderación. La retirada está vigente sólo mientras el
-- reporte siga aceptado: restituirlo o revocarlo la levanta sin otro paso.
create table private.convocatorias_retiradas (
  report_id uuid primary key references public.content_reports(id) on delete cascade,
  convocatoria_id uuid not null references public.convocatorias(id) on delete cascade,
  -- Falso si el autor ya la había cerrado: al restituir no se reabre.
  estaba_abierta boolean not null,
  creada_at timestamptz not null default clock_timestamp()
);
create index convocatorias_retiradas_idx on private.convocatorias_retiradas(convocatoria_id);

alter table private.report_evidence enable row level security;
alter table private.convocatorias_retiradas enable row level security;
revoke all on private.report_evidence, private.convocatorias_retiradas from public, anon, authenticated;

-- ─── Al reportar: comprobar y fijar a quién se reporta ────────────────────
-- El perfil reportado lo pone la base a partir del contenido: si se aceptara el
-- del navegador, se podría dirigir un mensaje ajeno contra otra persona.
create function private.validar_reporte_de_red() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_perfil uuid;
begin
  -- Hasta 0084 la convocatoria se reportaba como perfil. Una pestaña abierta con
  -- el cliente anterior todavía la envía así.
  if new.target_type = 'perfil' and new.target_id ~* '^convocatoria:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then
    new.target_type := 'convocatoria';
    new.target_id := substr(new.target_id, 14);
  end if;

  if new.target_type = 'mensaje' then
    if auth.uid() is null or new.reporter_user_id is distinct from auth.uid() then
      raise exception 'sesion_requerida' using errcode = '42501';
    end if;
    -- Un solo error para «no existe», «no es tu conversación» y «lo escribiste tú»:
    -- distinguirlos permitiría averiguar qué mensajes existen.
    if new.target_id ~ '^[0-9]{1,18}$' then
      select m.sender_id into v_perfil
        from private.messages m
        join private.conversations c on c.id = m.conversation_id
        join public.profiles yo on yo.id in (c.profile_a, c.profile_b)
        where m.id = new.target_id::bigint and yo.user_id = auth.uid() and yo.profile_type = 'artist'
          and m.sender_id <> yo.id;
    end if;
    if v_perfil is null then raise exception 'mensaje_no_disponible' using errcode = '42501'; end if;
    new.target_id := new.target_id::bigint::text;
    new.reported_profile_id := v_perfil;
  elsif new.target_type = 'convocatoria' then
    -- Se acepta aunque esté cerrada: cerrarla no debe servir para evitar el reporte.
    if new.target_id ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then
      select c.profile_id into v_perfil from public.convocatorias c where c.id = new.target_id::uuid;
    end if;
    if v_perfil is null then raise exception 'convocatoria_no_disponible' using errcode = '42501'; end if;
    new.target_id := lower(new.target_id);
    new.reported_profile_id := v_perfil;
  end if;
  return new;
end;
$$;

create function private.guardar_copia_del_reporte() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.target_type = 'mensaje' then
    insert into private.report_evidence(report_id, body, content_at)
      select new.id, m.body, m.created_at from private.messages m where m.id = new.target_id::bigint;
  elsif new.target_type = 'convocatoria' then
    insert into private.report_evidence(report_id, body, content_at)
      select new.id, c.titulo || E'\n\n' || c.descripcion, c.actualizada_at
      from public.convocatorias c where c.id = new.target_id::uuid;
  end if;
  return null;
end;
$$;
revoke all on function private.validar_reporte_de_red(), private.guardar_copia_del_reporte()
  from public, anon, authenticated;

create trigger validar_reporte_de_red before insert on public.content_reports
  for each row execute function private.validar_reporte_de_red();
create trigger guardar_copia_del_reporte after insert on public.content_reports
  for each row execute function private.guardar_copia_del_reporte();

-- Reportes de convocatorias anteriores a esta migración: pasan al tipo nuevo para
-- que se puedan cerrar. No se les inventa una copia: el texto pudo cambiar.
update public.content_reports r set target_type = 'convocatoria', target_id = c.id::text
  from public.convocatorias c
  where r.target_type = 'perfil' and lower(r.target_id) = 'convocatoria:' || c.id::text
    and r.reported_profile_id = c.profile_id;

-- ─── Entrada anónima: admite convocatorias, nunca mensajes ────────────────
-- Igual que en 0040 salvo la lista de tipos.
create or replace function public.submit_anonymous_report(p_payload text,p_signature text)
returns jsonb language plpgsql security definer set search_path='' set lock_timeout='3s' as $$
declare
 v jsonb; r jsonb; k text; expected bytea; given bytea; diff integer:=0;
 subject text; issued numeric;
begin
 if p_payload is null or octet_length(p_payload)>16384 or p_signature is null
   or p_signature !~ '^[0-9a-fA-F]{64}$' then
   raise exception 'reporte_invalido' using errcode='42501';
 end if;
 begin v:=p_payload::jsonb; exception when invalid_text_representation then
   raise exception 'reporte_invalido' using errcode='42501'; end;
 select secret_hex into k from private.anonymous_gateway_keys where key_id=v->>'keyId';
 if k is null then raise exception 'servicio_no_disponible' using errcode='PT503'; end if;
 expected:=extensions.hmac(convert_to(E'vibe-anonymous-report\n'||p_payload,'UTF8'),decode(k,'hex'),'sha256');
 given:=decode(p_signature,'hex');
 for i in 0..31 loop diff:=diff | (get_byte(expected,i) # get_byte(given,i)); end loop;
 if diff<>0 or v->>'version' is distinct from '1'
   or not coalesce(v->>'issuedAt' ~ '^[0-9]{1,12}$',false)
   or not coalesce(v->>'subject' ~ '^[0-9a-f]{64}$',false) then
   raise exception 'reporte_invalido' using errcode='42501';
 end if;
 issued:=(v->>'issuedAt')::numeric;
 if abs(extract(epoch from clock_timestamp())-issued)>30 then
   raise exception 'reporte_vencido' using errcode='42501';
 end if;
 subject:=v->>'subject'; r:=v->'report';
 if jsonb_typeof(r) is distinct from 'object' then
   raise exception 'reporte_invalido' using errcode='22023';
 end if;
 if r - array['reportedProfileId','targetType','targetId','reason','details','swornStatement','reporterEmail'] <> '{}'::jsonb
   or jsonb_typeof(r->'reportedProfileId') is distinct from 'string'
   or not coalesce(r->>'reportedProfileId' ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$',false)
   or jsonb_typeof(r->'details') is distinct from 'string'
   or char_length(trim(r->>'details')) not between 10 and 2000
   or not coalesce(r->>'reason' in ('derechos_de_autor','suplantacion','contenido_sexual','violencia_o_odio','spam_o_estafa','acoso','otro'),false)
   or not coalesce(r->>'targetType' in ('perfil','bloque','pista','publicacion','comentario','producto','servicio','convocatoria'),false)
   or jsonb_typeof(r->'swornStatement') is distinct from 'boolean'
   or (r->>'reason'='derechos_de_autor' and r->>'swornStatement'<>'true')
   or (r ? 'targetId' and (jsonb_typeof(r->'targetId')<>'string' or char_length(r->>'targetId')>200))
   or (r ? 'reporterEmail' and (jsonb_typeof(r->'reporterEmail')<>'string' or char_length(r->>'reporterEmail')>320
     or r->>'reporterEmail' !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$')) then
   raise exception 'reporte_invalido' using errcode='22023';
 end if;
 -- Techo global primero: no crece una fila por red tras agotar la cola diaria.
 -- Los comprobantes repetidos consumen cuota; no permiten escrituras ilimitadas.
 if not public.check_write_rate_limit('reportes_gateway_global','global',300,86400) then
   return jsonb_build_object('accepted',false,'retry_after',86400);
 end if;
 if not public.check_write_rate_limit('reportes_gateway',subject,15,3600) then
   return jsonb_build_object('accepted',false,'retry_after',3600);
 end if;
 insert into public.content_reports(reporter_user_id,reporter_email,reported_profile_id,target_type,target_id,reason,details,copyright_sworn_statement)
 values(null,r->>'reporterEmail',(r->>'reportedProfileId')::uuid,r->>'targetType',r->>'targetId',r->>'reason',trim(r->>'details'),(r->>'swornStatement')::boolean);
 return jsonb_build_object('accepted',true,'retry_after',0);
end;
$$;
revoke all on function public.submit_anonymous_report(text,text) from public,anon,authenticated;
grant execute on function public.submit_anonymous_report(text,text) to anon;

-- ─── Retirar una convocatoria ─────────────────────────────────────────────
-- Un disparador y no otra versión de cambiar_estado_convocatoria: así ninguna
-- escritura futura puede reabrir lo que moderación cerró.
create function private.impedir_reapertura_retirada() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from private.convocatorias_retiradas x join public.content_reports r on r.id = x.report_id
    where x.convocatoria_id = new.id and r.status = 'aceptado') then
    raise exception 'convocatoria_retirada' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function private.impedir_reapertura_retirada() from public, anon, authenticated;
create trigger impedir_reapertura_retirada before update of estado on public.convocatorias
  for each row when (old.estado = 'cerrada' and new.estado = 'abierta')
  execute function private.impedir_reapertura_retirada();

alter table private.moderation_events drop constraint moderation_events_action_check;
alter table private.moderation_events add constraint moderation_events_action_check
  check (action in ('review', 'dismiss', 'accept', 'suspend', 'restore', 'revoke', 'close'));

-- Igual que en 0057, con la acción `close` y su restitución.
create or replace function public.moderate_report(p_report_id uuid,p_expected_version bigint,p_action text,p_note text)
returns jsonb language plpgsql security definer set search_path='' set lock_timeout='3s' as $$
declare r public.content_reports; p public.profiles; next_status text; marker text;
 v_call public.convocatorias; v_held private.convocatorias_retiradas;
begin
 -- La revocación de0039 y las decisiones se serializan sobre el mismo cerrojo.
 perform pg_advisory_xact_lock(9039,1);
 if not public.has_platform_permission('moderation') then
  raise exception 'operacion_no_permitida' using errcode='42501';
 end if;
 if p_action is null or p_action not in ('review','dismiss','accept','suspend','restore','close')
  or p_note is null or char_length(trim(p_note)) not between 10 and 4000 then
  raise exception 'decision_invalida' using errcode='22023';
 end if;
 select * into r from public.content_reports where id=p_report_id for update;
 if not found then raise exception 'reporte_no_disponible' using errcode='PT404'; end if;
 if p_expected_version is distinct from r.moderation_version then
  raise exception 'reporte_modificado' using errcode='PT409';
 end if;
 select * into p from public.profiles where id=r.reported_profile_id for update;
 if not found then raise exception 'perfil_no_disponible' using errcode='PT404'; end if;
 if p.user_id=auth.uid() or p.owner_user_id=auth.uid() or r.reporter_user_id=auth.uid() then
  raise exception 'revision_requiere_otro_moderador' using errcode='42501';
 end if;
 marker:='report:'||r.id::text;
 if p_action='review' then
  if r.status<>'pendiente' then raise exception 'transicion_invalida' using errcode='PT409'; end if;
  next_status:='en_revision';
 elsif p_action in ('dismiss','accept','suspend','close') then
  if r.status<>'en_revision' then raise exception 'revisar_antes_de_resolver' using errcode='PT409'; end if;
  next_status:=case when p_action='dismiss' then 'rechazado' else 'aceptado' end;
  if p_action='suspend' then
   if p.is_suspended then raise exception 'perfil_ya_suspendido' using errcode='PT409'; end if;
   update public.profiles set is_suspended=true,suspended_reason=marker,suspended_at=now() where id=p.id;
  elsif p_action='close' then
   if r.target_type<>'convocatoria' then raise exception 'accion_no_corresponde' using errcode='PT409'; end if;
   select * into v_call from public.convocatorias where id=r.target_id::uuid for update;
   if not found then raise exception 'convocatoria_no_disponible' using errcode='PT409'; end if;
   -- También si el autor ya la cerró: la retirada impide que la reabra.
   insert into private.convocatorias_retiradas(report_id,convocatoria_id,estaba_abierta)
    values(r.id,v_call.id,v_call.estado='abierta');
   update public.convocatorias set estado='cerrada',cerrada_at=clock_timestamp(),actualizada_at=clock_timestamp()
    where id=v_call.id and estado='abierta';
  end if;
 else
  -- Sólo revierte la medida de ESTE expediente; no levanta otra sanción.
  select * into v_held from private.convocatorias_retiradas x where x.report_id=r.id;
  if r.status<>'aceptado' then raise exception 'restauracion_no_permitida' using errcode='PT409'; end if;
  if coalesce(p.is_suspended,false) and p.suspended_reason is not distinct from marker then
   update public.profiles set is_suspended=false,suspended_reason=null,suspended_at=null where id=p.id;
  elsif v_held.report_id is null then
   raise exception 'restauracion_no_permitida' using errcode='PT409';
  end if;
  next_status:='rechazado';
 end if;
 update public.content_reports set status=next_status,moderator_notes=trim(p_note),
  resolved_at=case when next_status in ('aceptado','rechazado') then now() else null end,
  moderation_version=moderation_version+1 where id=r.id;
 -- Después del cambio de estado, que es lo que levanta esta retirada. Si otro
 -- reporte aceptado también la retiró, o venció, se queda cerrada.
 if p_action='restore' and v_held.estaba_abierta then
  update public.convocatorias c set estado='abierta',cerrada_at=null,actualizada_at=clock_timestamp()
   where c.id=v_held.convocatoria_id and c.estado='cerrada'
    and (c.fecha_limite is null or c.fecha_limite>=private.hoy_lima())
    and not exists(select 1 from private.convocatorias_retiradas x join public.content_reports o on o.id=x.report_id
     where x.convocatoria_id=c.id and o.status='aceptado');
 end if;
 insert into private.moderation_events(report_id,profile_id,actor_user_id,action,previous_status,new_status,note)
 values(r.id,p.id,auth.uid(),p_action,r.status,next_status,trim(p_note));
 return jsonb_build_object('status',next_status,'version',r.moderation_version+1,'profileId',p.id,'username',p.username);
end;
$$;
revoke all on function public.moderate_report(uuid,bigint,text,text) from public,anon,authenticated;
grant execute on function public.moderate_report(uuid,bigint,text,text) to authenticated;

-- Igual que en 0042; can_restore incluye la convocatoria retirada por el expediente.
create or replace function public.moderation_report_context(p_report_ids uuid[])
returns table(report_id uuid, username text, can_suspend boolean, can_restore boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if not public.has_platform_permission('moderation') then
  raise exception 'operacion_no_permitida' using errcode='42501';
 end if;
 if p_report_ids is null or cardinality(p_report_ids)>50 then
  raise exception 'consulta_invalida' using errcode='22023';
 end if;
 return query select r.id,p.username::text,
  r.status='en_revision' and not coalesce(p.is_suspended,false),
  r.status='aceptado' and (coalesce(p.is_suspended,false)
   and coalesce(p.suspended_reason='report:'||r.id::text,false)
   or exists(select 1 from private.convocatorias_retiradas x where x.report_id=r.id))
 from public.content_reports r join public.profiles p on p.id=r.reported_profile_id
 where r.id=any(p_report_ids);
end;
$$;
revoke all on function public.moderation_report_context(uuid[]) from public,anon,authenticated;
grant execute on function public.moderation_report_context(uuid[]) to authenticated;

-- La copia guardada al reportar: un mensaje, nunca la conversación ni su id.
create function public.moderation_report_evidence(p_report_ids uuid[])
returns table(report_id uuid, body text, content_at timestamptz, call_status text, can_close boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_platform_permission('moderation') then
    raise exception 'operacion_no_permitida' using errcode = '42501';
  end if;
  if p_report_ids is null or cardinality(p_report_ids) > 50 then
    raise exception 'consulta_invalida' using errcode = '22023';
  end if;
  return query select r.id, e.body, e.content_at, c.estado, r.status = 'en_revision' and c.id is not null
    from public.content_reports r
    left join private.report_evidence e on e.report_id = r.id
    -- Comparar como texto: target_id de otros tipos no es un uuid.
    left join public.convocatorias c on r.target_type = 'convocatoria' and c.id::text = r.target_id
    where r.id = any(p_report_ids) and r.target_type in ('mensaje', 'convocatoria');
end;
$$;
revoke all on function public.moderation_report_evidence(uuid[]) from public, anon, authenticated;
grant execute on function public.moderation_report_evidence(uuid[]) to authenticated;

-- ─── Aviso de mensaje nuevo (Supabase Realtime, canal privado) ────────────
-- Difunde sólo «hay algo nuevo»: ni texto, ni remitente, ni conversación. Quien lo
-- recibe vuelve a consultar por las RPC de 0077, que comprueban su identidad.
create function private.avisar_mensaje_nuevo() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_destinatario uuid;
begin
  select p.user_id into v_destinatario from private.conversations c
    join public.profiles p on p.id = case when c.profile_a = new.sender_id then c.profile_b else c.profile_a end
    where c.id = new.conversation_id;
  if v_destinatario is not null then
    perform realtime.send('{}'::jsonb, 'nuevo', 'mensajes:' || v_destinatario::text, true);
  end if;
  return null;
exception when others then
  -- Sin Realtime (o con él caído) el mensaje se guarda igual y llega por la
  -- consulta periódica: un aviso nunca puede impedir un envío.
  return null;
end;
$$;
revoke all on function private.avisar_mensaje_nuevo() from public, anon, authenticated;
create trigger avisar_mensaje_nuevo after insert on private.messages
  for each row execute function private.avisar_mensaje_nuevo();

-- Cada persona escucha sólo su propio canal. No hay política de INSERT: nadie
-- puede emitir avisos desde el navegador. Sin la tabla (pila sin Realtime) o sin
-- permiso para crear la política, el canal queda cerrado y sigue la consulta.
do $$
begin
  if to_regclass('realtime.messages') is null then
    raise notice 'Realtime no está instalado: los mensajes llegan por consulta periódica.';
    return;
  end if;
  execute $politica$
    create policy vibe_mensajes_canal_propio on realtime.messages for select to authenticated
    using (extension = 'broadcast' and (select realtime.topic()) = 'mensajes:' || (select auth.uid())::text)
  $politica$;
exception when insufficient_privilege or undefined_function then
  raise warning 'No se creó la política del canal de mensajes: ver docs/mensajes-en-vivo.md.';
end;
$$;

notify pgrst, 'reload schema';
commit;
