# app 폴더를 이 PC에서만 보이는 주소로 열어 준다. 파일을 직접 열면(file://) 브라우저가 마이크 허용을 기억하지 못한다.
$port = 47810
$url = "http://localhost:$port/"
$root = Join-Path $PSScriptRoot 'app'
$types = @{ 'index.html' = 'text/html; charset=utf-8'; 'sw.js' = 'text/javascript; charset=utf-8'; 'manifest.webmanifest' = 'application/manifest+json; charset=utf-8'; 'icon-192.png' = 'image/png'; 'icon-512.png' = 'image/png'; 'icon-mask-512.png' = 'image/png'; 'icon.svg' = 'image/svg+xml'; 'og.png' = 'image/png'; 'font/Pretendard-Medium.woff2' = 'font/woff2'; 'font/Pretendard-Bold.woff2' = 'font/woff2'; 'font/LICENSE.txt' = 'text/plain; charset=utf-8' }
foreach ($f in Get-ChildItem (Join-Path $root 'piano') -Filter *.mp3) { $types["piano/$($f.Name)"] = 'audio/mpeg' }

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add($url)
$mine = $true
try { $listener.Start() } catch { $mine = $false } # 이미 실행 중이면 창만 연다

$browser = $null
foreach ($exe in 'chrome.exe', 'msedge.exe') {
  foreach ($hive in 'HKLM:', 'HKCU:') {
    $k = "$hive\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\$exe"
    if (-not $browser -and (Test-Path $k)) { $p = (Get-Item $k).GetValue(''); if ($p -and (Test-Path $p)) { $browser = $p } }
  }
}
if (-not $env:PITCH_NO_OPEN) { if ($browser) { Start-Process $browser "--app=$url" } else { Start-Process $url } }
if (-not $mine) { exit }

# 브라우저가 파일을 저장해 두므로, 요청이 60초 동안 없으면 스스로 끝낸다
$task = $listener.GetContextAsync()
while ($task.Wait(60000)) {
  $c = $task.Result
  $task = $listener.GetContextAsync()
  $name = $c.Request.Url.AbsolutePath.TrimStart('/')
  if ($name -eq '') { $name = 'index.html' }
  try {
    if ($types.ContainsKey($name)) {
      $b = [IO.File]::ReadAllBytes((Join-Path $root $name))
      $c.Response.ContentType = $types[$name]
      $c.Response.AddHeader('Cache-Control', 'no-cache')
      $c.Response.ContentLength64 = $b.Length
      $c.Response.OutputStream.Write($b, 0, $b.Length)
    } else { $c.Response.StatusCode = 404 }
    $c.Response.Close()
  } catch {}
}
$listener.Stop()
