# ساخت videos\manifest.js و manifest.json از روی ویدیوهای گذاشته‌شده (نیازی به نصب پایتون نیست)
$ErrorActionPreference = 'Stop'
$root = Join-Path $PSScriptRoot '..\videos'
$exts = @('.mp4', '.m4v', '.webm', '.ogv', '.ogg', '.mov')
$map = [ordered]@{}
$total = 0
foreach ($ch in (Get-ChildItem -LiteralPath $root -Directory | Where-Object { $_.Name -match '^\d+$' } | Sort-Object { [int]$_.Name })) {
  foreach ($ls in (Get-ChildItem -LiteralPath $ch.FullName -Directory | Where-Object { $_.Name -match '^\d+$' } | Sort-Object { [int]$_.Name })) {
    $files = @(Get-ChildItem -LiteralPath $ls.FullName -File | Where-Object { $exts -contains $_.Extension.ToLower() } | Sort-Object Name | ForEach-Object { $_.Name })
    if ($files.Count -gt 0) {
      $map["$([int]$ch.Name)/$([int]$ls.Name)"] = $files
      $total += $files.Count
    }
  }
}
if ($map.Count -eq 0) { $json = '{}' } else { $json = $map | ConvertTo-Json -Depth 4 }
$utf8 = New-Object System.Text.UTF8Encoding $false
[System.IO.File]::WriteAllText((Join-Path $root 'manifest.json'), $json, $utf8)
[System.IO.File]::WriteAllText((Join-Path $root 'manifest.js'), "window.MONIO_VIDEOS = $json;`n", $utf8)
Write-Host "manifest.js و manifest.json ساخته شد —" $map.Count "قسمت،" $total "ویدیو"
