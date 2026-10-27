$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$pgBin = if ($env:PG_BIN) { $env:PG_BIN } else { 'C:\Program Files\PostgreSQL\17\bin' }
$dataDir = Join-Path $projectRoot '.local\postgres'
if (-not (Test-Path (Join-Path $pgBin 'initdb.exe'))) { throw 'Install PostgreSQL 17, set PG_BIN, or use docker compose up -d.' }
New-Item -ItemType Directory -Force (Join-Path $projectRoot '.local') | Out-Null
if (-not (Test-Path (Join-Path $dataDir 'PG_VERSION'))) {
 $passwordFile = Join-Path $projectRoot '.local\pg-init-password'
 [IO.File]::WriteAllText($passwordFile, 'signa_local')
 try {
  & (Join-Path $pgBin 'initdb.exe') -D $dataDir -U signa --encoding=UTF8 --locale=C --auth=scram-sha-256 --pwfile=$passwordFile
  if ($LASTEXITCODE -ne 0) { throw 'initdb failed' }
 } finally { Remove-Item -LiteralPath $passwordFile -Force }
}
& (Join-Path $pgBin 'pg_ctl.exe') -D $dataDir status 2>$null
if ($LASTEXITCODE -ne 0) {
 $logFile = Join-Path $projectRoot '.local\postgres.log'
 $pgStarter = Start-Process -FilePath (Join-Path $pgBin 'pg_ctl.exe') -ArgumentList "-D `"$dataDir`" -l `"$logFile`" -o `"-p 55432 -h 127.0.0.1`" -w start" -WindowStyle Hidden -PassThru
 $pgStarter.WaitForExit()
 if ($pgStarter.ExitCode -ne 0) { throw 'PostgreSQL start failed; inspect .local/postgres.log' }
}
$env:PGPASSWORD = 'signa_local'
try {
 $exists = & (Join-Path $pgBin 'psql.exe') -h 127.0.0.1 -p 55432 -U signa -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='signa'"
 if ($LASTEXITCODE -ne 0) { throw 'PostgreSQL is not reachable' }
 if ($exists -ne '1') {
  & (Join-Path $pgBin 'createdb.exe') -h 127.0.0.1 -p 55432 -U signa signa
  if ($LASTEXITCODE -ne 0) { throw 'createdb failed' }
 }
} finally { Remove-Item Env:PGPASSWORD }
Write-Host 'PostgreSQL ready at 127.0.0.1:55432. Data: .local/postgres'
