param([switch]$SkipHttp)
. (Join-Path $PSScriptRoot 'common.ps1')
try {
  Push-Location $script:RepositoryRoot
  Assert-Prerequisites
  $checkArgs = @('scripts/environment.mjs', '--services', '--migrations')
  if (-not $SkipHttp) { $checkArgs += '--http' }
  Invoke-Checked -Command node -Arguments $checkArgs
  Write-Host '[OK] Environment checks passed. Compile verification: pnpm typecheck; pnpm build.' -ForegroundColor Green
} catch { Write-Host "[FAIL] $($_.Exception.Message)" -ForegroundColor Red; exit 1 }
finally { Pop-Location }
