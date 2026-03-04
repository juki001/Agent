$ErrorActionPreference = 'Stop'
$env:PUPPETEER_CACHE_DIR = "$env:USERPROFILE\.cache\puppeteer"
New-Item -ItemType Directory -Force -Path $env:PUPPETEER_CACHE_DIR | Out-Null
npx --yes puppeteer@latest browsers install chrome@131.0.6778.204
