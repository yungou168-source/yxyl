$base = 'D:\养老院\yanglaoyuan\tangsengdaodao\TangSengDaoDaoWeb-src\apps\client-electron'
Write-Host "Checking dist2:"
if (Test-Path (Join-Path $base 'dist2')) {
    Write-Host "dist2 exists"
    Get-ChildItem (Join-Path $base 'dist2') -Recurse -ErrorAction SilentlyContinue | ForEach-Object { Write-Host $_.FullName }
} else {
    Write-Host "dist2 does NOT exist"
}
