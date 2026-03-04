$ErrorActionPreference = "Stop"

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path

function DeploySkill([string]$skillName) {
  $deploy = Join-Path $repoRoot ("skills\" + $skillName + "\scripts\deploy-to-workspace.ps1")
  if (-not (Test-Path $deploy)) {
    Write-Host ("Missing deploy script: " + $deploy)
    return $false
  }
  Write-Host ("Deploying " + $skillName + " ...")
  powershell -NoProfile -ExecutionPolicy Bypass -File $deploy | Out-Host
  return $true
}

$skills = @(
  "agent-browser",
  "xiaohongshu-publisher",
  "toutiao-publisher"
)

$ok = $true
foreach ($s in $skills) {
  $ok = (DeploySkill $s) -and $ok
}

if (-not $ok) {
  exit 1
}

Write-Host ""
Write-Host "Deployed all skills."
Write-Host "Next: send /reset in Feishu (or start a new session) to refresh skills."
