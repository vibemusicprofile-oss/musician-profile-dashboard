-- El instalador anterior a las migraciones dejó este trigger en algunas bases.
-- Inserta profiles sin username, obligatorio desde 0006. El cliente autenticado
-- crea su propio perfil al confirmar el correo, usando ensureOwnProfile y RLS.
do $$
begin
  if exists (
    select 1 from pg_trigger
    where tgrelid = 'auth.users'::regclass
      and tgname = 'on_auth_user_created'
      and tgfoid = 'public.handle_new_user()'::regprocedure
      and not tgisinternal
  ) then
    drop trigger on_auth_user_created on auth.users;
  end if;
end;
$$;
