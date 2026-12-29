$msvc = "C:\Users\Agiksopan\Documents\Proyek Pribadi\Notch\msvc"
$toolsVer = "14.51.36231"
$sdkVer = "10.0.28000.0"

$env:PATH = "$msvc\VC\Tools\MSVC\$toolsVer\bin\Hostx64\x64;$msvc\Windows Kits\10\bin\$sdkVer\x64;$msvc\Windows Kits\10\bin\$sdkVer\x64\ucrt;$env:USERPROFILE\.cargo\bin;$env:PATH"
$env:LIB = "$msvc\VC\Tools\MSVC\$toolsVer\lib\x64;$msvc\Windows Kits\10\Lib\$sdkVer\ucrt\x64;$msvc\Windows Kits\10\Lib\$sdkVer\um\x64"
$env:INCLUDE = "$msvc\VC\Tools\MSVC\$toolsVer\include;$msvc\Windows Kits\10\Include\$sdkVer\ucrt;$msvc\Windows Kits\10\Include\$sdkVer\shared;$msvc\Windows Kits\10\Include\$sdkVer\um;$msvc\Windows Kits\10\Include\$sdkVer\winrt;$msvc\Windows Kits\10\Include\$sdkVer\cppwinrt"
$env:VCToolsInstallDir = "$msvc\VC\Tools\MSVC\$toolsVer\"
$env:WindowsSdkDir = "$msvc\Windows Kits\10\"
$env:WindowsSDKVersion = "$sdkVer\"

Set-Location "$PSScriptRoot\..\src-tauri"
& cargo $args

