param([switch]$LiveBackend,[ValidateSet('http://127.0.0.1:8081','http://127.0.0.1:8082')][string]$LiveOrigin='http://127.0.0.1:8081')
$ErrorActionPreference = 'Stop'
$projectDir = Split-Path -Parent $PSScriptRoot
$priorJavaHome = $env:JAVA_HOME
$priorLiveTest = $env:ANDROID_LIVE_TEST
$priorLiveOrigin = $env:ANDROID_LIVE_ORIGIN
try {
    $jdk17 = 'C:\Program Files\Microsoft\jdk-17.0.21.21-hotspot'
    if (Test-Path -LiteralPath "$jdk17\bin\java.exe") { $env:JAVA_HOME = $jdk17 }
    if (-not $env:JAVA_HOME -or -not (Test-Path -LiteralPath "$env:JAVA_HOME\bin\java.exe")) { throw 'Install JDK 17 and set JAVA_HOME before building.' }
    $sdkDir = Join-Path $env:LOCALAPPDATA 'Android\Sdk'
    $localConfig = Join-Path $projectDir 'local.properties'
    if (-not (Test-Path -LiteralPath $localConfig)) {
        if (-not (Test-Path -LiteralPath $sdkDir)) { throw 'Install Android SDK platform 35 and build-tools 35.0.0 in Android Studio.' }
        [IO.File]::WriteAllText($localConfig, 'sdk.dir=' + $sdkDir.Replace('\','/') + "`n")
    }
    if ($LiveBackend) {
        $health = Invoke-RestMethod "$LiveOrigin/api/health" -TimeoutSec 5
        if ($health.data.status -ne 'UP') { throw 'Java backend is not ready.' }
        $env:ANDROID_LIVE_TEST = '1'
        $env:ANDROID_LIVE_ORIGIN = $LiveOrigin
    } else { $env:ANDROID_LIVE_TEST = '0' }
    # Keep the lightweight address index in sync; photographs remain on the Web server.
    $webManifest = Join-Path (Split-Path -Parent $projectDir) 'sunshine-gaokao-web\frontend\src\campus-images.json'
    if (Test-Path -LiteralPath $webManifest) {
        $photos = Get-Content -LiteralPath $webManifest -Raw -Encoding UTF8 | ConvertFrom-Json
        $index = [ordered]@{}
        foreach ($property in $photos.PSObject.Properties) {
            $index[$property.Name] = @{src=$property.Value.src; website=$property.Value.website; objectPosition=$property.Value.objectPosition; fallbackSrcs=@($property.Value.fallbackSrcs | Where-Object {$_})}
        }
        $indexPath = Join-Path $projectDir 'app\src\main\assets\campus.json'
        $indexJson = ConvertTo-Json -InputObject $index -Depth 4 -Compress
        [IO.File]::WriteAllText($indexPath, $indexJson, [Text.UTF8Encoding]::new($false))
    }
    $gradle = 'C:\dev\gradle-8.11.1\bin\gradle.bat'
    if (-not (Test-Path -LiteralPath $gradle)) { $gradle = Join-Path $projectDir 'gradlew.bat' }
    & $gradle -p $projectDir :app:assembleDebug :app:testDebugUnitTest :app:lintDebug
    if ($LASTEXITCODE -ne 0) { throw "Gradle failed ($LASTEXITCODE)." }
    $releaseDir = Join-Path $projectDir 'releases'
    New-Item -ItemType Directory -Path $releaseDir -Force | Out-Null
    $targetApk = Join-Path $releaseDir 'sunshine-gaokao-0.1.11-debug.apk'
    Copy-Item -LiteralPath (Join-Path $projectDir 'app\build\outputs\apk\debug\app-debug.apk') -Destination $targetApk -Force
    $hash = (Get-FileHash -LiteralPath $targetApk -Algorithm SHA256).Hash.ToLowerInvariant()
    [IO.File]::WriteAllText("$targetApk.sha256", "$hash  sunshine-gaokao-0.1.11-debug.apk`n")
    Write-Host "APK ready: $targetApk"
} finally {
    $env:JAVA_HOME = $priorJavaHome
    $env:ANDROID_LIVE_TEST = $priorLiveTest
    $env:ANDROID_LIVE_ORIGIN = $priorLiveOrigin
}
