param(
  [ValidateSet('dev', 'docker')]
  [string]$Mode = 'docker',
  [switch]$NoBrowser
)

$ErrorActionPreference = 'Stop'
$RepoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $RepoRoot

function New-RandomHex {
  param([int]$ByteCount = 24)
  $bytes = New-Object byte[] $ByteCount
  [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  return ([System.BitConverter]::ToString($bytes) -replace '-', '').ToLowerInvariant()
}

function Initialize-EnvFiles {
  $rootEnv = Join-Path $RepoRoot '.env'
  $apiEnv = Join-Path $RepoRoot 'apps/api/.env'
  $exampleEnv = Join-Path $RepoRoot '.env.example'

  if (-not (Test-Path $rootEnv)) {
    if (-not (Test-Path $exampleEnv)) {
      throw 'Missing .env.example template at repository root.'
    }

    $jwtAccess = New-RandomHex -ByteCount 24
    $jwtRefresh = New-RandomHex -ByteCount 24
    $cookieSecret = New-RandomHex -ByteCount 24
    $bootstrapPass = "JobTrack!$(New-RandomHex -ByteCount 6)"

    $content = Get-Content -Path $exampleEnv -Raw
    $content = $content -replace 'JWT_ACCESS_SECRET=.*', "JWT_ACCESS_SECRET=$jwtAccess"
    $content = $content -replace 'JWT_REFRESH_SECRET=.*', "JWT_REFRESH_SECRET=$jwtRefresh"
    $content = $content -replace 'COOKIE_SECRET=.*', "COOKIE_SECRET=$cookieSecret"
    $content = $content -replace 'BOOTSTRAP_ADMIN_EMAIL=.*', 'BOOTSTRAP_ADMIN_EMAIL=admin@jobtrack.app'
    $content = $content -replace 'BOOTSTRAP_ADMIN_PASSWORD=.*', "BOOTSTRAP_ADMIN_PASSWORD=$bootstrapPass"

    if ($Mode -eq 'docker') {
      $content = $content -replace 'APP_URL=.*', 'APP_URL=http://localhost:8080'
      $content = $content -replace 'CORS_ORIGINS=.*', 'CORS_ORIGINS=http://localhost:8080,http://localhost:5173'
    }

    [System.IO.File]::WriteAllText($rootEnv, $content, (New-Object System.Text.UTF8Encoding $false))
    Write-Host '[setup] Created .env from .env.example with generated secrets.'
  }

  if (-not (Test-Path $apiEnv)) {
    Copy-Item -Path $rootEnv -Destination $apiEnv -Force
    Write-Host '[setup] Synced apps/api/.env from .env.'
  }
}

function Load-DotEnv {
  param([string]$Path)
  $vars = @{}
  foreach ($line in Get-Content -Path $Path) {
    $trimmed = $line.Trim()
    if (-not $trimmed -or $trimmed.StartsWith('#')) { continue }
    $idx = $trimmed.IndexOf('=')
    if ($idx -lt 1) { continue }
    $key = $trimmed.Substring(0, $idx).Trim()
    $val = $trimmed.Substring($idx + 1).Trim()
    $vars[$key] = $val
    [Environment]::SetEnvironmentVariable($key, $val, 'Process')
  }
  return $vars
}

function Test-DockerDaemon {
  cmd /c "docker info >nul 2>&1"
  return ($LASTEXITCODE -eq 0)
}

function Ensure-DockerReady {
  if (Test-DockerDaemon) { return }

  $dockerExe = 'C:\Program Files\Docker\Docker\Docker Desktop.exe'
  if (-not (Test-Path $dockerExe)) {
    throw 'Docker daemon is not running and Docker Desktop.exe was not found.'
  }

  Write-Host '[docker] Starting Docker Desktop...'
  Start-Process $dockerExe | Out-Null

  for ($i = 0; $i -lt 45; $i++) {
    Start-Sleep -Seconds 2
    if (Test-DockerDaemon) {
      Write-Host '[docker] Docker daemon is ready.'
      return
    }
  }

  throw 'Timed out waiting for Docker Desktop daemon to become ready.'
}

function Wait-HttpOk {
  param([string]$Url, [int]$MaxAttempts = 45)
  for ($i = 0; $i -lt $MaxAttempts; $i++) {
    try {
      $res = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 2
      if ($res.StatusCode -ge 200 -and $res.StatusCode -lt 400) {
        return $true
      }
    } catch {
      Start-Sleep -Seconds 2
    }
  }
  return $false
}

Initialize-EnvFiles
$envMap = Load-DotEnv -Path (Join-Path $RepoRoot '.env')
Ensure-DockerReady

if (-not (Test-Path (Join-Path $RepoRoot 'node_modules'))) {
  Write-Host '[deps] Installing workspace dependencies...'
  pnpm install
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

Write-Host '[infra] Starting PostgreSQL and Redis containers...'
docker compose -f infra/docker-compose.yml up -d --wait
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host '[db] Generating Prisma client and applying schema...'
pnpm db:generate
if ($LASTEXITCODE -ne 0) {
  Start-Sleep -Seconds 2
  pnpm db:generate
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

$migrationsDir = Join-Path $RepoRoot 'apps/api/prisma/migrations'
if (Test-Path $migrationsDir) {
  pnpm --filter @jobtrack/api exec prisma migrate deploy
} else {
  pnpm --filter @jobtrack/api exec prisma db push
}
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host '[db] Seeding owner account and defaults...'
pnpm db:seed
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

if ($Mode -eq 'docker') {
  if ($envMap['DATABASE_URL'] -and ($envMap['DATABASE_URL'] -notmatch '@localhost:5432')) {
    $env:DOCKER_DATABASE_URL = $envMap['DATABASE_URL']
    $env:DOCKER_DIRECT_URL = $envMap['DIRECT_URL']
  }
  if ($envMap['REDIS_URL'] -and ($envMap['REDIS_URL'] -notmatch '//localhost:6379')) {
    $env:DOCKER_REDIS_URL = $envMap['REDIS_URL']
  }

  Write-Host '[docker] Building and starting api, worker, and web containers...'
  docker compose -f infra/docker-compose.yml --profile app up -d --build
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

  $null = Wait-HttpOk -Url 'http://localhost:3001/api/v1/health'
  $null = Wait-HttpOk -Url 'http://localhost:8080'
  $targetUrl = 'http://localhost:8080'
} else {
  Write-Host '[dev] Starting API, Worker, and Web dev servers in separate windows...'
  Start-Process powershell -ArgumentList '-NoExit', '-Command', "Set-Location '$RepoRoot'; pnpm dev:api"
  Start-Process powershell -ArgumentList '-NoExit', '-Command', "Set-Location '$RepoRoot'; pnpm dev:worker"
  Start-Process powershell -ArgumentList '-NoExit', '-Command', "Set-Location '$RepoRoot'; pnpm dev:web"

  $null = Wait-HttpOk -Url 'http://localhost:3001/api/v1/health'
  $null = Wait-HttpOk -Url 'http://localhost:5173'
  $targetUrl = 'http://localhost:5173'
}

Write-Host "[ready] JobTrack is running at $targetUrl (API health: http://localhost:3001/api/v1/health)"
Write-Host "[auth] Sign in using BOOTSTRAP_ADMIN_EMAIL / BOOTSTRAP_ADMIN_PASSWORD configured in .env ($($envMap['BOOTSTRAP_ADMIN_EMAIL']))"

if (-not $NoBrowser) {
  Start-Process $targetUrl | Out-Null
}
