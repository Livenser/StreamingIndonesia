# Perbarui daftar ABPindo di dalam 98-universal.js. Kalau gagal, daftar lama tetap dipakai.
$ErrorActionPreference = 'Stop'
$file = Join-Path $PSScriptRoot 'si-src\js\98-universal.js'
$url = 'https://raw.githubusercontent.com/ABPindo/indonesianadblockrules/master/subscriptions/abpindo.txt'
try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    $rules = (Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 60).Content -split "`r?`n"

    $dom = @($rules | ForEach-Object {
        if ($_ -cmatch '^\|\|([a-z0-9.-]+\.[a-z]{2,})\^(\$(third-party|popup))?$') { $Matches[1] }
    } | Sort-Object -Unique)
    $umum = @($rules | ForEach-Object {
        if ($_ -match '^##(?!\+js|\^)(.+)$') {
            $s = $Matches[1]
            if ($s -notmatch ':-abp|:has-text|:contains|:style|:matches|:xpath|:upward|[{}]') { $s }
        }
    })
    if ($dom.Count -lt 100 -or $umum.Count -lt 500) { throw 'Isi daftar tidak wajar' }

    $hasil = Get-Content -LiteralPath $file -Encoding UTF8 | ForEach-Object {
        if ($_.StartsWith('  const ABP_DOM = ')) { '  const ABP_DOM = ' + (ConvertTo-Json -InputObject $dom -Compress) + ';' }
        elseif ($_.StartsWith('  const ABP_UMUM = ')) { '  const ABP_UMUM = ' + (ConvertTo-Json -InputObject $umum -Compress) + ';' }
        else { $_ }
    }
    [IO.File]::WriteAllLines($file, [string[]]$hasil, (New-Object Text.UTF8Encoding $false))
    Write-Host "ABPindo diperbarui: $($dom.Count) domain, $($umum.Count) selector"
} catch {
    Write-Host "Update filter gagal, pakai daftar lama: $($_.Exception.Message)"
}