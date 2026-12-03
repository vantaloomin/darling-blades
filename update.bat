<# : update.bat - a batch launcher on top, the PowerShell script below it
@echo off
setlocal
rem Installs the newest Darling Blades build from the GitHub Releases page:
rem the newest published release, prerelease (release candidate) or not,
rem that carries a Windows "*_x64-setup.exe" installer.
rem
rem   update.bat              download, install (progress bar, no clicks), launch
rem   update.bat /stable      ignore prereleases, take the newest full release
rem   update.bat /interactive run the normal setup wizard instead
rem   update.bat /force       reinstall even if that version is already installed
rem   update.bat /nolaunch    don't start the game afterwards
rem   update.bat /nopause     don't wait for a key at the end (for scripts)
rem
rem Needs only what ships with Windows 10/11: PowerShell 5.1 and curl.exe.
rem Set GITHUB_TOKEN to lift GitHub's 60-requests-an-hour anonymous limit.
set "DB_UPDATE_SELF=%~f0"
set "DB_UPDATE_ARGS=%*"
powershell -NoProfile -ExecutionPolicy Bypass -Command "& ([scriptblock]::Create([IO.File]::ReadAllText($env:DB_UPDATE_SELF)))"
set "DB_UPDATE_CODE=%errorlevel%"
echo(%* | findstr /i /c:"/nopause" >nul || pause
exit /b %DB_UPDATE_CODE%
#>

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'   # PowerShell 5.1's progress bar slows web calls badly

$Repo        = 'vantaloomin/darling-blades'
$ProductName = 'Darling Blades'
$ExeName     = 'Darling Blades'            # process name of the installed game (Darling Blades.exe)
$AssetRegex  = '_x64-setup\.exe$'          # Tauri NSIS bundle, e.g. Darling.Blades_2.0.1_x64-setup.exe

$argText     = [string]$env:DB_UPDATE_ARGS
function Has-Flag([string]$name) { return $argText -match "(?i)(^|\s)[/-]-?$name(\s|$)" }
$Stable      = Has-Flag 'stable'
$Interactive = Has-Flag 'interactive'
$Force       = Has-Flag 'force'
$NoLaunch    = Has-Flag 'nolaunch'

function Fail([string]$message) {
    Write-Host ''
    Write-Host "ERROR: $message" -ForegroundColor Red
    exit 1
}

# Windows PowerShell 5.1 may default to TLS 1.0, which GitHub refuses.
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

# --- 1. Find the newest release that carries an installer -------------------
Write-Host "Checking GitHub for the newest $ProductName build..."
$headers = @{ 'Accept' = 'application/vnd.github+json'; 'User-Agent' = 'darling-blades-update-bat' }
if ($env:GITHUB_TOKEN) { $headers['Authorization'] = "Bearer $($env:GITHUB_TOKEN)" }
try {
    $releases = Invoke-RestMethod -Uri "https://api.github.com/repos/$Repo/releases?per_page=30" -Headers $headers -TimeoutSec 30
} catch {
    $status = $null
    if ($_.Exception.Response) { $status = [int]$_.Exception.Response.StatusCode }
    if ($status -eq 403 -or $status -eq 429) {
        Fail "GitHub refused the request (HTTP $status), most likely its hourly limit for anonymous requests. Wait an hour, or set GITHUB_TOKEN and run again."
    }
    Fail "Couldn't reach GitHub ($($_.Exception.Message)). Check the internet connection and try again."
}

$candidates = @($releases | Where-Object {
    -not $_.draft -and (-not $Stable -or -not $_.prerelease) -and
    @($_.assets | Where-Object { $_.name -match $AssetRegex }).Count -gt 0
} | Sort-Object { [datetime]$_.published_at } -Descending)
if ($candidates.Count -eq 0) { Fail "No release on https://github.com/$Repo/releases has a Windows installer (*_x64-setup.exe)." }

$release = $candidates[0]
$asset   = @($release.assets | Where-Object { $_.name -match $AssetRegex })[0]
$version = $release.tag_name -replace '^v', ''
$kind    = if ($release.prerelease) { 'release candidate' } else { 'release' }
$sizeMb  = [math]::Round($asset.size / 1MB)
Write-Host "Newest $kind`: $($release.tag_name), published $(([datetime]$release.published_at).ToLocalTime().ToString('yyyy-MM-dd HH:mm'))"

# --- 2. Skip if that version is already installed ----------------------------
$uninstallKeys = @(
    'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*',
    'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*',
    'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*'
)
$installed = @(Get-ItemProperty -Path $uninstallKeys -ErrorAction SilentlyContinue |
    Where-Object { $_.DisplayName -eq $ProductName })[0]
if ($installed) {
    Write-Host "Installed now: $($installed.DisplayVersion)"
    if ($installed.DisplayVersion -eq $version -and -not $Force) {
        Write-Host "You already have $version. Nothing to do (run 'update.bat /force' to reinstall it)." -ForegroundColor Green
        exit 0
    }
} else {
    Write-Host 'Installed now: none found, doing a fresh install.'
}

# --- 3. Download the installer ------------------------------------------------
$dir = Join-Path $env:TEMP 'DarlingBlades-update'
New-Item -ItemType Directory -Force -Path $dir | Out-Null
$installer = Join-Path $dir $asset.name
Write-Host ''
Write-Host "Downloading $($asset.name) ($sizeMb MB)..."
$curl = Join-Path $env:SystemRoot 'System32\curl.exe'
if (Test-Path $curl) {
    # Shows its own progress bar, resumes a half-finished download, follows GitHub's redirect.
    & $curl --fail --location --retry 3 --continue-at - --output $installer $asset.browser_download_url
    if ($LASTEXITCODE -ne 0) {
        # A stale partial file can make --continue-at fail; start over once.
        Remove-Item -Force -ErrorAction SilentlyContinue $installer
        & $curl --fail --location --retry 3 --output $installer $asset.browser_download_url
        if ($LASTEXITCODE -ne 0) { Fail "Download failed (curl exit code $LASTEXITCODE). Check the connection and run update.bat again." }
    }
} else {
    Write-Host '(curl.exe not found; downloading without a progress bar, this can take a few minutes)'
    try { Invoke-WebRequest -Uri $asset.browser_download_url -OutFile $installer -UseBasicParsing -TimeoutSec 1800 }
    catch { Fail "Download failed ($($_.Exception.Message)). Check the connection and run update.bat again." }
}

# --- 4. Check the file is the one GitHub published ----------------------------
$file = Get-Item $installer
if ($file.Length -ne $asset.size) {
    Remove-Item -Force $installer
    Fail "The download is $($file.Length) bytes but GitHub lists $($asset.size). Deleted it; run update.bat again."
}
if ($asset.digest -and $asset.digest -match '^sha256:([0-9a-fA-F]{64})$') {
    Write-Host 'Checking the SHA-256 checksum...'
    $hash = (Get-FileHash -Algorithm SHA256 -Path $installer).Hash
    if ($hash -ne $Matches[1].ToUpperInvariant()) {
        Remove-Item -Force $installer
        Fail 'The download does not match the checksum GitHub published for it. Deleted it; run update.bat again.'
    }
    Write-Host 'Checksum OK.'
} else {
    Write-Host 'GitHub lists no checksum for this file; the size matches, carrying on.'
}

# --- 5. Close the game if it is running ----------------------------------------
$running = @(Get-Process -Name $ExeName -ErrorAction SilentlyContinue)
if ($running.Count -gt 0) {
    Write-Host ''
    Write-Host "$ProductName is running; closing it so the installer can replace it..."
    $running | ForEach-Object { [void]$_.CloseMainWindow() }
    $deadline = (Get-Date).AddSeconds(10)
    while ((Get-Process -Name $ExeName -ErrorAction SilentlyContinue) -and (Get-Date) -lt $deadline) { Start-Sleep -Milliseconds 300 }
    Get-Process -Name $ExeName -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
}

# --- 6. Install -----------------------------------------------------------------
# Tauri's NSIS installer: /P = passive (progress bar, no questions), /S = silent.
# Your save lives in the game's WebView2 profile, which an update does not touch.
Write-Host ''
if ($Interactive) {
    Write-Host 'Starting the setup wizard...'
    $proc = Start-Process -FilePath $installer -Wait -PassThru
} else {
    Write-Host "Installing $version..."
    $proc = Start-Process -FilePath $installer -ArgumentList '/P' -Wait -PassThru
}
if ($proc.ExitCode -ne 0) {
    Fail "The installer stopped with exit code $($proc.ExitCode). It is kept at $installer if you want to run it by hand."
}

$after = @(Get-ItemProperty -Path $uninstallKeys -ErrorAction SilentlyContinue |
    Where-Object { $_.DisplayName -eq $ProductName })[0]
if (-not $after) { Fail 'The installer finished but Windows does not list Darling Blades as installed.' }
if ($after.DisplayVersion -ne $version) {
    Fail "The installer finished but Windows lists version $($after.DisplayVersion), not $version."
}
Remove-Item -Force -ErrorAction SilentlyContinue $installer
Write-Host "Installed $ProductName $version." -ForegroundColor Green

# --- 7. Launch --------------------------------------------------------------------
if (-not $NoLaunch) {
    $exe = $null
    if ($after.InstallLocation) { $exe = Join-Path ($after.InstallLocation.Trim('"')) "$ExeName.exe" }
    if (-not $exe -or -not (Test-Path $exe)) { $exe = Join-Path $env:LOCALAPPDATA "$ProductName\$ExeName.exe" }
    if (Test-Path $exe) {
        Write-Host 'Starting the game...'
        Start-Process -FilePath $exe
    } else {
        Write-Host "Installed, but couldn't find $ExeName.exe to start it; use the Start menu shortcut."
    }
}
exit 0
