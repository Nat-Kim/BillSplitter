# Regenerate the PNG icons and the link-preview image in public/ from their sources:
#   public/favicon.svg      -> apple-touch-icon.png, icon-192.png, icon-512.png, icon-maskable-512.png
#   scripts/og-image.html   -> og-image.png (1200x630, shown when the link is shared)
# Uses Microsoft Edge in headless mode (no window). Run from the project root:
#   powershell -ExecutionPolicy Bypass -File scripts/make-icons.ps1
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path "$PSScriptRoot\..").Path
$public = Join-Path $root 'public'
$edge = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
$work = Join-Path ([IO.Path]::GetTempPath()) 'divvyit-icons'
New-Item -ItemType Directory -Force $work | Out-Null

function Render-Page([string]$html, [int]$w, [int]$h, [string]$out, [switch]$Transparent) {
  $page = Join-Path $work 'page.html'
  Set-Content -Path $page -Value $html -Encoding utf8
  $edgeArgs = @('--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
            "--window-size=$w,$h", "--screenshot=$out")
  if ($Transparent) { $edgeArgs += '--default-background-color=00000000' }
  $edgeArgs += ([Uri]$page).AbsoluteUri
  $ErrorActionPreference = 'Continue' # Edge reports progress on stderr
  & $edge @edgeArgs 2>$null | Out-Null
  if (-not (Test-Path $out)) { throw "Edge did not write $out" }
  Write-Host "wrote $(Split-Path $out -Leaf) ($w x $h)"
}

$svg = ([Uri](Join-Path $public 'favicon.svg')).AbsoluteUri

# Icon on a page of the given size. $scale < 1 leaves green margin (maskable "safe zone").
function Icon-Html([double]$scale, [string]$bg) {
  $pct = [int]($scale * 100)
  return "<!doctype html><html><body style='margin:0;height:100vh;display:grid;place-items:center;background:$bg'>" +
         "<img src='$svg' style='width:$pct%;height:$pct%'></body></html>"
}

# Headless Edge has a minimum window size (~500px): smaller windows render the page larger and the
# screenshot keeps only its top-left corner. So small icons are rendered at 512 and scaled down.
Add-Type -AssemblyName System.Drawing
function Resize-Png([string]$src, [int]$size, [string]$out) {
  $img = [Drawing.Image]::FromFile($src)
  $bmp = New-Object Drawing.Bitmap $size, $size, ([Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.DrawImage($img, 0, 0, $size, $size)
  $g.Dispose(); $img.Dispose()
  $bmp.Save($out, [Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose()
  Write-Host "wrote $(Split-Path $out -Leaf) ($size x $size)"
}

# Full-bleed square with green behind the rounded corners: iOS rounds it itself.
$appleBig = Join-Path $work 'apple-512.png'
Render-Page (Icon-Html 1.0 '#1F7A4D') 512 512 $appleBig
Resize-Png $appleBig 180 (Join-Path $public 'apple-touch-icon.png')
Render-Page (Icon-Html 1.0 'transparent') 512 512 (Join-Path $public 'icon-512.png') -Transparent
Resize-Png (Join-Path $public 'icon-512.png') 192 (Join-Path $public 'icon-192.png')
# Maskable: Android may crop to a circle, so keep the receipt within the middle 80%.
Render-Page (Icon-Html 0.82 '#1F7A4D') 512 512 (Join-Path $public 'icon-maskable-512.png')

$og = Get-Content (Join-Path $PSScriptRoot 'og-image.html') -Raw -Encoding UTF8
$og = $og.Replace('{{ROOT}}', ([Uri]"$root\").AbsoluteUri)
Render-Page $og 1200 630 (Join-Path $public 'og-image.png')
