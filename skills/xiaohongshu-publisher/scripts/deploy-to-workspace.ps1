$ErrorActionPreference = "Stop"

$skillRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$slug = Split-Path -Leaf $skillRoot
$workspaceSkills = "C:\Users\Administrator\.openclaw\workspace\skills"
$dest = Join-Path $workspaceSkills $slug

New-Item -ItemType Directory -Force -Path $dest | Out-Null

Copy-Item -LiteralPath (Join-Path $skillRoot "SKILL.md") -Destination (Join-Path $dest "SKILL.md") -Force

$srcScripts = Join-Path $skillRoot "scripts"
if (Test-Path $srcScripts) {
  $destScripts = Join-Path $dest "scripts"
  New-Item -ItemType Directory -Force -Path $destScripts | Out-Null
  Copy-Item -LiteralPath (Join-Path $srcScripts "*") -Destination $destScripts -Recurse -Force
}

$srcRefs = Join-Path $skillRoot "references"
if (Test-Path $srcRefs) {
  $destRefs = Join-Path $dest "references"
  New-Item -ItemType Directory -Force -Path $destRefs | Out-Null
  Copy-Item -LiteralPath (Join-Path $srcRefs "*") -Destination $destRefs -Recurse -Force
}

Write-Host "Deployed skill to: $dest"
Write-Host "Next: send /reset in Feishu (or start a new session) to refresh skills."
