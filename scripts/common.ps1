$ErrorActionPreference = 'Stop'
$script:RepositoryRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))

function Invoke-Checked {
  param([string]$Command, [string[]]$Arguments)
  & $Command @Arguments
  if ($LASTEXITCODE -ne 0) { throw "$Command failed with exit code $LASTEXITCODE" }
}

function Assert-Prerequisites {
  foreach ($name in @('node', 'pnpm', 'git', 'docker')) {
    if (-not (Get-Command $name -ErrorAction SilentlyContinue)) { throw "Missing prerequisite: $name" }
  }
  $nodeVersion = (& node --version).Trim()
  $pnpmVersion = (& pnpm --version).Trim()
  if ($nodeVersion -notmatch '^v24\.') { throw "Node.js 24 is required (found $nodeVersion)" }
  if ($pnpmVersion -notmatch '^11\.') { throw "pnpm 11 is required (found $pnpmVersion)" }
  foreach ($path in @('package.json', 'pnpm-workspace.yaml', 'pnpm-lock.yaml', 'apps/web/package.json', 'apps/api/package.json', 'infra/compose.yml')) {
    if (-not (Test-Path -LiteralPath (Join-Path $script:RepositoryRoot $path))) { throw "Missing repository file: $path" }
  }
  Write-Host "[OK] Node $nodeVersion / pnpm $pnpmVersion / Git / Docker CLI" -ForegroundColor Green
  Invoke-Checked -Command docker -Arguments @('compose', 'version', '--short')
  Invoke-Checked -Command docker -Arguments @('info', '--format', '{{.OSType}}')
}
