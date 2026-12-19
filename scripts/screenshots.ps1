# Rigenera screenshot (1280×800) e riquadro promozionale (440×280) per lo store, per ogni lingua.
# Usa Chrome headless sulle pagine di esempio in store/generator, con il vero content.js e le traduzioni in _locales.
# Uso:  powershell -ExecutionPolicy Bypass -File scripts\screenshots.ps1
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$chrome = @(
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
  "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $chrome) { throw 'Chrome non trovato' }

$profileDir = Join-Path $env:TEMP 'theater-mode-screenshots'
$generator = ([Uri](Join-Path $root 'store\generator')).AbsoluteUri

$shots = @(
  @{ Name = 'screenshot-1-button.png';  Page = 'shot.html'; Mode = 'button';  Size = '1280,800' },
  @{ Name = 'screenshot-2-speed.png';   Page = 'shot.html'; Mode = 'menu';    Size = '1280,800' },
  @{ Name = 'screenshot-3-theater.png'; Page = 'shot.html'; Mode = 'theater'; Size = '1280,800' },
  @{ Name = 'promo-tile-440x280.png';   Page = 'tile.html'; Mode = '';        Size = '440,280' },
  # Usa screenshot-2-speed.png della stessa lingua: deve restare dopo gli screenshot.
  @{ Name = 'marquee-1400x560.png';     Page = 'marquee.html'; Mode = '';     Size = '1400,560' }
)

foreach ($lang in 'en', 'it') {
  $outDir = Join-Path $root "store\$lang"
  New-Item -ItemType Directory -Force $outDir | Out-Null
  foreach ($s in $shots) {
    $out = Join-Path $outDir $s.Name
    $url = "$generator/$($s.Page)?lang=$lang&mode=$($s.Mode)"
    # Chrome scrive avvisi innocui su stderr: in PowerShell 5.1 con 'Stop' diventerebbero errori bloccanti.
    $ErrorActionPreference = 'Continue'
    & $chrome --headless=new --hide-scrollbars --allow-file-access-from-files `
      --autoplay-policy=no-user-gesture-required --user-data-dir="$profileDir" `
      --window-size=$($s.Size) --virtual-time-budget=10000 --screenshot="$out" $url 2>&1 | Out-Null
    $ErrorActionPreference = 'Stop'
    if (-not (Test-Path $out)) { throw "Screenshot non creato: $out" }
    Write-Host "Creato store\$lang\$($s.Name)"
  }
}
