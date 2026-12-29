$msvc = "C:\Users\Agiksopan\Documents\Proyek Pribadi\Notch\msvc"
$toolsVer = "14.51.36231"
$sdkVer = "10.0.28000.0"

$env:PATH = "$msvc\VC\Tools\MSVC\$toolsVer\bin\Hostx64\x64;$msvc\Windows Kits\10\bin\$sdkVer\x64;$msvc\Windows Kits\10\bin\$sdkVer\x64\ucrt;$env:USERPROFILE\.cargo\bin;$env:PATH"
$env:LIB = "$msvc\VC\Tools\MSVC\$toolsVer\lib\x64;$msvc\Windows Kits\10\Lib\$sdkVer\ucrt\x64;$msvc\Windows Kits\10\Lib\$sdkVer\um\x64"
$env:INCLUDE = "$msvc\VC\Tools\MSVC\$toolsVer\include;$msvc\Windows Kits\10\Include\$sdkVer\ucrt;$msvc\Windows Kits\10\Include\$sdkVer\shared;$msvc\Windows Kits\10\Include\$sdkVer\um;$msvc\Windows Kits\10\Include\$sdkVer\winrt;$msvc\Windows Kits\10\Include\$sdkVer\cppwinrt"
$env:VCToolsInstallDir = "$msvc\VC\Tools\MSVC\$toolsVer\"
$env:WindowsSdkDir = "$msvc\Windows Kits\10\"
$env:WindowsSDKVersion = "$sdkVer\"

Set-Location -LiteralPath $PSScriptRoot -ErrorAction Stop

$targetDir = Join-Path $PSScriptRoot 'src-tauri\target'
New-Item -ItemType Directory -Path $targetDir -Force -ErrorAction Stop | Out-Null
$lockPath = Join-Path $targetDir 'local-installer.lock'
try {
    $buildLock = [System.IO.File]::Open($lockPath, 'OpenOrCreate', 'ReadWrite', 'None')
} catch [System.IO.IOException] {
    Write-Error "Could not lock local installer output at '$lockPath'. Make sure no other installer build is running."
    exit 1
}

try {
    bun scripts/clean-bundles.mjs
    if ($LASTEXITCODE -ne 0) {
        exit $LASTEXITCODE
    }

    bun run tauri build @args --ignore-version-mismatches
    if ($LASTEXITCODE -ne 0) {
        exit $LASTEXITCODE
    }

    $setupFile = Get-ChildItem "src-tauri\target\release\bundle\nsis\*setup*.exe" -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1
    if (!$setupFile) {
        Write-Error "Could not find setup.exe in src-tauri\target\release\bundle\nsis"
        exit 1
    }

    Copy-Item -LiteralPath $setupFile.FullName -Destination "yuki_setup.exe" -Force -ErrorAction Stop
    Write-Host "SUCCESS: Copied $($setupFile.Name) to yuki_setup.exe"

    $bundleDir = Join-Path $PSScriptRoot 'src-tauri\target\release\bundle'
    if (Test-Path -LiteralPath $bundleDir) {
        Remove-Item -LiteralPath $bundleDir -Recurse -Force -ErrorAction Stop
        Write-Host "SUCCESS: Removed temporary bundle output."
    }
} finally {
    $buildLock.Dispose()
}
exit 0
