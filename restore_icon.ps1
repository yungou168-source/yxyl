# Change to repo directory
Set-Location "H:/company/company_taolong/26.05.14 HuLa/TangSengDaoDaoAndroid-src"

# Restore icon_notice.png
$blobPath = "afe11f7:wkuikit/src/main/res/mipmap-mdpi/icon_notice.png"
$destPath = "$PWD/wkuikit/src/main/res/mipmap-mdpi/icon_notice.png"

$tempFile = [System.IO.Path]::GetTempFileName()

try {
    $gitArgs = @("show", $blobPath)
    $proc = Start-Process -FilePath "git" -ArgumentList $gitArgs -NoNewWindow -Wait -PassThru -RedirectStandardOutput $tempFile
    if ($proc.ExitCode -eq 0) {
        $bytes = [System.IO.File]::ReadAllBytes($tempFile)
        [System.IO.File]::WriteAllBytes($destPath, $bytes)
        Write-Host "Restored icon_notice.png, Size: $($bytes.Length) bytes"
    } else {
        Write-Host "Git command failed with exit code: $($proc.ExitCode)"
    }
} catch {
    Write-Host "Error: $_"
} finally {
    if (Test-Path $tempFile) { Remove-Item $tempFile -Force }
}

# Restore ic_home_n.png and ic_home_s.png
$homeFiles = @(
    "afe11f7:wkuikit/src/main/res/mipmap-mdpi/ic_home_n.png",
    "afe11f7:wkuikit/src/main/res/mipmap-mdpi/ic_home_s.png"
)

foreach ($blob in $homeFiles) {
    $filename = [System.IO.Path]::GetFileName($blob)
    $tempFile2 = [System.IO.Path]::GetTempFileName()
    try {
        $gitArgs2 = @("show", $blob)
        $proc2 = Start-Process -FilePath "git" -ArgumentList $gitArgs2 -NoNewWindow -Wait -PassThru -RedirectStandardOutput $tempFile2
        if ($proc2.ExitCode -eq 0) {
            $bytes2 = [System.IO.File]::ReadAllBytes($tempFile2)
            $dest = "$PWD/wkuikit/src/main/res/mipmap-mdpi/$filename"
            [System.IO.File]::WriteAllBytes($dest, $bytes2)
            Write-Host "Restored $filename, Size: $($bytes2.Length) bytes"
        } else {
            Write-Host "Git command failed for $blob with exit code: $($proc2.ExitCode)"
        }
    } catch {
        Write-Host "Error restoring $blob: $_"
    } finally {
        if (Test-Path $tempFile2) { Remove-Item $tempFile2 -Force }
    }
}
