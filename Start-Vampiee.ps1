# Vampiee AI - local launcher (Windows PowerShell)
# If blocked: right-click > Run with PowerShell, or use Start-Vampiee.bat instead.
Set-Location $PSScriptRoot
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host "Node.js not found. Install Node.js 20+ from https://nodejs.org then run again."
  Read-Host "Press Enter to close"; exit 1
}
node scripts/start-local.mjs @args
Read-Host "Vampiee stopped. Press Enter to close"
