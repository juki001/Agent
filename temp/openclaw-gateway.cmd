@echo off
setlocal

set "NODE_EXE=%ProgramFiles%\nodejs\node.exe"
if not exist "%NODE_EXE%" set "NODE_EXE=%ProgramFiles(x86)%\nodejs\node.exe"

"%NODE_EXE%" "%APPDATA%\npm\node_modules\openclaw\openclaw.mjs" gateway --port 18789
