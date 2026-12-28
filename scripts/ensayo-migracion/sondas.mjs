// Sondas de compatibilidad. Repiten las sentencias que envía cada cliente, con su
// rol y su identidad (`auth.uid()`), y SIEMPRE se revierten: cada una corre en una
// subtransacción que termina con un error intencional. No modifican los datos
// (sólo avanzan secuencias).
//
// Reproducen SQL, no HTTP: no prueban PostgREST, GoTrue, el navegador ni R2.
// Cliente anterior = `main` en 5e184a1. Cliente nuevo = c7aa2c9.
import { createHash, createHmac } from "node:crypto"

export function uuidDe(texto) {
  const h = createHash("md5").update(texto).digest("hex")
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}
const usuario = n => uuidDe(`vibe-ensayo-usuario-${n}`)
const perfil = n => uuidDe(`vibe-ensayo-perfil-${n}`)
const literal = v => `'${String(v).replaceAll("'", "''")}'`

const U1 = usuario(1), P1 = perfil(1), NUEVO = uuidDe("vibe-ensayo-cuenta-nueva")
const CLAVE_ID = "ensayo", CLAVE = createHash("sha256").update("clave-ficticia-del-ensayo").digest("hex")

const bloquesDe = p => `(select coalesce(jsonb_agg(jsonb_build_object('block_type',block_type,'position_index',position_index,
  'content',content) order by position_index),'[]') from public.profile_blocks where profile_id=${literal(p)})`

// 5e184a1:components/profile-editor.tsx:713 y lib/catalog.ts:383-397, en ese orden.
const publicarAnterior = (p, version) => `
  v := public.publish_profile(${literal(p)}, ${bloquesDe(p)}, ${version});
  delete from public.products where seller_id=${literal(p)};
  delete from public.services where profile_id=${literal(p)};
  insert into public.products(seller_id,type,title,price,position_index) values(${literal(p)},'merch','Nuevo',10,0);
  insert into public.services(profile_id,title,price,position_index) values(${literal(p)},'Nuevo',10,0);`

const bloque = cuerpo => `do $sonda$ declare v integer; n bigint; m bigint; j jsonb; t text; k text; b jsonb; begin ${cuerpo} end $sonda$;`
const resultado = expresion => `raise exception using errcode='ZZ001', message=${expresion};`
const exigirFilas = que => `get diagnostics n = row_count; if n <> 1 then raise exception 'SIN_EFECTO: ${que} afectó % filas', n; end if;`

function firmar(datos) {
  const payload = JSON.stringify({ ...datos, version: 1, keyId: CLAVE_ID, issuedAt: Math.floor(Date.now() / 1000) })
  return { payload, firma: createHmac("sha256", Buffer.from(CLAVE, "hex")).update(payload).digest("hex") }
}

const altaDe = meta => `insert into auth.users(id,instance_id,aud,role,email,raw_user_meta_data,created_at,updated_at)
  values(${literal(NUEVO)},'00000000-0000-0000-0000-000000000000','authenticated','authenticated','nueva@ensayo.invalid',
  ${literal(JSON.stringify(meta))}, clock_timestamp(), clock_timestamp());`
const crearPerfil = bloque(`insert into public.profiles(user_id,profile_type,display_name,username)
  values(auth.uid(),'artist','Nueva','nueva_ensayo');`)

// El nombre único evita que la paginación oculte el perfil que se busca.
const conRol = (guardado, filtro) => bloque(`
  update public.profiles set display_name='Zqxensayo', musician_roles=array[${literal(guardado)}] where user_id=auth.uid();
  ${exigirFilas("el cambio")}
  ${resultado(`'encontrado='||exists(select 1 from public.buscar_directorio('ensayo','zqxensayo',${literal(filtro)}) d
    where d.profile_id=${literal(P1)})`)}`)

/** Se genera en cada ronda: los recibos firmados caducan a los 60 segundos. */
export function sondas() {
  const key = `images/${U1}/${uuidDe("vibe-ensayo-subida")}.jpg`
  const publica = `/api/media/${key}`
  const comun = { actor: U1, key, bytes: 1234, contentType: "image/jpeg" }
  const reserva = firmar({ ...comun, action: "reserve", profileId: P1, limitBytes: 1e9, quotaMode: "observar" })
  const final = firmar({ ...comun, action: "finalize", etag: "etag-ficticio" })
  const conClave = `insert into private.media_runtime_keys(key_id,secret_hex) values('${CLAVE_ID}','${CLAVE}');`
  const reservar = `j := public.reserve_media_upload(${literal(reserva.payload)},${literal(reserva.firma)});`
  const finalizar = `perform public.finalize_media_upload(${literal(final.payload)},${literal(final.firma)});`
  const usarFoto = `update public.profiles set avatar_url=${literal(publica)} where id=${literal(P1)};`

  return [
    // ── Cliente anterior ──────────────────────────────────────────────────
    ["A", "subir: registrar el archivo (upload-url:135)", "authenticated", U1, bloque(`
      insert into public.media_assets(key,owner_user_id,profile_id,folder,content_type,bytes)
      values('images/1764460800000-abc123.jpg',auth.uid(),${literal(P1)},'images','image/jpeg',1234);`)],
    ["A", "borrar archivo sin uso: quitar la fila (delete-file:96)", "authenticated", U1, bloque(`
      delete from public.media_assets where key='images/1755000000001-suelta1.png'; ${exigirFilas("el borrado")}`)],
    ["A", "borrar archivo que usa un borrador: quitar la fila (delete-file:96)", "authenticated", U1, bloque(`
      delete from public.media_assets where key='images/1755000000001-borrador1.png'; ${exigirFilas("el borrado")}`)],
    ["A", "publicar perfil y catálogo una vez", "authenticated", usuario(7), bloque(publicarAnterior(perfil(7), "0"))],
    ["A", "publicar dos veces sin recargar (profile-editor:716,741)", "authenticated", usuario(7), bloque(
      publicarAnterior(perfil(7), "0") + publicarAnterior(perfil(7), "v"))],
    ["A", "guardar borrador (draft.ts)", "authenticated", U1, bloque(`
      insert into public.profile_private(profile_id,draft_content,updated_at) values(${literal(P1)},'{"blocks":[]}',now())
      on conflict(profile_id) do update set draft_content=excluded.draft_content, updated_at=now();`)],
    ["A", "comentar una publicación", "authenticated", U1, bloque(`
      insert into public.feed_post_comments(post_id,user_id,content)
      select b.id||':pub-1755000000002', auth.uid(), 'hola' from public.profile_blocks b
      where b.profile_id=${literal(perfil(2))} and b.block_type='publicaciones'; ${exigirFilas("el comentario")}`)],
    ["A", "comentar una pista", "authenticated", U1, bloque(`insert into public.feed_comments(track_id,user_id,content)
      values(${literal(uuidDe("vibe-ensayo-feed-2"))},auth.uid(),'hola');`)],
    ["A", "reportar sin cuenta (moderation.ts:70)", "anon", null, bloque(`
      insert into public.content_reports(reporter_email,reported_profile_id,target_type,reason,details)
      values('visita@ensayo.invalid',${literal(P1)},'perfil','otro','Detalle ficticio suficiente');`)],
    ["A", "eliminar cuenta con archivos: RPC final (eliminar-cuenta:67)", "authenticated", usuario(130), bloque(`perform public.eliminar_mi_cuenta();`)],
    ["A", "eliminar cuenta sin archivos: RPC final", "authenticated", usuario(201), bloque(`perform public.eliminar_mi_cuenta();`)],
    ["A", "cuenta nueva sin constancia legal: crear perfil (ensure-profile)", "authenticated", NUEVO, crearPerfil, altaDe({})],
    ["A", "crear servicio y editar producto", "authenticated", U1, bloque(`
      insert into public.services(profile_id,title,price) values(${literal(P1)},'Nuevo',10);
      update public.products set price=99 where id=${literal(uuidDe("vibe-ensayo-producto-1-1"))}; ${exigirFilas("la edición")}`)],
    ["A", "cambiar nombre y usuario", "authenticated", U1, bloque(`
      update public.profiles set display_name='Otro', username='otro_ensayo' where user_id=auth.uid(); ${exigirFilas("el cambio")}`)],
    ["A", "crear grupo e invitar", "authenticated", U1, bloque(`
      insert into public.profiles(id,profile_type,owner_user_id,display_name,username)
        values(${literal(uuidDe("vibe-ensayo-grupo-nuevo"))},'band',auth.uid(),'Grupo','grupo_nuevo');
      insert into public.band_members(band_profile_id,member_user_id,role,invited_username)
        values(${literal(uuidDe("vibe-ensayo-grupo-nuevo"))},${literal(usuario(2))},'admin','artista_2');`)],
    ["A", "preguntar y marcar como leída", "authenticated", usuario(4), bloque(`
      insert into public.profile_questions(profile_id,asker_user_id,block_type,block_label,message)
        values(${literal(P1)},auth.uid(),'service','Servicio','hola');
      update public.profile_questions set status='read' where id=${literal(uuidDe("pr3"))}; ${exigirFilas("la lectura")}`)],
    ["A", "responder una solicitud de crédito", "authenticated", usuario(4), bloque(`
      update public.credit_requests set status='accepted', resolved_at=now()
      where id=${literal(uuidDe("vibe-ensayo-credito-3"))}; ${exigirFilas("la respuesta")}`)],
    ["A", "límite de frecuencia 'upload'", "authenticated", U1, bloque(`perform * from public.consume_authenticated_rate_limit('upload');`)],
    ["A", "exportar mis datos", "authenticated", U1, bloque(`perform public.exportar_mis_datos();`)],
    ["A", "carrusel: descubrimiento_perfiles", "anon", null, bloque(`
      select count(*) into n from public.descubrimiento_perfiles('servicios',60); ${resultado("n||' perfiles'")}`)],
    ["A", "visitante: filas visibles", "anon", null, bloque(`${resultado(`
      (select 'perfiles '||count(*) from (select id from public.profiles) x)
      ||(select ', bloques '||count(*) from public.profile_blocks)
      ||(select ', productos '||count(*) from public.products)
      ||(select ', servicios '||count(*) from public.services)
      ||(select ', feed '||count(*) from public.music_feed)
      ||(select ', comentarios '||count(*) from public.feed_post_comments)`)}`)],

    // ── Cliente nuevo ─────────────────────────────────────────────────────
    ["N", "visitante: content_version del perfil", "anon", null, bloque(`perform content_version from public.profiles limit 1;`)],
    ["N", "abrir editor: read_profile_editor", "authenticated", usuario(50), bloque(`
      j := public.read_profile_editor(${literal(perfil(50))}); if j is null then raise exception 'SIN_EFECTO: vacío'; end if;`)],
    ["N", "publicar sin borrador previo: publish_profile_complete", "authenticated", usuario(42), bloque(`
      j := public.read_profile_editor(${literal(perfil(42))});
      perform public.publish_profile_complete(${literal(perfil(42))},${bloquesDe(perfil(42))},'[]','[]',
        (j->>'content_version')::int,(j->>'draft_revision')::int);`)],
    ["N", "publicar con borrador del cliente anterior, sin conciliar", "authenticated", usuario(8), bloque(`
      j := public.read_profile_editor(${literal(perfil(8))});
      perform public.publish_profile_complete(${literal(perfil(8))},${bloquesDe(perfil(8))},'[]','[]',
        (j->>'content_version')::int,(j->>'draft_revision')::int);`)],
    ["N", "publicar con borrador anterior, conciliado en el editor", "authenticated", usuario(8), bloque(`
      j := public.read_profile_editor(${literal(perfil(8))});
      v := public.save_profile_draft(${literal(perfil(8))},(j->'draft_content')
        ||jsonb_build_object('catalog_base_version',(j->>'content_version')::int),
        (j->>'draft_revision')::int,(j->>'content_version')::int);
      perform public.publish_profile_complete(${literal(perfil(8))},${bloquesDe(perfil(8))},'[]','[]',(j->>'content_version')::int,v);`)],
    ["N", "subir sin clave de recibos en la base", "authenticated", U1, bloque(reservar)],
    ["N", "subir con clave ficticia: reservar, finalizar y usar", "authenticated", U1, bloque(reservar + finalizar + usarFoto), conClave],
    ["N", "usar un archivo reservado sin finalizar", "authenticated", U1, bloque(reservar + usarFoto), conClave],
    ["N", "feed de publicaciones", "anon", null, bloque(`
      select count(*) into n from public.publicaciones_publicas_pagina(100); ${resultado("n||' en la primera página'")}`)],
    ["N", "directorio", "anon", null, bloque(`
      select count(*) into n from public.buscar_directorio('ensayo'); ${resultado("n||' perfiles'")}`)],
    ["N", "Servicios filtrados", "anon", null, bloque(`
      select count(*) into n from public.descubrimiento_perfiles_filtrado('servicios','ensayo'); ${resultado("n||' perfiles'")}`)],
    // ── 0074: familias de roles ──
    ["N", "0074: guardar los 15 roles nuevos", "authenticated", U1, bloque(`
      update public.profiles set musician_roles=array['topliners','cantantes','instrumentistas','djs','beatmakers','grabacion',
        'sonido-vivo','docentes','managers','booking','diseno-grafico','foto-video','motion','xr-3d','web-creativa']
      where user_id=auth.uid(); ${exigirFilas("el cambio")}`)],
    ["N", "0074: guardar un rol inventado (debe fallar)", "authenticated", U1, bloque(`
      update public.profiles set musician_roles=array['rol-inventado'] where user_id=auth.uid();`)],
    ["N", "0074: 'musicos' encuentra a un perfil 'djs'", "authenticated", U1, conRol("djs", "musicos")],
    ["N", "0074: 'djs' encuentra a un perfil 'musicos' (debe ser false)", "authenticated", U1, conRol("musicos", "djs")],
    ["N", "0074: 'familia-visual' encuentra a un perfil 'xr-3d'", "authenticated", U1, conRol("xr-3d", "familia-visual")],
    ["N", "configuración: settings_revision", "authenticated", U1, bloque(`
      perform settings_revision from public.profiles where user_id=auth.uid();`)],
    ["N", "cuenta nueva con constancia legal: crear perfil", "authenticated", NUEVO, crearPerfil,
      altaDe({ vibe_legal: { age_assurance: "adult_self_declared", terms_version: "2026-11-09", privacy_version: "2026-11-09" } })],
    ["N", "cierre de cuenta con archivos históricos", "authenticated", U1, bloque(`
      perform public.begin_media_account_closure(); j := public.get_media_account_closure_batch(25);
      ${resultado("'bloqueado='||(j->>'blocked')||', pendientes='||(j->>'remaining')")}`)],
    ["N", "republicar conserva la clave de la publicación", "authenticated", U1, bloque(`
      select post_key into k from public.profile_posts where profile_id=${literal(P1)} order by post_key limit 1;
      perform public.publish_profile(${literal(P1)},${bloquesDe(P1)},null);
      if not exists(select 1 from public.profile_posts where post_key=k) then raise exception 'clave perdida'; end if;
      select count(*) into n from public.feed_post_comments where post_id=k; ${resultado("n||' comentario(s) siguen unidos'")}`)],
    ["N", "comentario del cliente ANTERIOR tras republicar con 0072", "authenticated", U1, bloque(`
      perform public.publish_profile(${literal(P1)},${bloquesDe(P1)},null);
      select id||':pub-1755000000001' into k from public.profile_blocks where profile_id=${literal(P1)} and block_type='publicaciones';
      insert into public.feed_post_comments(post_id,user_id,content) values(k,auth.uid(),'hola');
      ${resultado("case when exists(select 1 from public.profile_posts where post_key=k) then 'visible' else 'invisible para el cliente nuevo' end")}`)],
  ]
}

/** SQL de una ronda completa. Devuelve una línea JSON por sonda. */
export function sqlDeRonda() {
  const filas = sondas().map(([cliente, nombre, rol, uid, sql, previo]) =>
    `select json_build_object('c',${literal(cliente)},'n',${literal(nombre)},'r',pg_temp.sonda(${literal(rol)},
      ${uid ? `${literal(uid)}::uuid` : "null"}, ${literal(sql)}, ${previo ? literal(previo) : "null"}));`)
  return `set client_min_messages = error;
create function pg_temp.sonda(p_rol text, p_uid uuid, p_sql text, p_previo text) returns text language plpgsql as $f$
begin
  begin
    if p_previo is not null then execute p_previo; end if;
    perform set_config('request.jwt.claims',
      (jsonb_strip_nulls(jsonb_build_object('sub', p_uid, 'role', p_rol)))::text, true);
    execute format('set local role %I', p_rol);
    execute p_sql;
    set constraints all immediate;
    raise exception using errcode = 'ZZ001', message = '';
  exception
    when sqlstate 'ZZ001' then return trim('ok ' || sqlerrm);
    when others then return 'FALLA ' || sqlstate || ' ' || split_part(sqlerrm, E'\\n', 1);
  end;
end $f$;
${filas.join("\n")}`
}

/** Archivos referenciados por bloques visibles: cuántos autoriza `resolve_media_read` a un visitante. */
export const SQL_MEDIA_VISIBLE = `
select json_build_object('referencias', count(*),
  'autorizadas', count(*) filter (where exists(select 1 from public.resolve_media_read(k.key))),
  'sin_fila', count(*) filter (where not exists(select 1 from public.media_assets a where a.key = k.key)),
  'sin_tamano', count(*) filter (where exists(select 1 from public.media_assets a where a.key = k.key and a.bytes is null)))
from (select distinct r.key from private.media_references r
  join public.profile_blocks b on r.source_table = 'profile_blocks' and r.source_id = b.id::text and b.is_visible
  join public.profiles p on p.id = b.profile_id and not p.is_suspended) k;`

/** Conciliación FICTICIA: en producción el tamaño y el tipo salen de un HEAD a R2. */
export const SQL_CONCILIAR = `
update public.media_assets set bytes = 1000 where bytes is null;
insert into public.media_assets(key, owner_user_id, profile_id, folder, content_type, bytes)
select distinct on (r.key) r.key, coalesce(p.user_id, p.owner_user_id), p.id, split_part(r.key, '/', 1),
  case split_part(r.key, '/', 1) when 'images' then 'image/jpeg' when 'audio' then 'audio/mpeg' else 'video/mp4' end, 1000
from private.media_references r
join public.profile_blocks b on r.source_table = 'profile_blocks' and r.source_id = b.id::text
join public.profiles p on p.id = b.profile_id
where not exists(select 1 from public.media_assets a where a.key = r.key)
order by r.key, b.id;`
