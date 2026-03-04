param(
    [Parameter(Mandatory = $true, ParameterSetName = "Candidate")]
    [string]$CandidatePath,
    [Parameter(Mandatory = $true, ParameterSetName = "FixDefaults")]
    [switch]$FixDefaults,
    [string]$ConfigPath = "$env:USERPROFILE\.openclaw\openclaw.json",
    [string]$WorkspacePath = "$env:USERPROFILE\.openclaw\workspace",
    [ValidateSet("safeguard", "default")]
    [string]$CompactionMode = "safeguard"
)

function Fail {
    param([string]$Message)
    Write-Error $Message
    exit 2
}

if (-not (Test-Path -LiteralPath $ConfigPath)) {
    Fail "Config not found: $ConfigPath"
}

if ($FixDefaults) {
    $tempPath = "$ConfigPath.tmp.safe"
    try {
        $json = Get-Content -LiteralPath $ConfigPath -Raw | ConvertFrom-Json
    } catch {
        Fail "Config JSON invalid: $($_.Exception.Message)"
    }
    if (-not $json.agents) {
        $json | Add-Member -NotePropertyName agents -NotePropertyValue ([pscustomobject]@{}) -Force
    }
    if (-not $json.agents.defaults) {
        $json.agents | Add-Member -NotePropertyName defaults -NotePropertyValue ([pscustomobject]@{}) -Force
    }
    if (-not $json.agents.defaults.compaction) {
        $json.agents.defaults | Add-Member -NotePropertyName compaction -NotePropertyValue ([pscustomobject]@{}) -Force
    }
    $json.agents.defaults | Add-Member -NotePropertyName workspace -NotePropertyValue $WorkspacePath -Force
    $json.agents.defaults.compaction | Add-Member -NotePropertyName mode -NotePropertyValue $CompactionMode -Force
    $json | ConvertTo-Json -Depth 100 | Set-Content -LiteralPath $tempPath -Encoding UTF8
    $CandidatePath = $tempPath
} else {
    if (-not (Test-Path -LiteralPath $CandidatePath)) {
        Fail "Candidate not found: $CandidatePath"
    }
    try {
        $null = Get-Content -LiteralPath $CandidatePath -Raw | ConvertFrom-Json
    } catch {
        Fail "Candidate JSON invalid: $($_.Exception.Message)"
    }
}

$prevConfigPath = $env:OPENCLAW_CONFIG_PATH
$prevDisableCache = $env:OPENCLAW_DISABLE_CONFIG_CACHE
$env:OPENCLAW_CONFIG_PATH = $CandidatePath
$env:OPENCLAW_DISABLE_CONFIG_CACHE = "1"
& openclaw config get agents.defaults | Out-Null
$validateExit = $LASTEXITCODE
if ($null -eq $prevConfigPath) {
    Remove-Item Env:OPENCLAW_CONFIG_PATH -ErrorAction SilentlyContinue
} else {
    $env:OPENCLAW_CONFIG_PATH = $prevConfigPath
}
if ($null -eq $prevDisableCache) {
    Remove-Item Env:OPENCLAW_DISABLE_CONFIG_CACHE -ErrorAction SilentlyContinue
} else {
    $env:OPENCLAW_DISABLE_CONFIG_CACHE = $prevDisableCache
}
if ($validateExit -ne 0) {
    Fail "Candidate failed openclaw validation."
}

$backupPath = "$ConfigPath.bak.safe"
$prevBackupPath = "$backupPath.prev"

if (Test-Path -LiteralPath $prevBackupPath) {
    Remove-Item -LiteralPath $prevBackupPath -Force
}
if (Test-Path -LiteralPath $backupPath) {
    Move-Item -LiteralPath $backupPath -Destination $prevBackupPath -Force
}

Copy-Item -LiteralPath $ConfigPath -Destination $backupPath -Force
Copy-Item -LiteralPath $CandidatePath -Destination $ConfigPath -Force

if ($FixDefaults -and (Test-Path -LiteralPath $CandidatePath)) {
    Remove-Item -LiteralPath $CandidatePath -Force
}

if (Test-Path -LiteralPath $prevBackupPath) {
    Remove-Item -LiteralPath $prevBackupPath -Force
}

Write-Host "OK: applied config. Backup: $backupPath" -ForegroundColor Green
