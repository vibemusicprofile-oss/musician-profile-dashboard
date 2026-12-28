begin;

do $$
begin
  -- En Vibe local, Storage está deshabilitado y storage.objects no existe. En
  -- producción sí existe; cuando está presente, instala ambas barreras.
  if pg_catalog.to_regclass('storage.objects') is null then
    return;
  end if;

  execute 'drop policy if exists assets_owner_read on storage.objects';
  execute 'drop policy if exists assets_owner_read_restrictive on storage.objects';
  execute $policy$
    create policy assets_owner_read on storage.objects
      as permissive for select to authenticated
      using (bucket_id = 'assets' and owner_id = (select auth.uid()::text))
  $policy$;
  -- Esta barrera permanece incluso si más adelante aparece otra política
  -- permisiva que intente listar objetos o buckets.
  execute $policy$
    create policy assets_owner_read_restrictive on storage.objects
      as restrictive for select to public
      using (
        bucket_id <> 'assets'
        or (auth.uid() is not null and owner_id = (select auth.uid()::text))
      )
  $policy$;

  if not exists (
    select 1 from pg_catalog.pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'assets_owner_read' and permissive = 'PERMISSIVE'
      and cmd = 'SELECT' and roles @> array['authenticated']::name[]
      and qual like '%bucket_id%' and qual like '%owner_id%'
  ) or not exists (
    select 1 from pg_catalog.pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'assets_owner_read_restrictive' and permissive = 'RESTRICTIVE'
      and cmd = 'SELECT' and roles @> array['public']::name[]
      and qual like '%bucket_id%' and qual like '%owner_id%'
  ) then
    raise exception 'storage_assets_owner_read_policy_missing';
  end if;
end;
$$;

commit;
