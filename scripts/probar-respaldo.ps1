# Demuestra que un respaldo sirve: lo restaura en un Supabase local aislado, cuenta lo
# recuperado y destruye el contenedor. Nunca toca producción ni otros proyectos locales.
#
#   pwsh -File scripts/probar-respaldo.ps1 -Carpeta .wrangler/respaldos/<fecha>
#
# Requiere Docker Desktop. El contenedor contiene datos reales mientras dura la prueba.
param([Parameter(Mandatory)][string]$Carpeta)
$ErrorActionPreference = 'Stop'
$raiz = Split-Path $PSScriptRoot -Parent
$Carpeta = (Resolve-Path $Carpeta).Path
$id = 'vibe-prueba-respaldo'; $base = "supabase_db_$id"; $red = "$id-net"
$trabajo = Join-Path ([IO.Path]::GetTempPath()) "$id-$PID"
$cli = Join-Path $raiz 'node_modules/supabase/dist/supabase.js'
function Leer($parte) {
  [Text.Encoding]::UTF8.GetString([Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes((Join-Path $Carpeta "$parte.sql.dpapi")), $null, 'CurrentUser'))
}
function Consultar([string]$sql) {
  $salida = $sql | docker exec -i $base psql -X -U supabase_admin -d postgres -v ON_ERROR_STOP=1 -v VERBOSITY=terse -Atq 2>&1
  # Sólo la primera línea del error: el detalle podría citar datos personales.
  if ($LASTEXITCODE -ne 0) { throw ('Restauración fallida: ' + (($salida | Where-Object { "$_" -match 'ERROR' } | Select-Object -First 1) -replace '(DETAIL|CONTEXT).*', '')) }
  $salida
}
if (docker ps -aq --filter "name=^$base$") { throw "Ya existe $base. Revísalo antes de repetir la prueba." }
$OutputEncoding = [Text.UTF8Encoding]::new($false)
try {
  New-Item -ItemType Directory -Force "$trabajo/supabase" | Out-Null
  (Get-Content "$raiz/supabase/config.toml" -Raw) -replace '(?m)^project_id = .*', "project_id = `"$id`"" -replace '= 5442(\d)', '= 5492$1' |
    Set-Content "$trabajo/supabase/config.toml"
  Copy-Item "$raiz/supabase/templates" "$trabajo/supabase/templates" -Recurse
  docker network create --subnet 10.213.92.0/24 $red | Out-Null
  node $cli start --workdir $trabajo --network-id $red -x studio,realtime,imgproxy,edge-runtime,logflare,vector,postgres-meta,supavisor,mailpit,gotrue,postgrest,kong,storage-api *> "$trabajo/inicio.log"
  if ($LASTEXITCODE -ne 0) { throw "No arrancó el contenedor de prueba: $trabajo/inicio.log" }
  # La nube de Supabase anota versiones internas de columna que otro Postgres rechaza.
  # No llevan datos: se omiten sólo esas líneas exactas.
  $esquema = (Leer 'schema') -replace '(?m)^ALTER TABLE ONLY \S+ ALTER COLUMN \S+ SET \(pg_attver=\d+\);\r?$', ''
  $null = Consultar (@("set log_min_error_statement='panic'; begin;", 'create extension if not exists citext with schema extensions;',
      'drop schema if exists auth, storage, supabase_migrations, private cascade;', (Leer 'roles'), $esquema,
      'set local session_replication_role=replica;', (Leer 'data'), 'set local session_replication_role=origin; commit;') -join "`n")
  $conteos = Consultar @"
select json_build_object('migracion',(select max(version) from supabase_migrations.schema_migrations),'cuentas',(select count(*) from auth.users),
 'perfiles',(select count(*) from public.profiles),'bloques',(select count(*) from public.profile_blocks),'canciones',(select count(*) from public.music_feed),
 'archivos',(select count(*) from public.media_assets),'evidencias',(select count(*) from private.evidence_ledger))
"@
  $conteos
  $resumen = Join-Path $Carpeta 'resumen.json'
  if (Test-Path $resumen) {
    $r = Get-Content $resumen -Raw | ConvertFrom-Json; $r.restauracionProbada = (Get-Date).ToUniversalTime().ToString('o'); $r | ConvertTo-Json -Depth 5 | Set-Content $resumen
  }
} finally {
  node $cli stop --workdir $trabajo --no-backup *> $null
  docker network rm $red *> $null
  if (Test-Path $trabajo) { Remove-Item $trabajo -Recurse -Force }
}
