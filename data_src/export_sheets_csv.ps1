$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$inFile = Join-Path $root 'js\bidang.js'
$outDir = Join-Path $root 'sheets_template'
if (-not (Test-Path $outDir)) { New-Item -ItemType Directory -Path $outDir | Out-Null }

$raw = (Get-Content -Raw -Encoding UTF8 $inFile).Trim()
$i = $raw.IndexOf('[')
$j = $raw.LastIndexOf(']')
$datasets = $raw.Substring($i, $j - $i + 1) | ConvertFrom-Json

function EscCsv($v) {
  if ($null -eq $v) { return '' }
  $s = [string]$v
  if ($s -match '[",\r\n]') { return '"' + ($s -replace '"', '""') + '"' }
  return $s
}

$tabNames = @{
  'kipp'        = 'KIPP 1A'
  'subwp'       = 'SubWP 1B'
  'ipa'         = 'IPA'
  'transmisi'   = 'Transmisi 1'
  'patok_kipp'  = 'Patok KIPP 1A'
  'patok_subwp' = 'Patok SubWP 1B'
  'plang_bmn'   = 'Plang BMN'
}

foreach ($ds in $datasets) {
  $id = $ds.id
  $tab = if ($tabNames.ContainsKey($id)) { $tabNames[$id] } else { $ds.name }
  $safeName = ($tab -replace '[^A-Za-z0-9_-]', '_') + '.csv'
  $outPath = Join-Path $outDir $safeName

  # Collect ordered union of property keys across all features
  $cols = New-Object System.Collections.Generic.List[string]
  foreach ($f in $ds.geojson.features) {
    foreach ($p in $f.properties.PSObject.Properties) {
      if (-not $cols.Contains($p.Name)) { [void]$cols.Add($p.Name) }
    }
  }

  $lines = New-Object System.Collections.Generic.List[string]
  $header = @('UID') + $cols
  $lines.Add(($header | ForEach-Object { EscCsv $_ }) -join ',')

  $idx = 0
  foreach ($f in $ds.geojson.features) {
    $idx++
    $uid = "${id}_${idx}"
    $row = New-Object System.Collections.Generic.List[string]
    [void]$row.Add((EscCsv $uid))
    foreach ($c in $cols) {
      $val = $f.properties.$c
      [void]$row.Add((EscCsv $val))
    }
    $lines.Add(($row -join ','))
  }

  # UTF-8 with BOM so Excel & Google Sheets preserve Indonesian characters cleanly
  $utf8Bom = New-Object System.Text.UTF8Encoding($true)
  [IO.File]::WriteAllText($outPath, ($lines -join "`r`n"), $utf8Bom)
  Write-Host ("Exported {0} ({1} baris) -> {2}" -f $tab, $idx, $safeName)
}
