-- Diagnóstico de SOLO LECTURA. Correr después de 0072. No modifica nada.
--
-- Antes de 0072, republicar un perfil dejaba sin destino los comentarios de sus
-- fotos y videos. La clave histórica es `<bloque que ya no existe>:<id del ítem>`:
-- el bloque no se puede recuperar, pero el id del ítem a veces sí identifica una
-- publicación.
--
-- `candidatas` = publicaciones registradas cuyo ítem tiene ese mismo id.
--   1  → atribución POSIBLE. Los ids `pub-<milisegundos>` los genera el editor y
--        no suelen repetirse; los `publicacion-<n>` son por posición y NO
--        identifican a nadie. Revisar cada caso con el autor antes de moverlo.
--   0  → la publicación ya no existe. No reasignar.
--   >1 → ambigua. No reasignar.
--
-- Un id de ítem lo escribe el cliente, así que una coincidencia no es prueba por
-- sí sola. Cualquier reasignación va en una migración nueva, revisada y con
-- respaldo previo, nunca en este archivo. No exportar contenido ni identidades.
begin transaction read only;

with huerfanos as (
  select c.id, c.created_at,
    substring(c.post_id from position(':' in c.post_id) + 1) as item_id
  from public.feed_post_comments c
  where not exists (select 1 from public.profile_posts r where r.post_key = c.post_id)
), evaluados as (
  select h.*,
    (select count(*) from public.profile_posts r where r.item_key = h.item_id) as candidatas,
    h.item_id ~ '^pub-[0-9]{13}$' as id_generado_por_editor
  from huerfanos h
)
select
  case
    when candidatas = 0 then 'sin destino: no reasignar'
    when candidatas > 1 then 'ambiguo: no reasignar'
    when not id_generado_por_editor then 'una candidata, id no distintivo: no reasignar'
    else 'una candidata con id del editor: revisar con el autor'
  end as resultado,
  count(*) as comentarios,
  count(distinct item_id) as publicaciones,
  min(created_at)::date as desde,
  max(created_at)::date as hasta
from evaluados
group by 1
order by 2 desc;

rollback;
