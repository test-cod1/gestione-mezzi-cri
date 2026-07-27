# ============================================================
#  Attivazione online — Gestione Mezzi CRI
#  Fa in un colpo solo: configura il sito con le chiavi Supabase,
#  installa le dipendenze, importa i 40 mezzi e prepara il commit git.
#
#  USO: apri PowerShell nella cartella del progetto e lancia:
#      .\attiva-online.ps1
#  (ti verranno chieste le 3 chiavi di Supabase)
# ============================================================

Write-Host "=== Attivazione Gestione Mezzi CRI ===" -ForegroundColor Red
Write-Host "Le chiavi si trovano su Supabase: pulsante 'Connect' oppure Project Settings > API Keys`n"

$url    = Read-Host "1/3  Project URL         (es. https://xxxx.supabase.co)"
$anon   = Read-Host "2/3  Publishable/anon key (finisce nel sito, e' pubblica)"
$secret = Read-Host "3/3  Secret/service_role  (solo per l'import, resta sul PC)"

if (-not $url -or -not $anon -or -not $secret) { Write-Host "Chiavi mancanti, annullo." -ForegroundColor Yellow; exit 1 }

$env:SUPABASE_URL         = $url
$env:SUPABASE_ANON_KEY    = $anon
$env:SUPABASE_SERVICE_KEY = $secret

Write-Host "`n[1/4] Installo le dipendenze..." -ForegroundColor Cyan
npm install
if ($LASTEXITCODE -ne 0) { Write-Host "npm install fallito." -ForegroundColor Red; exit 1 }

Write-Host "`n[2/4] Configuro il sito (config.js -> supabase)..." -ForegroundColor Cyan
node supabase/configure.mjs
if ($LASTEXITCODE -ne 0) { exit 1 }

Write-Host "`n[3/4] Importo i mezzi su Supabase..." -ForegroundColor Cyan
node supabase/import-seed.mjs
if ($LASTEXITCODE -ne 0) { Write-Host "Import fallito (hai gia' eseguito schema.sql?)." -ForegroundColor Red; exit 1 }

Write-Host "`n[4/4] Preparo il commit git..." -ForegroundColor Cyan
if (-not (Test-Path ".git")) { git init | Out-Null; git branch -M main | Out-Null }
git add -A
git commit -m "Configurazione Supabase e import mezzi" | Out-Null

Write-Host "`n✓ Fatto! Ora resta solo da:" -ForegroundColor Green
Write-Host "   - creare un repo su GitHub e fare: git remote add origin <URL>; git push -u origin main"
Write-Host "   - collegare il repo a Cloudflare Pages e aggiungere il binding AI"
Write-Host "`n(la Secret key NON e' stata salvata in nessun file)`n"
