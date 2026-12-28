# Raccode CLI installer for Windows (PowerShell 5.1 or newer) — https://raccode.dev
#
#   irm https://raw.githubusercontent.com/crazymartincrazy/raccode-cli/main/install.ps1 | iex
#
# Environment:
#   RACCODE_INSTALL_DIR  install directory (default: %LOCALAPPDATA%\Raccode\bin)
#   RACCODE_VERSION      release tag to install, for example v0.1.1 (default: latest release)
#   RACCODE_NO_PATH=1    do not add the install directory to the user PATH

$ErrorActionPreference = 'Stop'

function Install-RaccodeCli {
    function Fail([string]$Message) {
        throw "raccode installer: $Message"
    }

    if ($env:OS -ne 'Windows_NT') {
        Fail 'This script is for Windows. On Linux, macOS and WSL run: curl -fsSL https://raw.githubusercontent.com/crazymartincrazy/raccode-cli/main/install.sh | sh'
    }

    $arch = $env:PROCESSOR_ARCHITEW6432
    if (-not $arch) { $arch = $env:PROCESSOR_ARCHITECTURE }
    switch ("$arch".ToUpperInvariant()) {
        'AMD64' { $asset = 'raccode-cli-windows-x86_64.zip' }
        'ARM64' { Fail 'Windows on ARM is not supported yet. Use WSL on an x86_64 PC, or see https://raccode.dev.' }
        default { Fail "Unsupported architecture: $arch. Supported: Windows x86_64." }
    }

    try {
        [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
    } catch {
        # PowerShell 7 and newer choose TLS on their own.
    }

    if ($env:RACCODE_VERSION) {
        if ($env:RACCODE_VERSION -notmatch '^[A-Za-z0-9._-]+$') { Fail "Invalid RACCODE_VERSION: $env:RACCODE_VERSION" }
        $baseUrl = "https://github.com/crazymartincrazy/raccode-cli/releases/download/$($env:RACCODE_VERSION)"
    } else {
        $baseUrl = 'https://github.com/crazymartincrazy/raccode-cli/releases/latest/download'
    }
    # Test hook: lets the release smoke test serve freshly built archives locally.
    if ($env:RACCODE_DOWNLOAD_BASE) { $baseUrl = $env:RACCODE_DOWNLOAD_BASE }

    function Get-RaccodeFile([string]$Url, [string]$Destination) {
        if ($Url.StartsWith('file://')) {
            Copy-Item -LiteralPath ([Uri]$Url).LocalPath -Destination $Destination -Force
        } else {
            $ProgressPreference = 'SilentlyContinue'
            Invoke-WebRequest -Uri $Url -OutFile $Destination -UseBasicParsing -MaximumRedirection 5
        }
    }

    $tmp = Join-Path ([IO.Path]::GetTempPath()) ("raccode-install-" + [Guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $tmp | Out-Null
    try {
        $zip = Join-Path $tmp $asset
        $sums = Join-Path $tmp 'SHA256SUMS.txt'
        Write-Host 'Downloading Raccode CLI (windows x86_64)...'
        try {
            Get-RaccodeFile "$baseUrl/$asset" $zip
        } catch {
            Fail "Failed to download $asset. $($_.Exception.Message)"
        }
        try {
            Get-RaccodeFile "$baseUrl/SHA256SUMS.txt" $sums
        } catch {
            Fail "Failed to download SHA256SUMS.txt. $($_.Exception.Message)"
        }

        $pattern = '^([0-9a-fA-F]{64})\s+\*?' + [Regex]::Escape($asset) + '$'
        $matchesFound = @()
        foreach ($line in Get-Content -LiteralPath $sums) {
            $m = [Regex]::Match($line.Trim(), $pattern)
            if ($m.Success) { $matchesFound += $m.Groups[1].Value }
        }
        if ($matchesFound.Count -ne 1) {
            Fail "SHA256SUMS.txt does not contain exactly one checksum for $asset."
        }
        $expected = $matchesFound[0]
        $actual = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash
        if ($actual -ne $expected) {
            Fail 'SHA-256 verification failed. Nothing was installed.'
        }

        $extract = Join-Path $tmp 'extract'
        Expand-Archive -LiteralPath $zip -DestinationPath $extract -Force
        $binary = Join-Path $extract 'raccode-cli.exe'
        if (-not (Test-Path -LiteralPath $binary -PathType Leaf)) {
            Fail 'Release archive does not contain raccode-cli.exe.'
        }
        Unblock-File -LiteralPath $binary -ErrorAction SilentlyContinue

        $versionOutput = & $binary --version 2>&1
        if ($LASTEXITCODE -ne 0) {
            Fail 'The downloaded binary cannot run on this system. Nothing was installed.'
        }

        if ($env:RACCODE_INSTALL_DIR) {
            $installDir = $env:RACCODE_INSTALL_DIR
        } else {
            $installDir = Join-Path $env:LOCALAPPDATA 'Raccode\bin'
        }
        $installDir = [IO.Path]::GetFullPath($installDir)
        New-Item -ItemType Directory -Path $installDir -Force | Out-Null
        $target = Join-Path $installDir 'raccode-cli.exe'
        if (Test-Path -LiteralPath $target -PathType Container) {
            Fail "$target is a directory."
        }
        $staged = Join-Path $installDir ('.raccode-cli-' + [Guid]::NewGuid().ToString('N') + '.exe')
        Copy-Item -LiteralPath $binary -Destination $staged -Force
        Move-Item -LiteralPath $staged -Destination $target -Force

        Write-Host "Installed $target"
        Write-Host "$versionOutput"

        if ($env:RACCODE_NO_PATH -ne '1') {
            $userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
            $parts = @()
            if ($userPath) { $parts = @($userPath -split ';' | Where-Object { $_ -ne '' }) }
            $present = $parts | Where-Object { $_.TrimEnd('\') -ieq $installDir.TrimEnd('\') }
            if (-not $present) {
                $newPath = (@($parts) + $installDir) -join ';'
                [Environment]::SetEnvironmentVariable('Path', $newPath, 'User')
                Write-Host "Added $installDir to your user PATH. Open a new terminal to use it."
            }
            if (-not (($env:Path -split ';') | Where-Object { $_.TrimEnd('\') -ieq $installDir.TrimEnd('\') })) {
                $env:Path = "$installDir;$env:Path"
            }
        }

        Write-Host ''
        Write-Host 'Get started: raccode-cli check .'
    } finally {
        Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue
    }
}

Install-RaccodeCli
