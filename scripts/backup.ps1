<#
.SYNOPSIS
  Respalda la base de Supabase en tres archivos SQL: roles, esquema y datos.

.EXAMPLE
  ./scripts/backup.ps1 -Local
  ./scripts/backup.ps1 -DbUrl $env:SUPABASE_DB_URL -Output D:\respaldos

.NOTES
  Restaurar: ver docs/lanzamiento.md, sección "Respaldo y restauración".
  Storage (fotos, 3MF, time-lapses) no va en el volcado de la base; se copia aparte.
#>
param(
  [string]$DbUrl = $env:SUPABASE_DB_URL,
  [string]$Output = (Join-Path $PSScriptRoot "..\respaldos"),
  [switch]$Local
)

$ErrorActionPreference = "Stop"
$root = Resolve-Path (Join-Path $PSScriptRoot "..")

if (-not $Local -and -not $DbUrl) {
  throw "Falta la conexión. Usa -Local para la base de 'supabase start' o pasa -DbUrl (o define SUPABASE_DB_URL) con la cadena de conexión directa del proyecto."
}

$dockerBin = "C:\Program Files\Docker\Docker\resources\bin"
if ((Test-Path $dockerBin) -and -not ($env:PATH -split ";" -contains $dockerBin)) {
  $env:PATH = "$dockerBin;$env:PATH"
}

$stamp = (Get-Date).ToUniversalTime().ToString("yyyyMMdd-HHmmss") + "Z"
$target = Join-Path $Output $stamp
New-Item -ItemType Directory -Force -Path $target | Out-Null

[string[]]$connection = if ($Local) { "--local" } else { "--db-url", $DbUrl }

Push-Location $root
try {
  Write-Host "Respaldando roles..."
  pnpm exec supabase db dump @connection --role-only -f (Join-Path $target "roles.sql")
  if ($LASTEXITCODE -ne 0) { throw "Falló el volcado de roles." }

  Write-Host "Respaldando esquema..."
  pnpm exec supabase db dump @connection -f (Join-Path $target "schema.sql")
  if ($LASTEXITCODE -ne 0) { throw "Falló el volcado del esquema." }

  Write-Host "Respaldando datos..."
  pnpm exec supabase db dump @connection --data-only --use-copy -f (Join-Path $target "data.sql")
  if ($LASTEXITCODE -ne 0) { throw "Falló el volcado de datos." }
}
finally {
  Pop-Location
}

$files = Get-ChildItem $target
foreach ($file in $files) {
  if ($file.Length -eq 0) { throw "El archivo $($file.Name) quedó vacío. Revisa la conexión y vuelve a correr el respaldo." }
}

Write-Host "Respaldo listo en $target"
$files | Format-Table Name, Length -AutoSize
