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

function Test-PostgresHostReachable {
  param([string]$DatabaseUrl)
  if (-not ($DatabaseUrl -match '@(localhost|127\.0\.0\.1):(\d+)')) {
    return $true
  }
  $port = [int]$Matches[2]
  try {
    $client = New-Object System.Net.Sockets.TcpClient
    $async = $client.BeginConnect('127.0.0.1', $port, $null, $null)
    if (-not $async.AsyncWaitHandle.WaitOne(2000, $false)) {
      $client.Close()
      return $false
    }
    $client.EndConnect($async)
    $stream = $client.GetStream()
    $stream.ReadTimeout = 2000
    # PostgreSQL SSLRequest packet catches half-open Windows Docker loopback relays immediately.
    $sslReq = [byte[]](0, 0, 0, 8, 4, 210, 22, 47)
    $stream.Write($sslReq, 0, $sslReq.Length)
    $resp = $stream.ReadByte()
    $client.Close()
    return ($resp -eq [int][char]'N' -or $resp -eq [int][char]'S')
  } catch {
    return $false
  }
}

function Ensure-LocalInfraReady {
  param([string]$DatabaseUrl)
  Write-Host '[infra] Starting PostgreSQL and Redis containers...'
  docker compose -f infra/docker-compose.yml up -d --wait postgres redis
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

  if (-not (Test-PostgresHostReachable -DatabaseUrl $DatabaseUrl)) {
    Write-Host '[infra] Detected stale Docker loopback forward on port 5432; recreating postgres and redis...'
    docker compose -f infra/docker-compose.yml up -d --force-recreate --wait postgres redis
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  }
}

function Wait-HttpOk {
  param([string]$Url, [int]$MaxAttempts = 45)
  $probeUrl = $Url -replace '://localhost(?=[:/]|$)', '://127.0.0.1'
  for ($i = 0; $i -lt $MaxAttempts; $i++) {
    $response = $null
    try {
      $request = [System.Net.HttpWebRequest]::Create($probeUrl)
      $request.Method = 'GET'
      $request.Proxy = $null
      $request.Timeout = 2000
      $request.ReadWriteTimeout = 2000
      $request.KeepAlive = $false
      $response = $request.GetResponse()
      $statusCode = [int]$response.StatusCode
      if ($statusCode -ge 200 -and $statusCode -lt 400) {
        return $true
      }
    } catch {
      Start-Sleep -Seconds 2
    } finally {
      if ($response) {
        $response.Dispose()
      }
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

Ensure-LocalInfraReady -DatabaseUrl ([string]$envMap['DATABASE_URL'])

$apiDir = Join-Path $RepoRoot 'apps/api'
$prismaBin = Join-Path $apiDir 'node_modules/.bin/prisma.cmd'
$tsxBin = Join-Path $apiDir 'node_modules/.bin/tsx.cmd'
$schemaFile = Join-Path $apiDir 'prisma/schema.prisma'
$generatedClient = (& node -e "try{console.log(require.resolve('.prisma/client/index.d.ts',{paths:[process.argv[1]]}))}catch{}" $apiDir 2>$null)

Write-Host '[db] Syncing Prisma client, schema, and owner seed...'
Push-Location $apiDir
try {
  $needsGenerate = (-not $generatedClient) -or (-not (Test-Path $generatedClient)) -or ((Get-Item $schemaFile).LastWriteTimeUtc -gt (Get-Item $generatedClient).LastWriteTimeUtc)
  if ($needsGenerate) {
    & $prismaBin generate
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  }

  $migrationsDir = Join-Path $apiDir 'prisma/migrations'
  if (Test-Path $migrationsDir) {
    & $prismaBin migrate deploy
  } else {
    & $prismaBin db push --skip-generate
  }
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

  & $tsxBin 'prisma/seed.ts'
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
} finally {
  Pop-Location
}

if ($Mode -eq 'docker') {
  if ($envMap['DATABASE_URL'] -and ($envMap['DATABASE_URL'] -notmatch '@localhost:5432')) {
    $env:DOCKER_DATABASE_URL = $envMap['DATABASE_URL']
    $env:DOCKER_DIRECT_URL = $envMap['DIRECT_URL']
  }
  if ($envMap['REDIS_URL'] -and ($envMap['REDIS_URL'] -notmatch '//localhost:6379')) {
    $env:DOCKER_REDIS_URL = $envMap['REDIS_URL']
  }

  Write-Host '[docker] Building and starting api, worker, and web containers...'
  docker compose -f infra/docker-compose.yml --profile app up -d --build --no-deps --force-recreate api worker web
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

  $apiOk = Wait-HttpOk -Url 'http://localhost:8080/api/v1/health'
  $webOk = Wait-HttpOk -Url 'http://localhost:8080'
  if (-not ($apiOk -and $webOk)) {
    throw 'Containers started, but http://localhost:8080/api/v1/health did not become ready in time.'
  }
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

Write-Host "[ready] ApplyTrail is running at $targetUrl (API health: $targetUrl/api/v1/health)"
Write-Host "[auth] Sign in using BOOTSTRAP_ADMIN_EMAIL / BOOTSTRAP_ADMIN_PASSWORD configured in .env ($($envMap['BOOTSTRAP_ADMIN_EMAIL']))"

if (-not $NoBrowser) {
  Start-Process $targetUrl | Out-Null
}
