$ErrorActionPreference = "Stop"

$port = 18789
$logDir = (Resolve-Path (Join-Path $PSScriptRoot "..\\temp")).Path
$logPath = Join-Path $logDir "recover-gateway.log"

New-Item -ItemType Directory -Force -Path $logDir | Out-Null
"[$(Get-Date -Format o)] start recover-gateway" | Out-File -FilePath $logPath -Encoding utf8

function LogLine([string]$s) {
  "[$(Get-Date -Format o)] $s" | Add-Content -Path $logPath -Encoding utf8
  Write-Host $s
}

LogLine "gateway status (before):"
try { openclaw gateway status --deep | Out-Host } catch { LogLine "gateway status failed: $($_.Exception.Message)" }

LogLine "Stopping gateway service..."
try { openclaw gateway stop | Out-Host } catch { LogLine "gateway stop failed: $($_.Exception.Message)" }
Start-Sleep -Seconds 2

$conns = Get-NetTCPConnection -LocalPort $port -ErrorAction SilentlyContinue
if ($conns) {
  $conns | Select-Object -First 10 OwningProcess,State,LocalAddress,LocalPort | Format-Table -AutoSize
  $pids = $conns | Select-Object -ExpandProperty OwningProcess -Unique
  foreach ($portPid in $pids) {
    if (-not $portPid) { continue }
    $proc = Get-Process -Id $portPid -ErrorAction SilentlyContinue
    if ($proc) {
      LogLine "Killing PID $portPid $($proc.ProcessName)"
      Stop-Process -Id $portPid -Force
    } else {
      LogLine "PID $portPid not found"
    }
  }
} else {
  LogLine "No listeners on $port"
}

Start-Sleep -Seconds 1

LogLine "Starting gateway service..."
try { openclaw gateway start | Out-Host } catch { LogLine "gateway start failed: $($_.Exception.Message)" }
Start-Sleep -Seconds 2

LogLine "Gateway status:"
try { openclaw gateway status --deep | Out-Host } catch { LogLine "gateway status failed: $($_.Exception.Message)" }

LogLine "Done"
