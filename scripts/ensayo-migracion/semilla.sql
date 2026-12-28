-- Datos FICTICIOS para el ensayo 0017 → 0073. Dominios reservados `.invalid`,
-- nombres genéricos y DNI 00000000. No contiene ni deriva datos reales.
-- Se siembra con el esquema en 0017, como quedó producción.
begin;

create function pg_temp.u(n int) returns uuid language sql immutable as $$ select md5('vibe-ensayo-usuario-'||n)::uuid $$;
create function pg_temp.p(n int) returns uuid language sql immutable as $$ select md5('vibe-ensayo-perfil-'||n)::uuid $$;
create function pg_temp.g(n int) returns uuid language sql immutable as $$ select md5('vibe-ensayo-grupo-'||n)::uuid $$;
create function pg_temp.url(k text) returns text language sql immutable as $$ select 'https://media.ensayo.invalid/'||k $$;
-- Formato del cliente anterior: carpeta/<marca de tiempo>-<sufijo>.<ext>
create function pg_temp.k(carpeta text, n int, que text, ext text) returns text language sql immutable as
$$ select carpeta||'/'||(1755000000000 + n)::text||'-'||que||n||'.'||ext $$;

-- 200 cuentas con perfil y una (201) sin perfil.
insert into auth.users(id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, email_confirmed_at)
select pg_temp.u(n), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
  'artista'||n||'@ensayo.invalid', '{"provider":"email"}', '{}',
  timestamptz '2026-07-01' + n * interval '3 hours', timestamptz '2026-07-01', timestamptz '2026-07-01'
from generate_series(1, 201) n;

insert into public.profiles(id, user_id, display_name, bio, avatar_url, created_at, username, profile_type,
  musician_roles, accent_color, content_version, is_suspended, suspended_reason, suspended_at, theme_config)
select pg_temp.p(n), pg_temp.u(n), 'Artista Ficticio '||n, E'Biografía ficticia.\nSegunda línea con ñ y tildes.',
  case when n <= 150 then pg_temp.url(pg_temp.k('images', n, 'avatar', 'jpg')) end,
  timestamptz '2026-07-01' + n * interval '3 hours', 'artista_'||n, 'artist',
  case n % 3 when 0 then array['musicos'] when 1 then array['productores','mezclas'] else array['compositores'] end,
  (array['rojo','morado','azul','verde'])[1 + n % 4], n % 7,
  n % 50 = 0, case when n % 50 = 0 then 'motivo ficticio' end, case when n % 50 = 0 then timestamptz '2026-08-10' end,
  '{"tema":"oscuro"}'
from generate_series(1, 200) n;

insert into public.profiles(id, owner_user_id, display_name, created_at, username, profile_type, accent_color)
select pg_temp.g(n), pg_temp.u(n), 'Grupo Ficticio '||n, timestamptz '2026-07-20' + n * interval '1 hour',
  'grupo_'||n, 'band', 'azul'
from generate_series(1, 30) n;

insert into public.band_members(band_profile_id, member_user_id, role, status, invited_username)
select pg_temp.g(n), pg_temp.u(n + 30), 'admin', 'accepted', 'artista_'||(n + 30) from generate_series(1, 30) n
union all
select pg_temp.g(n), pg_temp.u(n + 60), 'editor', (array['pending','accepted','declined'])[1 + n % 3], 'artista_'||(n + 60)
from generate_series(1, 30) n;

-- ─── Media histórica ─────────────────────────────────────────────────────
-- 1–150: con fila. Un tercio sin tamaño, como el relleno de 0002.
-- 151–200: contenido con URL pero SIN fila, que es el caso de producción
-- (0 filas en media_assets según docs/migracion-empresa-vibe.md).
insert into public.media_assets(key, owner_user_id, profile_id, folder, content_type, bytes, created_at)
select pg_temp.k(f.carpeta, n, f.que, f.ext), pg_temp.u(n),
  case when n % 2 = 0 then pg_temp.p(n) end, f.carpeta, f.tipo,
  case when n % 3 = 0 then null else 10000 + n end, timestamptz '2026-07-05' + n * interval '1 hour'
from generate_series(1, 150) n
cross join (values ('images','avatar','jpg','image/jpeg'), ('images','foto','webp','image/webp'),
  ('audio','pista','mp3','audio/mpeg')) f(carpeta, que, ext, tipo);
-- Propias y sin referencia: lo que el cliente anterior borra al republicar.
insert into public.media_assets(key, owner_user_id, folder, content_type, bytes)
select pg_temp.k('images', n, 'suelta', 'png'), pg_temp.u(n), 'images', 'image/png', 5000 from generate_series(1, 20) n;
-- Sólo la usa un borrador.
insert into public.media_assets(key, owner_user_id, folder, content_type, bytes)
values (pg_temp.k('images', 1, 'borrador', 'png'), pg_temp.u(1), 'images', 'image/png', 5000);
-- Nombre fuera de la gramática del normalizador.
insert into public.media_assets(key, owner_user_id, folder, content_type, bytes)
values ('images/foto con espacio.jpg', pg_temp.u(1), 'images', 'image/jpeg', 7000);

-- ─── Bloques ─────────────────────────────────────────────────────────────
insert into public.profile_blocks(profile_id, block_type, position_index, content, created_at)
select pg_temp.p(n), 'hero', 0, jsonb_build_object('name', 'Artista Ficticio '||n, 'location', 'Lima',
  'imageUrl', pg_temp.url(pg_temp.k('images', n, 'avatar', 'jpg'))), timestamptz '2026-08-16 12:00+00'
from generate_series(1, 200) n;

insert into public.profile_blocks(profile_id, block_type, position_index, content, created_at)
select pg_temp.p(n), 'tracks', 1, jsonb_build_object('albums', jsonb_build_array(jsonb_build_object(
  'id', 'album-1', 'title', 'Álbum '||n, 'genre', 'Cumbia',
  'coverUrl', pg_temp.url(pg_temp.k('images', n, 'foto', 'webp')),
  'tracks', jsonb_build_array(jsonb_build_object('title', 'Pista '||n,
    'audioUrl', pg_temp.url(pg_temp.k('audio', n, 'pista', 'mp3'))))))), timestamptz '2026-08-16 12:00+00'
from generate_series(1, 200) n;

-- Publicaciones: id normal; un ítem SIN id (n múltiplo de 10); id repetido (múltiplo de 25).
insert into public.profile_blocks(profile_id, block_type, position_index, content, created_at)
select pg_temp.p(n), 'publicaciones', 2, jsonb_build_object('items',
  jsonb_build_array(
    jsonb_build_object('id', 'pub-'||(1755000000000 + n), 'type', 'image', 'caption', 'Foto '||n,
      'url', pg_temp.url(pg_temp.k('images', n, 'foto', 'webp'))),
    jsonb_build_object('id', case when n % 25 = 0 then 'pub-'||(1755000000000 + n) else 'pub-'||(1756000000000 + n) end,
      'type', 'video', 'caption', 'Video '||n, 'url', pg_temp.url(pg_temp.k('video', n, 'clip', 'mp4'))))
  || case when n % 10 = 0 then jsonb_build_array(jsonb_build_object('type', 'image', 'caption', 'sin id',
      'url', pg_temp.url(pg_temp.k('images', n, 'avatar', 'jpg')))) else '[]'::jsonb end),
  timestamptz '2026-08-16 12:00+00' + n * interval '1 minute'
from generate_series(1, 120) n;

insert into public.profile_blocks(profile_id, block_type, position_index, content, is_visible, created_at)
select pg_temp.p(n), 'embeds', 3, '{"items":[{"url":"https://www.tiktok.com/@ficticio/video/1"}]}'::jsonb,
  n % 2 = 0, timestamptz '2026-08-16 12:00+00'
from generate_series(1, 40) n;

-- Variantes de URL: escapada, con barra inversa, imagen incrustada grande y
-- el mismo archivo usado desde el perfil de otra cuenta.
insert into public.profile_blocks(profile_id, block_type, position_index, content, created_at) values
 (pg_temp.p(1), 'legado', 4, jsonb_build_object('a', pg_temp.url('images/foto%20con%20espacio.jpg'),
    'b', 'https://media.ensayo.invalid\images\1755000000001-avatar1.jpg'), timestamptz '2026-08-16 12:00+00'),
 (pg_temp.p(2), 'legado', 4, jsonb_build_object('img', 'data:image/png;base64,'||repeat('QUJD/', 60000)), timestamptz '2026-08-16 12:00+00'),
 (pg_temp.p(3), 'legado', 4, jsonb_build_object('img', pg_temp.url(pg_temp.k('images', 4, 'avatar', 'jpg'))), timestamptz '2026-08-16 12:00+00');

insert into public.profile_blocks(profile_id, block_type, position_index, content, created_at)
select pg_temp.g(n), 'hero', 0, jsonb_build_object('name', 'Grupo Ficticio '||n), timestamptz '2026-08-16 12:00+00'
from generate_series(1, 30) n;

-- ─── Catálogo, feed y heredadas ──────────────────────────────────────────
insert into public.products(id, seller_id, type, title, description, price, currency, stock_quantity, images_urls, category, variants, created_at)
select md5('vibe-ensayo-producto-'||n||'-'||v)::uuid, pg_temp.p(n), 'merch', 'Producto '||n||'-'||v, 'Descripción ficticia',
  25.50 * v, 'PEN', 10, array[pg_temp.url(pg_temp.k('images', n, 'foto', 'webp'))], 'ropa',
  '[{"talla":"M"}]', timestamptz '2026-08-01' + n * interval '1 minute'
from generate_series(1, 100) n, generate_series(1, 2) v;

insert into public.services(profile_id, title, description, price, currency, category, price_unit, modality, features, image_url, created_at)
select pg_temp.p(n), 'Servicio '||n, 'Descripción ficticia', 150 + n, 'PEN', 'clases', 'hora', 'online',
  '["una hora"]', pg_temp.url(pg_temp.k('images', n, 'foto', 'webp')), timestamptz '2026-08-01' + n * interval '1 minute'
from generate_series(1, 110) n;

insert into public.artist(name, username, total_donations) values ('Heredado Ficticio', 'heredado', 0);
insert into public.merch(title, price, artist_id) select 'Merch heredado', 10, id from public.artist;
insert into public.donations(donor_name, amount, artist_id, message) select 'Donante ficticio', 5, id, 'hola' from public.artist;
-- Servicios del prototipo, sin perfil: visibles hoy por la política heredada.
insert into public.services(title, price, artist_id) select 'Servicio heredado '||n, 99, (select id from public.artist) from generate_series(1, 3) n;

insert into public.music_feed(id, profile_id, title, audio_url, cover_image_url, duration_seconds, created_at)
select md5('vibe-ensayo-feed-'||n)::uuid, pg_temp.p(n), 'Pista feed '||n, pg_temp.url(pg_temp.k('audio', n, 'pista', 'mp3')),
  pg_temp.url(pg_temp.k('images', n, 'foto', 'webp')), 180, timestamptz '2026-08-02' + n * interval '1 minute'
from generate_series(1, 120) n;

-- ─── Privado, legal y moderación ─────────────────────────────────────────
insert into public.profile_private(profile_id, draft_content, legal_settings, updated_at)
select pg_temp.p(n),
  case when n <= 40 then jsonb_build_object('blocks', jsonb_build_array(jsonb_build_object('type', 'hero',
    'data', jsonb_build_object('name', 'Borrador '||n, 'imageUrl', case when n = 1
      then pg_temp.url(pg_temp.k('images', 1, 'borrador', 'png')) else '' end))),
    'products', '[]'::jsonb, 'services', '[]'::jsonb) end,
  case when n <= 10 then '{"legalName":"Nombre Ficticio","dni":"00000000"}'::jsonb else '{}'::jsonb end,
  timestamptz '2026-08-15'
from generate_series(1, 200) n;

insert into public.author_certificates(profile_id, song_title, file_hash)
select pg_temp.p(n), 'Pista '||n, encode(sha256(convert_to('ficticio'||n, 'UTF8')), 'hex') from generate_series(1, 20) n;
insert into public.licenses(profile_id, artist_name, artist_legal_name, artist_dni, organizer_name, event_date, songs)
select pg_temp.p(n), 'Artista Ficticio '||n, 'Nombre Ficticio', '00000000', 'Organizador Ficticio', date '2026-09-01', '[{"title":"Pista"}]'
from generate_series(1, 10) n;
insert into public.credit_requests(id, requester_profile_id, requester_credit_id, owner_profile_id, song_title, song_key, role, status, resolved_at)
select md5('vibe-ensayo-credito-'||n)::uuid, pg_temp.p(n), 'credito-'||n, pg_temp.p(n + 1), 'Pista '||(n + 1),
  '1:album-1:0', 'mezclas', (array['pending','accepted','rejected'])[1 + n % 3],
  case when n % 3 <> 0 then timestamptz '2026-08-14' end
from generate_series(1, 30) n;
insert into public.profile_blocks(profile_id, block_type, position_index, content, created_at)
select pg_temp.p(n), 'credits', 5, jsonb_build_object('credits', jsonb_build_array(jsonb_build_object('id', 'credito-'||n,
  'sourceType', 'internal', 'requestId', md5('vibe-ensayo-credito-'||n)::uuid, 'ownerProfileId', pg_temp.p(n + 1),
  'songKey', '1:album-1:0', 'title', 'Pista '||(n + 1), 'role', 'mezclas', 'status', 'pending'))),
  timestamptz '2026-08-16 12:00+00'
from generate_series(1, 30) n;
insert into public.content_reports(reporter_email, reported_profile_id, target_type, reason, details)
select 'titular'||n||'@ensayo.invalid', pg_temp.p(n), 'perfil', 'otro', 'Detalle ficticio del reporte' from generate_series(1, 10) n;
insert into public.user_blocks(blocker_user_id, blocked_profile_id) select pg_temp.u(n), pg_temp.p(n + 5) from generate_series(1, 10) n;
insert into public.audit_log(actor_user_id, action, target_table, target_id)
select pg_temp.u(n), 'accion_ficticia', 'profiles', pg_temp.p(n)::text from generate_series(1, 3) n;
insert into public.rate_limit_windows(bucket, user_id, request_count) select 'upload', pg_temp.u(n), 3 from generate_series(1, 5) n;
update public.profiles set username = 'artista_5_nuevo' where id = pg_temp.p(5);

-- ─── Comentarios y preguntas, con la identidad de cada autor ─────────────
do $$
declare r record; i int := 0;
begin
  for r in select f.id as pista from generate_series(1, 120) n
      join public.music_feed f on f.id = md5('vibe-ensayo-feed-'||n)::uuid
      cross join generate_series(1, 4) v loop
    i := i + 1;
    perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(1 + i % 180), 'role', 'authenticated')::text, true);
    insert into public.feed_comments(id, track_id, user_id, content, created_at)
    values (md5('cp'||i)::uuid, r.pista, pg_temp.u(1 + i % 180), 'Comentario ficticio '||i, timestamptz '2026-08-17' + i * interval '1 minute');
  end loop;
  for r in select b.id as bloque, it.item, n from generate_series(1, 120) n
      join public.profile_blocks b on b.profile_id = pg_temp.p(n) and b.block_type = 'publicaciones'
      cross join lateral jsonb_array_elements(b.content->'items') it(item) order by n, b.id loop
    i := i + 1;
    perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(1 + i % 180), 'role', 'authenticated')::text, true);
    -- Al ítem sin id el cliente anterior le daba su posición en el feed cargado
    -- (5e184a1:lib/feed/publicPosts.ts, `item.id ?? posts.length`).
    insert into public.feed_post_comments(id, post_id, user_id, content, created_at)
    values (md5('cm'||i)::uuid, r.bloque||':'||coalesce(r.item->>'id', (r.n * 2)::text), pg_temp.u(1 + i % 180),
      'Comentario ficticio '||i, timestamptz '2026-08-18' + i * interval '1 minute');
  end loop;
  -- Huérfanos anteriores: su bloque dejó de existir al republicar.
  for i in 1..15 loop
    perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(i), 'role', 'authenticated')::text, true);
    insert into public.feed_post_comments(id, post_id, user_id, content, created_at)
    values (md5('ch'||i)::uuid, (900000000 + i)||':pub-'||(1755000000000 + i), pg_temp.u(i), 'Comentario huérfano '||i, timestamptz '2026-08-10');
    insert into public.profile_questions(id, profile_id, asker_user_id, block_type, block_label, message, status, created_at)
    values (md5('pr'||i)::uuid, pg_temp.p(i + 1), pg_temp.u(i), 'service', 'Servicio', 'Pregunta ficticia '||i,
      case when i % 2 = 0 then 'read' else 'unread' end, timestamptz '2026-08-12' + i * interval '1 hour');
  end loop;
  perform set_config('request.jwt.claims', '', true);
end $$;
commit;
