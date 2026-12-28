-- El nombre que ve la gente en el feed es el que el artista escribió en su portada.
--
-- Al crear la cuenta, `display_name` se rellenaba con la parte local del correo y
-- sólo cambiaba desde Configuración: en el feed salía "hyk648gp" en vez del nombre
-- artístico, y de paso se publicaba parte del correo. Al publicar la portada, el
-- nombre automático se reemplaza; uno elegido a mano nunca se toca.
begin;
create function private.is_automatic_name(p_profile public.profiles) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(btrim(p_profile.display_name), '') = ''
    or p_profile.display_name = p_profile.username::text
    or p_profile.display_name = 'Artista nuevo'
    or exists (select 1 from auth.users u where u.id = p_profile.user_id
      and lower(split_part(u.email, '@', 1)) = lower(p_profile.display_name));
$$;

create function private.adopt_artist_name() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_name text := left(btrim(regexp_replace(coalesce(new.content->>'name', ''), '\s+', ' ', 'g')), 80);
begin
  if v_name <> '' then
    update public.profiles p set display_name = v_name
      where p.id = new.profile_id and p.profile_type = 'artist' and p.display_name is distinct from v_name
        and private.is_automatic_name(p);
  end if;
  return null;
end;
$$;
revoke all on function private.is_automatic_name(public.profiles), private.adopt_artist_name() from public, anon, authenticated;
create trigger adopt_artist_name after insert or update of content on public.profile_blocks
  for each row when (new.block_type = 'hero') execute function private.adopt_artist_name();

update public.profiles p set display_name = h.name
from (select distinct on (b.profile_id) b.profile_id,
    left(btrim(regexp_replace(coalesce(b.content->>'name', ''), '\s+', ' ', 'g')), 80) as name
  from public.profile_blocks b where b.block_type = 'hero' order by b.profile_id, b.position_index, b.id) h
where h.profile_id = p.id and p.profile_type = 'artist' and h.name <> '' and private.is_automatic_name(p);
commit;
