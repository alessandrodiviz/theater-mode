# Crea dist/theater-mode-<versione>.zip pronto per il caricamento sul Chrome Web Store.
# Uso:  powershell -ExecutionPolicy Bypass -File scripts\package.ps1
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem

$root = Split-Path -Parent $PSScriptRoot
$manifest = Get-Content (Join-Path $root 'manifest.json') -Raw | ConvertFrom-Json
$version = $manifest.version

# Solo i file dell'estensione: niente README, materiale per lo store o script.
$files = @(
  'manifest.json', 'background.js', 'content.js', 'options.html', 'options.js',
  'icons/icon16.png', 'icons/icon32.png', 'icons/icon48.png', 'icons/icon128.png'
)

# Tutte le traduzioni: _locales/<lingua>/messages.json (manifest.json ha default_locale).
$locales = Join-Path $root '_locales'
if (-not (Test-Path $locales)) { throw 'Cartella mancante: _locales' }
$files += Get-ChildItem $locales -Recurse -File | ForEach-Object {
  $_.FullName.Substring($root.Length + 1).Replace('\', '/')
}

$dist = Join-Path $root 'dist'
New-Item -ItemType Directory -Force $dist | Out-Null
$zipPath = Join-Path $dist "theater-mode-$version.zip"
if (Test-Path $zipPath) { Remove-Item $zipPath -Confirm:$false }

# ZipArchive invece di Compress-Archive: garantisce separatori "/" nei percorsi, richiesti dallo store.
$zip = [System.IO.Compression.ZipFile]::Open($zipPath, 'Create')
try {
  foreach ($f in $files) {
    $src = Join-Path $root $f
    if (-not (Test-Path $src)) { throw "File mancante: $f" }
    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $src, $f, 'Optimal') | Out-Null
  }
} finally {
  $zip.Dispose()
}

Write-Host "Creato $zipPath (versione $version)"
