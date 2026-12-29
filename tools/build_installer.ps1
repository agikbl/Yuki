& "$PSScriptRoot\..\build_msvc.ps1" --bundles nsis
if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
}
exit 0
