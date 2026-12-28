# Copia de seguridad de producción: base completa y archivos de los artistas. SÓLO LECTURA.
#
#   pwsh -File scripts/respaldar-produccion.ps1
#
# Se ejecuta en la PC del titular, desde la carpeta principal del repositorio. Usa la
# credencial de Supabase cifrada para este usuario de Windows
# (.wrangler/supabase-empresa) y la sesión de Wrangler del perfil `vibe`.
# La base se guarda cifrada (DPAPI): sólo este usuario, en esta PC, puede abrirla.
# Los archivos se guardan tal cual y se omiten los ya copiados y sin cambios.
# No sustituye una copia fuera de esta PC. Ver docs/backups.md.
param([string]$Destino)
$ErrorActionPreference = 'Stop'
$raiz = Split-Path (git -C $PSScriptRoot rev-parse --path-format=absolute --git-common-dir) -Parent
$invocar = Join-Path $raiz '.wrangler/supabase-empresa/invocar.ps1'
if (-not (Test-Path $invocar)) { throw 'Falta la credencial de Supabase de Vibe en esta PC.' }
if ((Get-Content (Join-Path $raiz 'supabase/.temp/project-ref') -Raw).Trim() -ne 'yiexwdqgaqoqlfqihsfr') { throw 'El proyecto enlazado no es «Vibe Music».' }
if (-not $Destino) { $Destino = Join-Path $raiz '.wrangler/respaldos' }
$carpeta = Join-Path $Destino (Get-Date -Format 'yyyyMMdd-HHmm')
New-Item -ItemType Directory -Force $carpeta | Out-Null

Push-Location $raiz
try {
  $tamanos = [ordered]@{}
  foreach ($parte in 'schema', 'data', 'roles') {
    $opciones = @('db', 'dump', '--linked')
    if ($parte -eq 'roles') { $opciones += '--role-only' } else { $opciones += @('--schema', 'public,private,auth,storage,supabase_migrations') }
    if ($parte -eq 'data') { $opciones += @('--data-only', '--use-copy') }
    $sql = (& $invocar @opciones 2> (Join-Path $carpeta "$parte.log")) -join "`n"
    if ($LASTEXITCODE -ne 0 -or ($parte -ne 'roles' -and $sql.Length -lt 5000)) { throw "No se pudo copiar $parte. Ver $parte.log" }
    $bytes = [Text.Encoding]::UTF8.GetBytes($sql)
    [IO.File]::WriteAllBytes((Join-Path $carpeta "$parte.sql.dpapi"), [Security.Cryptography.ProtectedData]::Protect($bytes, $null, 'CurrentUser'))
    $tamanos[$parte] = $bytes.Length
  }
  $archivos = & node (Join-Path $PSScriptRoot 'respaldar-archivos.mjs') (Join-Path $Destino 'archivos')
  if ($LASTEXITCODE -ne 0) { throw 'La base se copió; los archivos no.' }
  [ordered]@{ tomado = (Get-Date).ToUniversalTime().ToString('o'); base = $tamanos; archivos = ($archivos | ConvertFrom-Json); restauracionProbada = $false } |
    ConvertTo-Json -Depth 5 | Tee-Object (Join-Path $carpeta 'resumen.json')
} finally { Pop-Location; $sql = $null; if ($bytes) { [Array]::Clear($bytes) } }
