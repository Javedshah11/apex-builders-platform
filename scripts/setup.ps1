. (Join-Path $PSScriptRoot 'common.ps1')
try {
  Push-Location $script:RepositoryRoot
  Assert-Prerequisites
  Invoke-Checked -Command pnpm -Arguments @('install', '--frozen-lockfile')
  foreach ($pair in @(@('apps/api/.env.example', 'apps/api/.env'), @('apps/web/.env.example', 'apps/web/.env.local'))) {
    if (-not (Test-Path -LiteralPath $pair[1])) {
      Copy-Item -LiteralPath $pair[0] -Destination $pair[1]
      Write-Host "[OK] Created $($pair[1]) from its local template" -ForegroundColor Green
    } else { Write-Host "[OK] Preserved existing $($pair[1])" -ForegroundColor Green }
  }
  Invoke-Checked -Command node -Arguments @('scripts/environment.mjs', '--config')
  Write-Host 'Starting only APEX PostgreSQL and Redis. Existing volumes are retained.'
  Invoke-Checked -Command pnpm -Arguments @('infra:up')
  Invoke-Checked -Command node -Arguments @('scripts/environment.mjs', '--services')
  Write-Host 'Setup complete. Run pnpm db:status; review and run pnpm db:migrate if pending. Then run pnpm dev.' -ForegroundColor Green
} catch { Write-Host "[FAIL] $($_.Exception.Message)" -ForegroundColor Red; exit 1 }
finally { Pop-Location }
