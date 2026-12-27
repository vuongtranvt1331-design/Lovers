# Run from this project's checkout on the machine holding the original VAPID key.
# Uses Wrangler OAuth. Never copies a private key or device subscription to Pages.
[CmdletBinding()]
param([switch]$DryRun)
$ErrorActionPreference = 'Stop'
$env:WRANGLER_HIDE_BANNER = 'true'
$env:WRANGLER_SEND_METRICS = 'false'
$env:NO_COLOR = '1'
function Invoke-PocketWrangler {
    & npm.cmd exec --yes --package=wrangler@4.177.0 -- wrangler @args
    if ($LASTEXITCODE) { throw 'Wrangler failed. Check Cloudflare access and retry.' }
}
Push-Location (Split-Path -Parent $PSScriptRoot)
try {
    $config = Get-Content -Raw -LiteralPath 'worker/wrangler.jsonc' | ConvertFrom-Json
    $database = $config.d1_databases[0]
    $key = 'worker/.secrets/vapid.json'
    if (!(Test-Path -LiteralPath 'worker/node_modules/@block65/webcrypto-web-push')) {
        npm ci --prefix worker --ignore-scripts --no-fund --no-audit
        if ($LASTEXITCODE) { throw 'Worker dependency installation failed.' }
    }
    if ($DryRun) {
        Invoke-PocketWrangler deploy --dry-run --config worker/wrangler.jsonc --no-autoconfig
        return
    }
    if (!(Test-Path -LiteralPath $key)) { throw 'Original VAPID key missing. Do not rotate keys for an existing installation.' }
    $pub = (Get-Content -Raw -LiteralPath 'worker/.secrets/public.txt').Trim()
    if ($pub -ne $config.vars.VAPID_PUBLIC_KEY) { throw 'Wrong VAPID key for this project.' }
    $client = Get-Content -Raw -LiteralPath 'game/pushConfig.js'
    if (!$client.Contains($pub)) { throw 'Mismatched client key.' }
    $dbList = @(Invoke-PocketWrangler d1 list --json) -join [Environment]::NewLine
    $db = ($dbList | ConvertFrom-Json) | Where-Object { $_.name -eq $database.database_name }
    if (!$db) {
        if ($database.database_id -ne [guid]::Empty.ToString()) { throw 'Configured D1 not found. Check the active account.' }
        Invoke-PocketWrangler d1 create $database.database_name
        $dbList = @(Invoke-PocketWrangler d1 list --json) -join [Environment]::NewLine
        $db = ($dbList | ConvertFrom-Json) | Where-Object { $_.name -eq $database.database_name }
    }
    if (!$db.uuid -or $db.uuid -notmatch '^[0-9a-f-]{36}$') { throw 'D1 lookup failed.' }
    if ($database.database_id -ne [guid]::Empty.ToString() -and $database.database_id -ne $db.uuid) {
        throw 'D1 belongs to another installation.'
    }
    $json = Get-Content -Raw -LiteralPath worker/wrangler.jsonc
    [IO.File]::WriteAllText((Resolve-Path worker/wrangler.jsonc).Path, $json.Replace($database.database_id, $db.uuid))
    Invoke-PocketWrangler d1 execute $database.database_name --remote --config worker/wrangler.jsonc --file worker/schema.sql --yes
    Invoke-PocketWrangler deploy --config worker/wrangler.jsonc --no-autoconfig --secrets-file $key | Tee-Object -Variable release | Out-Host
    $endpoint = [regex]::Match(($release -join ' '), 'https://pocket-space-notifications\.[a-z0-9-]+\.workers\.dev').Value
    if (!$endpoint) { throw 'Worker URL missing. Verify the workers.dev subdomain and retry.' }
    $ready = $false
    for ($i=0; $i -lt 27; $i++) {
        try { $ready = (Invoke-RestMethod -Uri "$endpoint/health" -TimeoutSec 8).ready } catch {}
        if ($ready) { break }
        Start-Sleep -Seconds 5
    }
    if (!$ready) { throw 'Could not verify the remote worker. No client changes made.' }
    $updated = $client -replace "export const pushOrigin = '[^']*';", "export const pushOrigin = '$endpoint';"
    if (!$updated.Contains($endpoint)) { throw 'Could not configure the frontend.' }
    [IO.File]::WriteAllText((Resolve-Path game/pushConfig.js).Path, $updated)
    node tools/build.mjs --zip
    if ($LASTEXITCODE) { throw 'Game build failed.' }
    Write-Output "Ready at $endpoint. Publish the updated game bundle and configuration to Pages."
} finally {
    Pop-Location
}
