param([switch]$DryRun)
. (Join-Path $PSScriptRoot 'common.ps1')
try {
  Push-Location $script:RepositoryRoot
  Assert-Prerequisites
  Invoke-Checked -Command node -Arguments @('scripts/environment.mjs', '--config')
  # Check both ports before changing infrastructure or starting any child process.
  $busy = @(Get-NetTCPConnection -LocalPort 3000,4000 -State Listen -ErrorAction SilentlyContinue)
  if ($busy.Count -gt 0) {
    $ports = ($busy | Select-Object -ExpandProperty LocalPort -Unique) -join ', '
    throw "Application port(s) already in use: $ports. Existing processes were left running. Stop the intended APEX server or use pnpm dev:web / pnpm dev:api for the other app."
  }
  if ($DryRun) { Write-Host '[OK] Startup configuration and application ports validated; no services started.'; exit 0 }
  Invoke-Checked -Command pnpm -Arguments @('infra:up')
  Invoke-Checked -Command node -Arguments @('scripts/environment.mjs', '--services', '--migrations')
  Write-Host 'APEX web: http://localhost:3000 | API: http://localhost:4000/api/health' -ForegroundColor Cyan
  Write-Host 'Ctrl+C stops this foreground process group. Infrastructure stays running. No migrations run automatically.'
  Invoke-Checked -Command pnpm -Arguments @('--parallel', '--stream', '--filter', 'web', '--filter', 'api', 'run', 'dev')
} catch { Write-Host "[FAIL] $($_.Exception.Message)" -ForegroundColor Red; exit 1 }
finally { Pop-Location }
