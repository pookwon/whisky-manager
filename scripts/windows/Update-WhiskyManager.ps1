<#
.SYNOPSIS
    Whisky Manager 수동 업데이트 — 실행 중인 앱을 확실히 끄고 새 MSI를 설치합니다.

.DESCRIPTION
    Windows 10/11, Windows PowerShell 5.1에서 실행합니다. 앱의 자동 업데이트에
    기대지 않고 이 순서로 진행합니다.

      1. 실행 중인 Whisky Manager에 종료를 요청하고 기다린 뒤, 남은 프로세스를
         모두 강제로 끕니다 — 본체, Electron 보조 프로세스(렌더러 등), 설치
         폴더에서 실행된 모든 것, 앱이 남긴 자동 업데이트 도우미, 그리고 브리지
         포트(기본 39217)를 붙잡고 있는 Whisky Manager 프로세스.
      2. 남은 것이 없고 포트가 비었는지 확인합니다.
      3. MSI를 설치합니다. -MsiPath로 넘긴 파일을 쓰거나, 없으면 GitHub 릴리스에서
         Whisky-Manager-<버전>.msi 를 내려받아 SHA-256을 확인한 뒤 씁니다.
         msiexec 로그를 남기고 종료 코드를 알려 줍니다.
      4. -Start 를 주면 앱을 다시 켭니다.

    사용자 데이터(%APPDATA%\whisky-manager)는 읽지도 쓰지도 않습니다.
    MSI는 사용자 단위 설치라 관리자 권한이 필요 없습니다. 앱을 쓰는 그 계정으로
    실행하세요.

.PARAMETER MsiPath
    설치할 MSI 파일 경로. 비우면 GitHub 릴리스에서 내려받습니다.

.PARAMETER Version
    내려받을 버전 (예: 1.9.24). 비우면 최신 릴리스입니다. -MsiPath 와 함께 쓰지 않습니다.

.PARAMETER Start
    설치가 끝나면 앱을 다시 켭니다.

.PARAMETER WhatIf
    무엇을 끄고 무엇을 설치할지 보여 주기만 하고 아무것도 바꾸지 않습니다.

.EXAMPLE
    .\Update-WhiskyManager.ps1 -WhatIf

.EXAMPLE
    .\Update-WhiskyManager.ps1 -Start

.EXAMPLE
    .\Update-WhiskyManager.ps1 -MsiPath C:\Users\me\Downloads\Whisky-Manager-1.9.24.msi -Start
#>
# 운영자가 화면을 보며 따라가는 스크립트라 진행 상황은 호스트에 그대로 찍혀야 한다.
[Diagnostics.CodeAnalysis.SuppressMessageAttribute('PSAvoidUsingWriteHost', '',
    Justification = '운영자가 읽는 진행 표시다.')]
[CmdletBinding(SupportsShouldProcess = $true)]
param(
    [string] $MsiPath,

    [ValidatePattern('^v?\d+\.\d+\.\d+$')]
    [string] $Version,

    [switch] $Start,

    # 자동으로 찾지 못하는 곳에 설치했을 때만 넘깁니다.
    [string] $InstallDirectory,

    [string] $Repository = 'pookwon/whisky-manager',

    [ValidateRange(1, 65535)]
    [int] $BridgePort = 39217,

    # 종료 요청 뒤 강제로 끄기까지 기다리는 시간.
    [ValidateRange(0, 600)]
    [int] $GracefulTimeoutSeconds = 15,

    # 내려받은 MSI와 설치 로그를 두는 곳.
    [string] $WorkDirectory = (Join-Path $env:TEMP 'whisky-manager-update')
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 }
catch { Write-Verbose '콘솔 인코딩을 바꾸지 못했습니다. 한글이 깨져 보일 수 있으나 동작에는 지장이 없습니다.' }

# package.json의 build.productName / win.artifactName 과 같아야 합니다.
$script:ProductName = 'Whisky Manager'
$script:ExecutableName = 'Whisky Manager.exe'
$script:UserDataFolderName = 'whisky-manager'
# 앱의 자동 업데이트가 띄우는 도우미 (src/desktop/windowsMsiInstaller.ts).
$script:AutoUpdateHelperName = 'apply-update.ps1'
# 그 도우미가 msiexec에 넘기는 MSI는 사용자 데이터의 이 폴더에 있습니다.
$script:AutoUpdateFolderName = 'updates'
# 도우미가 이미 시작한 설치를 끝까지 기다리는 시간. 앱의 도우미도 10분을 줍니다.
$script:HelperInstallWaitSeconds = 600
$script:KstOffsetHours = 9
$script:ExitAfterKillSeconds = 10
$script:RelaunchWaitSeconds = 15

$script:StepNumber = 0

function Write-Step {
    param([string] $Message)
    $script:StepNumber++
    Write-Host ''
    Write-Host ("[{0}] {1}" -f $script:StepNumber, $Message) -ForegroundColor Cyan
}

function Write-Ok {
    param([string] $Message)
    Write-Host ("    OK  {0}" -f $Message) -ForegroundColor Green
}

function Write-Note {
    param([string] $Message)
    Write-Host ("    - {0}" -f $Message) -ForegroundColor Gray
}

function Write-Caution {
    param([string] $Message)
    Write-Host ("    !   {0}" -f $Message) -ForegroundColor Yellow
}

function Write-FailureAndExit {
    param([string] $Message, [string[]] $Hints = @(), [int] $Code = 1)
    Write-Host ''
    Write-Host ("실패: {0}" -f $Message) -ForegroundColor Red
    foreach ($hint in $Hints) { Write-Host ("       {0}" -f $hint) -ForegroundColor Yellow }
    exit $Code
}

# 로그 파일 이름의 시각. 이 기계의 시간대와 무관하게 KST로 적습니다.
function Get-KstStamp {
    return (Get-Date).ToUniversalTime().AddHours($script:KstOffsetHours).ToString('yyyyMMdd-HHmmss')
}

function Test-PathUnder {
    param([string] $Path, [string] $Folder)
    if ([string]::IsNullOrWhiteSpace($Path) -or [string]::IsNullOrWhiteSpace($Folder)) { return $false }
    $separator = [IO.Path]::DirectorySeparatorChar
    $prefix = $Folder.TrimEnd('\', '/') + $separator
    $candidate = $Path.Replace('/', $separator)
    return $candidate.StartsWith($prefix.Replace('/', $separator), [StringComparison]::OrdinalIgnoreCase)
}

# Set-StrictMode 아래에서 없는 속성을 읽으면 예외가 납니다. 외부 JSON은 이걸로 읽습니다.
function Get-Field {
    param($Object, [string] $Name)
    if ($null -eq $Object) { return $null }
    $property = $Object.PSObject.Properties[$Name]
    if ($null -eq $property) { return $null }
    return $property.Value
}

<#
    설치 위치를 찾습니다. 실행 중인 앱의 경로가 가장 확실하고, 그다음은 앱이
    로그인 시 자동 실행용으로 적어 둔 Run 항목, 설치 정보, 기본 위치 순입니다.
#>
function Find-InstallDirectory {
    param([string] $Override, [object[]] $ProcessTable)

    # 이 폴더 아래에서 실행된 것은 모두 강제로 끄므로, 앱이 든 폴더만 받습니다.
    # C:\ 같은 값이 들어오면 탐색기와 이 창까지 끄게 됩니다.
    if ($Override) {
        $directory = $Override.TrimEnd('\')
        if (-not (Test-Path -LiteralPath (Join-Path $directory $script:ExecutableName) -PathType Leaf)) {
            throw ("-InstallDirectory 에 {0} 이(가) 없습니다: {1}" -f $script:ExecutableName, $directory)
        }
        return [pscustomobject]@{ Directory = $directory; Source = '-InstallDirectory' }
    }

    $running = @($ProcessTable | Where-Object { $_.Name -eq $script:ExecutableName -and $_.ExecutablePath })
    if ($running.Count -gt 0) {
        return [pscustomobject]@{ Directory = (Split-Path $running[0].ExecutablePath -Parent); Source = '실행 중인 앱' }
    }

    $runKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
    if (Test-Path $runKey) {
        $values = (Get-ItemProperty $runKey).PSObject.Properties |
            Where-Object { $_.Value -is [string] -and $_.Value -like "*$($script:ExecutableName)*" }
        foreach ($value in @($values)) {
            if ($value.Value -match '^\s*"?([^"]+?\.exe)"?') {
                $exe = $Matches[1]
                if (Test-Path -LiteralPath $exe) {
                    return [pscustomobject]@{ Directory = (Split-Path $exe -Parent); Source = '자동 실행 등록' }
                }
            }
        }
    }

    foreach ($entry in @(Get-InstalledProduct)) {
        $location = Get-Field $entry 'InstallLocation'
        if ($location -and (Test-Path -LiteralPath (Join-Path $location $script:ExecutableName))) {
            return [pscustomobject]@{ Directory = $location.TrimEnd('\'); Source = '설치 정보' }
        }
    }

    $default = Join-Path (Join-Path $env:LOCALAPPDATA 'Programs') $script:ProductName
    return [pscustomobject]@{ Directory = $default; Source = '기본 위치' }
}

function Get-InstalledProduct {
    $roots = @(
        'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*',
        'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*',
        'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*'
    )
    foreach ($root in $roots) {
        Get-ItemProperty $root -ErrorAction SilentlyContinue |
            Where-Object { (Get-Field $_ 'DisplayName') -like "$($script:ProductName)*" }
    }
}

function Get-InstalledVersionText {
    $versions = @(Get-InstalledProduct | ForEach-Object { Get-Field $_ 'DisplayVersion' } | Where-Object { $_ })
    if ($versions.Count -eq 0) { return '(설치 정보 없음)' }
    return ($versions | Sort-Object -Unique) -join ', '
}

function Get-ProcessTable {
    Get-CimInstance -ClassName Win32_Process |
        Select-Object ProcessId, ParentProcessId, Name, ExecutablePath, CommandLine
}

<#
    브리지 포트에서 대기 중인 프로세스 ID. Get-NetTCPConnection이 없는 환경을
    위해 netstat 출력으로도 찾습니다.
#>
function Get-PortOwnerId {
    param([int] $Port)
    try {
        return @(Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction Stop |
            Select-Object -ExpandProperty OwningProcess -Unique)
    }
    catch {
        Write-Verbose 'Get-NetTCPConnection을 쓸 수 없어 netstat으로 찾습니다.'
    }
    $owners = foreach ($line in @(& netstat.exe -ano -p TCP)) {
        if ($line -match ("^\s*TCP\s+\S+:{0}\s+\S+\s+LISTENING\s+(\d+)\s*$" -f $Port)) { [int]$Matches[1] }
    }
    return @($owners | Sort-Object -Unique)
}

<#
    끌 대상을 고릅니다. Electron은 본체와 같은 실행 파일로 렌더러·GPU·크래시
    보고 프로세스를 띄우므로 이름과 설치 폴더로 모두 잡힙니다.

    앱이 띄운 Chrome은 일부러 고르지 않습니다. 부모가 앱이어도 운영자가 쓰는
    브라우저이고, 설치를 막지도 않습니다.

    앱의 자동 업데이트 도우미가 이미 띄운 msiexec도 고릅니다. 다만 끄지 않고
    끝나기를 기다립니다 — 설치 도중에 끊으면 무엇이 남을지 장담할 수 없습니다.
#>
function Select-WhiskyProcess {
    param(
        [object[]] $ProcessTable,
        [string] $Directory,
        [int[]] $PortOwnerIds = @(),
        [int] $ExcludeId = $PID
    )

    foreach ($process in @($ProcessTable)) {
        if ($process.ProcessId -eq $ExcludeId) { continue }

        $reason = $null
        $commandLine = [string]$process.CommandLine
        if ($process.Name -eq $script:ExecutableName) {
            $reason = if ($commandLine -match '--type=') { '보조 프로세스' } else { '본체' }
        }
        elseif (Test-PathUnder -Path $process.ExecutablePath -Folder $Directory) {
            $reason = '설치 폴더에서 실행됨'
        }
        elseif ($commandLine -like "*$($script:AutoUpdateHelperName)*" -and
                $commandLine -like "*$($script:UserDataFolderName)*") {
            $reason = '자동 업데이트 도우미'
        }
        elseif ($process.Name -eq 'msiexec.exe' -and
                $commandLine -like "*$($script:UserDataFolderName)\$($script:AutoUpdateFolderName)\*") {
            $reason = '자동 업데이트가 시작한 설치'
        }

        if ($null -eq $reason) { continue }
        $holdsPort = $PortOwnerIds -contains [int]$process.ProcessId
        [pscustomobject]@{
            Id        = [int]$process.ProcessId
            Name      = $process.Name
            Reason    = $reason
            IsMain    = ($reason -eq '본체')
            IsHelper  = ($reason -eq '자동 업데이트 도우미')
            IsInstall = ($reason -eq '자동 업데이트가 시작한 설치')
            HoldsPort = $holdsPort
        }
    }
}

function Format-ProcessLine {
    param($Entry)
    $port = if ($Entry.HoldsPort) { ' · 브리지 포트 사용 중' } else { '' }
    return ("PID {0,-6} {1} ({2}{3})" -f $Entry.Id, $Entry.Name, $Entry.Reason, $port)
}

function Get-ForeignPortOwner {
    param([int[]] $PortOwnerIds, [object[]] $Selected, [object[]] $ProcessTable)
    $ours = @($Selected | ForEach-Object { $_.Id })
    foreach ($id in @($PortOwnerIds)) {
        if ($ours -contains $id) { continue }
        $row = @($ProcessTable | Where-Object { $_.ProcessId -eq $id }) | Select-Object -First 1
        $name = if ($row) { $row.Name } else { '(알 수 없음)' }
        [pscustomobject]@{ Id = $id; Name = $name }
    }
}

function Get-Snapshot {
    param([string] $Directory, [int] $Port)
    $table = @(Get-ProcessTable)
    $owners = @(Get-PortOwnerId -Port $Port)
    $selected = @(Select-WhiskyProcess -ProcessTable $table -Directory $Directory -PortOwnerIds $owners)
    $foreign = @(Get-ForeignPortOwner -PortOwnerIds $owners -Selected $selected -ProcessTable $table)
    return [pscustomobject]@{ Table = $table; Selected = $selected; Foreign = $foreign }
}

function Wait-Snapshot {
    param([string] $Directory, [int] $Port, [int] $TimeoutSeconds, [scriptblock] $Until)
    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
    do {
        $snapshot = Get-Snapshot -Directory $Directory -Port $Port
        if (& $Until $snapshot) { return $snapshot }
        Start-Sleep -Milliseconds 500
    } while ((Get-Date) -lt $deadline)
    return $snapshot
}

<#
    정중한 종료 요청: 창이 있으면 닫고, taskkill(강제 아님)로 WM_CLOSE를 보냅니다.
    트레이 상주 앱이라 창을 닫아도 앱 자체는 남는 경우가 많습니다. 그래서 다음
    단계의 강제 종료가 실제로 끝을 맺습니다.
#>
function Request-GracefulExit {
    [CmdletBinding(SupportsShouldProcess = $true)]
    param([object[]] $Main)
    foreach ($entry in @($Main)) {
        if (-not $PSCmdlet.ShouldProcess((Format-ProcessLine $entry), '종료 요청')) { continue }
        $process = Get-Process -Id $entry.Id -ErrorAction SilentlyContinue
        if ($null -eq $process) { continue }
        if ($process.MainWindowHandle -ne [IntPtr]::Zero) { [void]$process.CloseMainWindow() }
        # 5.1에서는 Stop 아래의 native stderr가 종료 오류가 됩니다. taskkill이 "이미
        # 끝남"이나 "강제로만 끌 수 있음"을 말해도 다음 단계가 처리하므로 여기서 멈추지 않습니다.
        $previousPreference = $ErrorActionPreference
        try {
            $ErrorActionPreference = 'Continue'
            & taskkill.exe /PID $entry.Id 2>&1 | ForEach-Object { Write-Verbose ([string]$_) }
            if ($LASTEXITCODE -ne 0) { Write-Verbose ("taskkill 종료 코드 {0}: PID {1}" -f $LASTEXITCODE, $entry.Id) }
        }
        finally {
            $ErrorActionPreference = $previousPreference
        }
    }
}

# 프로세스 트리째(/T) 끄지 않습니다. 앱이 띄운 Chrome까지 끌려가기 때문입니다.
function Stop-Forcefully {
    [CmdletBinding(SupportsShouldProcess = $true)]
    param([object[]] $Entries)
    foreach ($entry in @($Entries)) {
        if (-not $PSCmdlet.ShouldProcess((Format-ProcessLine $entry), '강제 종료')) { continue }
        try {
            Stop-Process -Id $entry.Id -Force -ErrorAction Stop
            Write-Note ("강제 종료: {0}" -f (Format-ProcessLine $entry))
        }
        catch [Microsoft.PowerShell.Commands.ProcessCommandException] {
            # 같은 예외 형식이 "그런 PID 없음"과 "권한 없음"을 함께 나릅니다.
            if ($_.FullyQualifiedErrorId -like 'NoProcessFoundForGivenId*') {
                Write-Verbose ("이미 끝났습니다: PID {0}" -f $entry.Id)
            }
            else {
                Write-Caution ("끄지 못했습니다: {0} — {1}" -f (Format-ProcessLine $entry), $_.Exception.Message)
            }
        }
        catch {
            Write-Caution ("끄지 못했습니다: {0} — {1}" -f (Format-ProcessLine $entry), $_.Exception.Message)
        }
    }
}

function Get-ReleaseUrl {
    param([string] $Repo, [string] $Tag)
    if ($Tag) {
        $normalized = if ($Tag.StartsWith('v')) { $Tag } else { "v$Tag" }
        return "https://api.github.com/repos/$Repo/releases/tags/$normalized"
    }
    return "https://api.github.com/repos/$Repo/releases/latest"
}

<#
    릴리스 응답에서 이 기계용 MSI를 고릅니다. 앱의 자동 업데이트와 같은 기준
    (src/shared/releaseSelection.ts)입니다 — 다이제스트가 없거나 주소가 이 저장소의
    릴리스 파일이 아니면 받지 않습니다.
#>
function Select-MsiAsset {
    param($Release, [string] $Repo)

    $tag = [string](Get-Field $Release 'tag_name')
    if ($tag -notmatch '^v?(\d+\.\d+\.\d+)$') {
        throw "릴리스 태그를 읽지 못했습니다: '$tag'"
    }
    $releaseVersion = $Matches[1]
    $assetName = "Whisky-Manager-$releaseVersion.msi"

    $asset = @(Get-Field $Release 'assets') | Where-Object { (Get-Field $_ 'name') -eq $assetName } |
        Select-Object -First 1
    if ($null -eq $asset) {
        throw "릴리스 $tag 에 $assetName 파일이 없습니다."
    }

    $url = [string](Get-Field $asset 'browser_download_url')
    $expectedPrefix = "https://github.com/$Repo/releases/download/"
    if (-not $url.StartsWith($expectedPrefix, [StringComparison]::OrdinalIgnoreCase)) {
        throw "내려받을 주소가 이 저장소의 릴리스 파일이 아닙니다: $url"
    }

    $digest = [string](Get-Field $asset 'digest')
    if ($digest -notmatch '^sha256:([0-9a-f]{64})$') {
        throw "$assetName 의 SHA-256 다이제스트가 릴리스에 없습니다. 검증할 수 없는 파일은 설치하지 않습니다."
    }
    $sha256 = $Matches[1]

    $size = Get-Field $asset 'size'
    if (-not ($size -is [int] -or $size -is [long]) -or $size -le 0) {
        throw "$assetName 의 크기 정보가 올바르지 않습니다."
    }

    return [pscustomobject]@{
        Version = $releaseVersion
        Name    = $assetName
        Url     = $url
        Sha256  = $sha256
        Size    = [long]$size
    }
}

function Get-Release {
    param([string] $Repo, [string] $Tag)
    # Windows PowerShell 5.1의 기본값은 GitHub가 받지 않는 TLS 1.0입니다.
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
    $headers = @{ 'User-Agent' = 'whisky-manager-updater'; 'Accept' = 'application/vnd.github+json' }
    return Invoke-RestMethod -Uri (Get-ReleaseUrl -Repo $Repo -Tag $Tag) -Headers $headers -UseBasicParsing
}

function Save-MsiAsset {
    param($Asset, [string] $Directory)

    $target = Join-Path $Directory $Asset.Name
    $partial = "$target.partial"
    $previousProgress = $ProgressPreference
    try {
        # 진행 표시줄이 켜져 있으면 5.1에서 다운로드가 수십 배 느려집니다.
        $ProgressPreference = 'SilentlyContinue'
        Invoke-WebRequest -Uri $Asset.Url -OutFile $partial -UseBasicParsing -Headers @{ 'User-Agent' = 'whisky-manager-updater' }
    }
    finally {
        $ProgressPreference = $previousProgress
    }

    $actualSize = (Get-Item -LiteralPath $partial).Length
    if ($actualSize -ne $Asset.Size) {
        Remove-Item -LiteralPath $partial -Force
        throw ("받은 파일 크기({0})가 릴리스에 적힌 크기({1})와 다릅니다." -f $actualSize, $Asset.Size)
    }
    $actualHash = (Get-FileHash -LiteralPath $partial -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($actualHash -ne $Asset.Sha256) {
        Remove-Item -LiteralPath $partial -Force
        throw "받은 파일의 SHA-256이 릴리스와 다릅니다. 파일을 지웠습니다."
    }

    Move-Item -LiteralPath $partial -Destination $target -Force
    return $target
}

function Get-MsiExitMeaning {
    param([int] $Code)
    $meanings = @{
        0    = '성공'
        3010 = '성공 — 다시 시작해야 마무리되는 파일이 있습니다'
        1602 = '사용자가 취소했습니다'
        1603 = '설치 중 치명적 오류 — 로그에서 "Return value 3" 앞부분을 보세요'
        1618 = '다른 설치가 진행 중입니다 — 잠시 뒤 다시 실행하세요'
        1619 = 'MSI 파일을 열지 못했습니다 — 파일이 깨졌거나 경로가 틀렸습니다'
        1625 = '정책으로 설치가 막혀 있습니다'
        1638 = '같은 제품의 다른 버전이 이미 설치되어 있습니다'
        1925 = '권한이 부족합니다'
    }
    if ($meanings.ContainsKey($Code)) { return $meanings[$Code] }
    return '알 수 없는 코드 — 설치 로그를 확인하세요'
}

function Test-InstallSucceeded {
    param([int] $Code)
    return ($Code -eq 0 -or $Code -eq 3010)
}

function Invoke-MsiInstall {
    param([string] $Path, [string] $LogPath)
    $arguments = @('/i', ('"{0}"' -f $Path), '/qn', '/norestart', '/l*v', ('"{0}"' -f $LogPath))
    $process = Start-Process -FilePath 'msiexec.exe' -ArgumentList $arguments -WorkingDirectory $env:TEMP -PassThru
    # 5.1은 핸들을 한 번 읽어 두지 않으면 끝난 뒤 ExitCode가 비어 있을 때가 있습니다.
    [void]$process.Handle
    $process.WaitForExit()
    return [int]$process.ExitCode
}

function Test-Administrator {
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
    $principal = New-Object Security.Principal.WindowsPrincipal($identity)
    return $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

# 함수만 불러 확인할 때(. .\Update-WhiskyManager.ps1)는 여기서 멈춥니다.
if ($MyInvocation.InvocationName -eq '.') { return }

# --------------------------------------------------------------------------

$isDryRun = [bool]$WhatIfPreference

Write-Host ''
Write-Host 'Whisky Manager 수동 업데이트 — 종료 · 정리 · 설치' -ForegroundColor White
Write-Host '----------------------------------------------------'
if ($isDryRun) {
    Write-Host '미리 보기(-WhatIf)입니다. 아무것도 끄거나 설치하지 않습니다.' -ForegroundColor Yellow
}

try {
    if ($MsiPath -and $Version) {
        Write-FailureAndExit '-MsiPath 와 -Version 은 함께 쓸 수 없습니다.'
    }
    if ($MsiPath) {
        if (-not (Test-Path -LiteralPath $MsiPath -PathType Leaf)) {
            Write-FailureAndExit "MSI 파일을 찾지 못했습니다: $MsiPath"
        }
        if ([IO.Path]::GetExtension($MsiPath) -ne '.msi') {
            Write-FailureAndExit "MSI 파일이 아닙니다: $MsiPath"
        }
        # .Path는 UNC 경로에 공급자 접두어를 붙여 msiexec가 열지 못합니다.
        $MsiPath = (Resolve-Path -LiteralPath $MsiPath).ProviderPath
    }

    $userData = Join-Path $env:APPDATA $script:UserDataFolderName
    # 5.1의 프로세스 작업 폴더는 cd를 따라가지 않으므로 PowerShell 기준으로 풉니다.
    $resolvedWork = $PSCmdlet.GetUnresolvedProviderPathFromPSPath($WorkDirectory)
    if ((Test-PathUnder -Path $resolvedWork -Folder $userData) -or $resolvedWork.TrimEnd('\') -ieq $userData) {
        Write-FailureAndExit '작업 폴더를 사용자 데이터 폴더 안에 둘 수 없습니다.' @("-WorkDirectory 를 다른 곳으로 지정하세요: $userData 바깥")
    }

    if (Test-Administrator) {
        Write-Caution '관리자 권한으로 실행 중입니다. 이 MSI는 지금 계정에 설치됩니다.'
        Write-Caution '앱을 쓰는 계정과 다른 관리자 계정이라면 창을 닫고 그 계정의 일반 PowerShell에서 다시 실행하세요.'
    }

    Write-Step '설치 위치와 실행 중인 앱 찾기'
    $snapshot = Get-Snapshot -Directory '' -Port $BridgePort
    $install = Find-InstallDirectory -Override $InstallDirectory -ProcessTable $snapshot.Table
    Write-Ok ("{0} ({1})" -f $install.Directory, $install.Source)
    Write-Note ("설치된 버전: {0}" -f (Get-InstalledVersionText))

    $snapshot = Get-Snapshot -Directory $install.Directory -Port $BridgePort
    if ($snapshot.Selected.Count -eq 0) {
        Write-Ok '실행 중인 Whisky Manager가 없습니다.'
    }
    else {
        foreach ($entry in $snapshot.Selected) { Write-Note (Format-ProcessLine $entry) }
    }

    Write-Step '앱 종료'
    # 도우미부터 끕니다. 앱이 끝나는 순간 도우미가 자기 설치를 시작하거나, 이 스크립트가
    # 설치한 뒤에 예전 앱을 다시 켜기 때문입니다.
    $helpers = @($snapshot.Selected | Where-Object { $_.IsHelper })
    if ($helpers.Count -gt 0) {
        if (-not $isDryRun) { Write-Note '자동 업데이트 도우미를 먼저 끕니다.' }
        Stop-Forcefully -Entries $helpers
    }
    if (@($snapshot.Selected | Where-Object { $_.IsInstall }).Count -gt 0) {
        if ($isDryRun) {
            Write-Note '자동 업데이트가 시작한 설치가 진행 중입니다. 실제 실행에서는 끝날 때까지 기다립니다.'
        }
        else {
            Write-Note ("자동 업데이트가 시작한 설치가 끝나기를 최대 {0}초 기다립니다." -f $script:HelperInstallWaitSeconds)
            $snapshot = Wait-Snapshot -Directory $install.Directory -Port $BridgePort `
                -TimeoutSeconds $script:HelperInstallWaitSeconds -Until { param($s) @($s.Selected | Where-Object { $_.IsInstall }).Count -eq 0 }
            if (@($snapshot.Selected | Where-Object { $_.IsInstall }).Count -gt 0) {
                Write-FailureAndExit '자동 업데이트가 시작한 설치가 끝나지 않습니다.' (@($snapshot.Selected | Where-Object { $_.IsInstall } | ForEach-Object { Format-ProcessLine $_ }) + @(
                    '몇 분 뒤 다시 실행하세요. 계속되면 컴퓨터를 다시 시작한 뒤 실행하세요.'
                ))
            }
            Write-Ok '그 설치가 끝났습니다.'
        }
    }

    $main = @($snapshot.Selected | Where-Object { $_.IsMain })
    if ($main.Count -gt 0 -and $GracefulTimeoutSeconds -gt 0) {
        Request-GracefulExit -Main $main
        if (-not $isDryRun) {
            Write-Note ("종료를 요청했습니다. 최대 {0}초 기다립니다." -f $GracefulTimeoutSeconds)
            $snapshot = Wait-Snapshot -Directory $install.Directory -Port $BridgePort `
                -TimeoutSeconds $GracefulTimeoutSeconds -Until { param($s) @($s.Selected | Where-Object { $_.IsMain }).Count -eq 0 }
        }
    }
    $remaining = @($snapshot.Selected | Where-Object { -not $_.IsInstall -and -not ($isDryRun -and $_.IsHelper) })
    if ($remaining.Count -gt 0) {
        if (-not $isDryRun) { Write-Note '남은 프로세스를 강제로 끕니다.' }
        Stop-Forcefully -Entries $remaining
    }
    elseif (-not $isDryRun) {
        Write-Ok '끌 것이 없습니다.'
    }

    Write-Step '남은 것이 없는지 확인'
    if ($isDryRun) {
        Write-Note '미리 보기에서는 확인을 건너뜁니다.'
    }
    else {
        $snapshot = Wait-Snapshot -Directory $install.Directory -Port $BridgePort `
            -TimeoutSeconds $script:ExitAfterKillSeconds -Until { param($s) $s.Selected.Count -eq 0 -and $s.Foreign.Count -eq 0 }
        if ($snapshot.Selected.Count -gt 0) {
            Write-FailureAndExit '끄지 못한 프로세스가 남아 있습니다.' (@($snapshot.Selected | ForEach-Object { Format-ProcessLine $_ }) + @(
                '작업 관리자에서 위 PID를 직접 끝내거나, 다른 계정이 띄운 것이면 그 계정에서 끄세요.'
            ))
        }
        if ($snapshot.Foreign.Count -gt 0) {
            Write-FailureAndExit ("브리지 포트 {0}을(를) 다른 프로그램이 쓰고 있습니다." -f $BridgePort) (@($snapshot.Foreign | ForEach-Object { "PID {0} {1}" -f $_.Id, $_.Name }) + @(
                'Whisky Manager가 아니라서 끄지 않았습니다. 이대로면 새 버전이 확장 프로그램과 연결하지 못합니다.',
                '그 프로그램을 끈 뒤 다시 실행하세요.'
            ))
        }
        Write-Ok ("Whisky Manager 프로세스 없음 · 포트 {0} 비어 있음" -f $BridgePort)
    }

    Write-Step '설치 파일 준비'
    if ($MsiPath) {
        Write-Ok ("지정한 파일: {0}" -f $MsiPath)
    }
    else {
        $release = Get-Release -Repo $Repository -Tag $Version
        $asset = Select-MsiAsset -Release $release -Repo $Repository
        Write-Note ("릴리스 {0} — {1} ({2:N1} MB)" -f $asset.Version, $asset.Name, ($asset.Size / 1MB))
        if ($PSCmdlet.ShouldProcess($asset.Url, '내려받기')) {
            if (-not (Test-Path -LiteralPath $resolvedWork)) {
                New-Item -ItemType Directory -Path $resolvedWork -Force | Out-Null
            }
            $MsiPath = Save-MsiAsset -Asset $asset -Directory $resolvedWork
            Write-Ok ("받았고 SHA-256이 일치합니다: {0}" -f $MsiPath)
        }
        else {
            $MsiPath = Join-Path $resolvedWork $asset.Name
        }
    }

    Write-Step '설치'
    $logPath = Join-Path $resolvedWork ("install-{0}.log" -f (Get-KstStamp))
    if ($PSCmdlet.ShouldProcess($MsiPath, 'msiexec 무인 설치')) {
        if (-not (Test-Path -LiteralPath $resolvedWork)) {
            New-Item -ItemType Directory -Path $resolvedWork -Force | Out-Null
        }
        Write-Note '조용히 설치합니다. 1~2분 걸릴 수 있습니다.'
        $exitCode = Invoke-MsiInstall -Path $MsiPath -LogPath $logPath
        $meaning = Get-MsiExitMeaning -Code $exitCode
        if (-not (Test-InstallSucceeded -Code $exitCode)) {
            Write-FailureAndExit ("msiexec 종료 코드 {0} — {1}" -f $exitCode, $meaning) @("설치 로그: $logPath") -Code $exitCode
        }
        Write-Ok ("msiexec 종료 코드 {0} — {1}" -f $exitCode, $meaning)
        Write-Note ("설치 로그: {0}" -f $logPath)
        Write-Note ("설치된 버전: {0}" -f (Get-InstalledVersionText))
    }

    $executable = Join-Path $install.Directory $script:ExecutableName
    if ($Start) {
        Write-Step '앱 다시 켜기'
        if ($PSCmdlet.ShouldProcess($executable, '실행')) {
            if (-not (Test-Path -LiteralPath $executable)) {
                Write-FailureAndExit "설치 뒤 실행 파일을 찾지 못했습니다: $executable" @(
                    '설치 위치가 바뀌었을 수 있습니다. 시작 메뉴에서 Whisky Manager를 직접 켜세요.'
                )
            }
            Start-Process -FilePath $executable -WorkingDirectory $env:TEMP
            $snapshot = Wait-Snapshot -Directory $install.Directory -Port $BridgePort `
                -TimeoutSeconds $script:RelaunchWaitSeconds -Until { param($s) @($s.Selected | Where-Object { $_.IsMain }).Count -gt 0 }
            if (@($snapshot.Selected | Where-Object { $_.IsMain }).Count -eq 0) {
                Write-Caution ("{0}초 안에 앱 프로세스가 보이지 않습니다. 시작 메뉴에서 직접 켜 보세요." -f $script:RelaunchWaitSeconds)
            }
            else {
                Write-Ok '앱이 켜졌습니다. 트레이 아이콘이 뜨는 데 수집 저장소 준비로 시간이 걸릴 수 있습니다.'
            }
        }
    }

    Write-Host ''
    if ($isDryRun) {
        Write-Host '미리 보기 끝. -WhatIf 없이 다시 실행하면 위 내용대로 진행합니다.' -ForegroundColor Green
    }
    else {
        Write-Host '끝났습니다.' -ForegroundColor Green
        if (-not $Start) {
            Write-Host '  시작 메뉴에서 Whisky Manager를 켜거나, 다음에 로그인할 때 저절로 켜집니다.' -ForegroundColor White
        }
        Write-Host ("  사용자 데이터({0})는 건드리지 않았습니다." -f $userData) -ForegroundColor White
    }
    Write-Host ''
    exit 0
}
catch {
    Write-FailureAndExit $_.Exception.Message
}
