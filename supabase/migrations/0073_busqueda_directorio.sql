-- ═══════════════════════════════════════════════════════════════════════════
-- 0073_busqueda_directorio.sql — Filtrar en Postgres ANTES de paginar.
--
-- Los filtros de la portada sólo miraban los perfiles ya descargados: quien
-- buscaba un profesor podía tener que cargar varias páginas para encontrarlo.
-- Además 0069 ordena por cantidad de ofertas, lo que premia el volumen.
--
-- Aquí cada filtro se aplica en la consulta. El orden no depende de cuánto
-- publica cada perfil: primero la relevancia del texto y después un sorteo
-- estable por semilla (la misma semilla da siempre el mismo orden, así que la
-- paginación no repite ni salta perfiles).
--
-- Sólo contenido publicado y con la RLS del visitante. No guarda las búsquedas.
-- Aditiva: 0069 queda para clientes anteriores. Correr DESPUÉS de 0072 y ANTES
-- del cliente nuevo.
-- ═══════════════════════════════════════════════════════════════════════════
begin;

-- Tolerancia a errores de tipeo por distancia de edición. Se descartó pg_trgm
-- con datos: daba 0,40 a cunbia/cumbia (un error real) y 0,57 a
-- violin/violencia (dos palabras distintas); ningún umbral separa esos casos.
create extension if not exists fuzzystrmatch with schema extensions;

create index if not exists services_perfil_idx on public.services (profile_id);
create index if not exists products_vendedor_idx on public.products (seller_id);

-- Minúsculas, sin tildes y con espacios simples. En `public` y no en `private`
-- porque la llaman funciones invoker y anon no tiene acceso a `private`.
create function public.normalizar_busqueda(p_texto text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select btrim(regexp_replace(
    translate(lower(coalesce(p_texto, '')), 'áàäâãéèëêíìïîóòöôõúùüûñç', 'aaaaaeeeeiiiiooooouuuunc'),
    '\s+', ' ', 'g'));
$$;
revoke all on function public.normalizar_busqueda(text) from public, anon, authenticated;
grant execute on function public.normalizar_busqueda(text) to anon, authenticated;


-- ─── 1) Directorio de músicos y servicios ────────────────────────────────

create function public.buscar_directorio(
  p_semilla text,
  p_texto text default null,
  p_rol text default null,
  p_ciudad text default null,
  p_genero text default null,
  p_categoria text default null,
  p_modalidad text default null,
  p_limite integer default 24,
  p_despues_puntaje integer default null,
  p_despues_orden text default null
)
returns table (
  profile_id uuid, username text, display_name text, profile_type text,
  musician_roles jsonb, tagline text, ubicacion text, imagen text,
  generos jsonb, categorias text[], modalidades text[], puntaje integer, orden text
)
language sql stable security invoker set search_path = '' as $$
  with consulta as materialized (
    select public.normalizar_busqueda(left(p_ciudad, 80)) as ciudad,
      public.normalizar_busqueda(left(p_genero, 60)) as genero,
      -- Hasta 8 palabras con significado. Las de enlace ("busco un… de… en…")
      -- están en casi cualquier frase y no distinguen a nadie.
      coalesce((select array_agg(distinct w.palabra) from (
        select s.palabra
        from regexp_split_to_table(public.normalizar_busqueda(left(p_texto, 120)), '[^a-z0-9&]+')
          with ordinality as s(palabra, pos)
        where char_length(s.palabra) >= 2 and s.palabra <> all (array[
          'al','alguien','alguna','algun','and','busco','buscar','clase','con','de','del','el','en','es',
          'for','hacer','in','la','las','los','me','mi','musica','necesito','para','por','que','quiero',
          'se','su','the','trabaja','trabaje','un','una','uno','unos','unas','y'])
        order by s.pos limit 8
      ) w), '{}'::text[]) as palabras,
      -- Si la frase traía sólo palabras de enlace, sí hubo búsqueda.
      public.normalizar_busqueda(left(p_texto, 120)) as texto
  ), candidatos as materialized (
    select pr.id, pr.username::text as username, pr.display_name, pr.profile_type,
      to_jsonb(pr.musician_roles) as musician_roles,
      hero.content as hero, coalesce(legado.generos, '[]'::jsonb) as generos,
      serv.categorias, serv.modalidades, serv.titulos, serv.descripciones,
      public.normalizar_busqueda(pr.display_name || ' ' || pr.username::text) as nombre
    from public.profiles pr
    cross join consulta q
    left join lateral (
      select b.content from public.profile_blocks b
      where b.profile_id = pr.id and b.block_type = 'hero' and b.is_visible is true
      order by b.position_index, b.id limit 1
    ) hero on true
    left join lateral (
      select jsonb_agg(distinct g.genero) as generos
      from public.profile_blocks b
      cross join lateral jsonb_array_elements_text(case
        when jsonb_typeof(b.content->'genres') = 'array' then b.content->'genres'
        else '[]'::jsonb end) as g(genero)
      where b.profile_id = pr.id and b.block_type = 'legado' and b.is_visible is true
        and btrim(g.genero) <> ''
    ) legado on true
    left join lateral (
      select array_agg(distinct s.category order by s.category) as categorias,
        array_agg(distinct s.modality order by s.modality) as modalidades,
        string_agg(left(s.title, 120), ' ') as titulos,
        string_agg(left(s.description, 1000), ' ') as descripciones
      from public.services s
      where s.profile_id = pr.id and coalesce(s.is_active, true)
    ) serv on true
    where not coalesce(pr.is_suspended, false)
      and pr.username is not null
      and exists (select 1 from public.profile_blocks b where b.profile_id = pr.id and b.is_visible is true)
      and (nullif(p_rol, '') is null
        or (p_rol = 'grupos' and pr.profile_type = 'band')
        or p_rol = any (pr.musician_roles))
      and (q.ciudad = '' or strpos(public.normalizar_busqueda(hero.content->>'location'), q.ciudad) > 0)
      and (q.genero = '' or exists (
        select 1 from jsonb_array_elements_text(coalesce(legado.generos, '[]'::jsonb)) g(genero)
        where strpos(public.normalizar_busqueda(g.genero), q.genero) > 0))
      -- Rubro y modalidad tienen que coincidir en el MISMO servicio: un perfil
      -- con clases presenciales y mezclas online no ofrece clases online.
      and ((nullif(p_categoria, '') is null and nullif(p_modalidad, '') is null) or exists (
        select 1 from public.services s
        where s.profile_id = pr.id and coalesce(s.is_active, true)
          and (nullif(p_categoria, '') is null or s.category = p_categoria)
          and (nullif(p_modalidad, '') is null or s.modality in (p_modalidad, 'ambas'))))
  ), documentos as materialized (
    -- MATERIALIZED no es decorativo: sin él Postgres recalcula estos textos por
    -- cada palabra buscada y la consulta supera los 3 s que tiene anon.
    -- Y sólo se arman si hay texto que buscar: explorar por filtros no los usa.
    select c.*, case when q.texto = '' then '' else
      public.normalizar_busqueda(concat_ws(' ', c.hero->>'tagline', c.descripciones)) end as prosa,
      -- Campos cortos: los únicos donde se toleran errores de tipeo. Comparar
      -- también contra descripciones largas costaría más y acertaría menos.
      case when q.texto = '' then '' else public.normalizar_busqueda(concat_ws(' ',
      c.nombre, c.hero->>'location', c.generos::text, c.titulos,
      c.musician_roles::text, c.categorias::text,
      -- Palabras con las que la gente busca lo que el perfil guarda como id.
      case when c.profile_type = 'band' then 'grupo banda' end,
      case when c.musician_roles ? 'musicos' then 'interprete cantante instrumentista' end,
      case when c.musician_roles ? 'productores' then 'productor beatmaker' end,
      case when 'clases' = any (c.categorias) then 'clases profesor profesora maestro maestra mentoria ensenanza' end,
      case when 'produccion' = any (c.categorias) then 'productor productora' end,
      case when 'shows' = any (c.categorias) then 'concierto evento contratar' end,
      case when c.modalidades && array['online', 'ambas'] then 'online remoto virtual distancia' end,
      case when c.modalidades && array['presencial', 'ambas'] then 'presencial' end
    )) end as vocabulario
    from candidatos c cross join consulta q
  ), vocabulario as materialized (
    select distinct t.termino from documentos d
    cross join lateral regexp_split_to_table(d.vocabulario, '[^a-z0-9&]+') as t(termino)
    where char_length(t.termino) between 3 and 60
      and exists (select 1 from consulta q where cardinality(q.palabras) > 0)
  ), palabras as materialized (
    -- Los términos parecidos se buscan UNA vez por palabra sobre el vocabulario
    -- sin repetir, no perfil por perfil.
    select w.palabra, (
      select array_agg(v.termino) from vocabulario v
      where char_length(w.palabra) >= 4
        and abs(char_length(v.termino) - char_length(w.palabra)) <= e.margen
        and extensions.levenshtein_less_equal(w.palabra, v.termino, e.margen) <= e.margen
    ) as parecidos
    from consulta q
    cross join lateral unnest(q.palabras) as w(palabra)
    cross join lateral (select case when char_length(w.palabra) >= 8 then 2 else 1 end as margen) e
  ), puntuados as (
    select d.*, cardinality(q.palabras) as pedidas, q.texto,
      coalesce(p.encontradas, 0) as encontradas, coalesce(p.suma, 0) as suma
    from documentos d
    cross join consulta q
    left join lateral (
      select count(*) filter (where v.valor > 0) as encontradas, sum(v.valor) as suma
      from palabras w
      cross join lateral (select case
        -- Dos letras ("dj") sólo como palabra entera: "or" está en "productor".
        when char_length(w.palabra) = 2 then case
          when (d.vocabulario || ' ' || d.prosa) ~ ('\m' || w.palabra || '\M') then 2 else 0 end
        when strpos(d.nombre, w.palabra) > 0 then 3
        when strpos(d.vocabulario, w.palabra) > 0 or strpos(d.prosa, w.palabra) > 0 then 2
        when w.parecidos is not null
          and w.parecidos && regexp_split_to_array(d.vocabulario, '[^a-z0-9&]+') then 1
        else 0 end as valor) v
    ) p on true
  ), resultado as (
    select s.*, case when s.pedidas = 0 then 0
        else (s.suma * 1000 / (s.pedidas * 3))::integer end as puntaje,
      md5(s.id::text || ':' || left(coalesce(p_semilla, ''), 32)) as orden
    from puntuados s
    -- Con una o dos palabras deben coincidir todas. Una frase más larga admite
    -- alguna que no esté en el perfil.
    where (s.texto = '' or s.pedidas > 0)
      and s.encontradas >= case when s.pedidas <= 2 then s.pedidas
        else ceil(s.pedidas * 0.6)::integer end
  )
  select r.id, r.username, r.display_name, r.profile_type, r.musician_roles,
    nullif(btrim(r.hero->>'tagline'), ''), nullif(btrim(r.hero->>'location'), ''),
    coalesce(nullif(r.hero->>'image', ''), nullif(r.hero->>'avatarUrl', ''), nullif(r.hero->>'coverUrl', '')),
    r.generos, coalesce(r.categorias, '{}'), coalesce(r.modalidades, '{}'), r.puntaje, r.orden
  from resultado r
  where (p_despues_puntaje is null and p_despues_orden is null)
    or r.puntaje < p_despues_puntaje
    or (r.puntaje = p_despues_puntaje and r.orden > p_despues_orden)
  order by r.puntaje desc, r.orden asc
  limit least(greatest(coalesce(p_limite, 24), 1), 60);
$$;
revoke all on function public.buscar_directorio(text,text,text,text,text,text,text,integer,integer,text) from public, anon, authenticated;
grant execute on function public.buscar_directorio(text,text,text,text,text,text,text,integer,integer,text) to anon, authenticated;
comment on function public.buscar_directorio(text,text,text,text,text,text,text,integer,integer,text) is
  'Directorio público: filtros antes de paginar, relevancia y sorteo estable por semilla. RLS invoker, excluye suspendidos y perfiles sin publicar, máximo60.';


-- ─── 2) Secciones Servicios y Productos, filtradas por rubro ─────────────

create function public.descubrimiento_perfiles_filtrado(
  p_tipo text,
  p_semilla text,
  p_categoria text default null,
  p_limite integer default 60,
  p_despues_orden text default null
)
returns table (
  profile_id uuid, username text, display_name text, profile_type text,
  musician_roles jsonb, categorias text[], total bigint, orden text
)
language sql stable security invoker set search_path = '' as $$
  with items as (
    select p.seller_id as profile_id, p.category from public.products p
    where p_tipo = 'productos' and coalesce(p.is_active, true)
    union all
    select s.profile_id, s.category from public.services s
    where p_tipo = 'servicios' and coalesce(s.is_active, true)
  ), resumen as (
    select i.profile_id, array_remove(array_agg(distinct i.category), null) as categorias, count(*) as total
    from items i group by i.profile_id
    having nullif(p_categoria, '') is null or bool_or(i.category = p_categoria)
  ), sorteo as (
    select pr.id, pr.username::text as username, pr.display_name, pr.profile_type,
      to_jsonb(pr.musician_roles) as musician_roles, r.categorias, r.total,
      md5(pr.id::text || ':' || left(coalesce(p_semilla, ''), 32)) as orden
    from resumen r join public.profiles pr on pr.id = r.profile_id
    where not coalesce(pr.is_suspended, false) and pr.username is not null
  )
  select s.* from sorteo s
  where p_despues_orden is null or s.orden > p_despues_orden
  order by s.orden
  limit least(greatest(coalesce(p_limite, 60), 1), 100);
$$;
revoke all on function public.descubrimiento_perfiles_filtrado(text,text,text,integer,text) from public, anon, authenticated;
grant execute on function public.descubrimiento_perfiles_filtrado(text,text,text,integer,text) to anon, authenticated;
comment on function public.descubrimiento_perfiles_filtrado(text,text,text,integer,text) is
  'Servicios o productos por rubro, filtrado antes de paginar. El orden no depende del número de ofertas. RLS invoker, máximo100.';

notify pgrst, 'reload schema';
commit;
