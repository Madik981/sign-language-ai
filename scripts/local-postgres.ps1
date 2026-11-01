$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
# Compatibility entry point: db:local now starts the same Docker database as db:up.
& docker compose --project-directory $projectRoot -f (Join-Path $projectRoot 'docker-compose.yml') up -d --wait db
if ($LASTEXITCODE -ne 0) { throw 'Docker PostgreSQL start failed. Check Docker Desktop and port 5432.' }
Write-Host 'PostgreSQL ready at 127.0.0.1:5432. Database: qolym. Docker volume: qolym_pg'
