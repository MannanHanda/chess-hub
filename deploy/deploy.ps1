# Checks, builds and sends Chess Hub to the server. From the project folder:
#   npm run deploy -- -Server you@your-address.app
# Add -OnlyPack to build the files without sending anything.
param([string]$Server, [string]$Key, [switch]$OnlyPack)
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot)
function Invoke-Step([string]$Name, [scriptblock]$Step) {
  Write-Host "== $Name"
  & $Step
  if ($LASTEXITCODE -ne 0) { throw "$Name failed, so nothing was changed on the server." }
}
if (-not $Server -and -not $OnlyPack) { throw 'Say which server: npm run deploy -- -Server you@your-address.app' }
if (git status --porcelain) { throw 'There are changes you have not committed. Commit them first, so you always know what is live.' }

$out = Join-Path (Get-Location) 'dist'
New-Item -ItemType Directory -Force $out | Out-Null
Invoke-Step 'Running the checks' { npm run check }
Invoke-Step 'Building the pages' { npm run build -w client }
# Only committed files go, so .env and the database can't be sent by accident.
# .npmrc goes too: it stops the server trying to compile better-sqlite3.
Invoke-Step 'Packing the code' { git archive --format=tar -o dist/code.tar HEAD .npmrc server shared client/package.json package.json package-lock.json deploy LICENSE }
Invoke-Step 'Packing the pages' { tar -cf dist/pages.tar -C client/dist . }
if ($OnlyPack) { Write-Host "Packed into $out"; exit 0 }

$ssh = @('-o', 'ConnectTimeout=15'); if ($Key) { $ssh += @('-i', $Key) }
Invoke-Step 'Sending' { ssh @ssh $Server 'rm -rf chess-hub-incoming && mkdir -m 700 chess-hub-incoming' }
Invoke-Step 'Sending' { scp @ssh dist/code.tar dist/pages.tar deploy/install.sh "${Server}:chess-hub-incoming/" }
Invoke-Step 'Installing on the server' { ssh @ssh $Server 'sudo bash chess-hub-incoming/install.sh "$HOME/chess-hub-incoming"' }
