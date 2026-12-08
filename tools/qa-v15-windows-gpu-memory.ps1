param(
    [Parameter(Mandatory)][string] $CampaignFile,
    [Parameter(Mandatory)][ValidateSet('A','B')][string] $Arm,
    [ValidateRange(0,2147483647)][int] $AfterRow = 0,
    [switch] $CheckCurrent
)

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
$studyRoot = (Resolve-Path -LiteralPath (Join-Path $repoRoot 'reports/local/v15-stage17-20261208')).Path
$campaignPath = (Resolve-Path -LiteralPath $CampaignFile).Path
$caseFolder = Split-Path -Parent $campaignPath
if ([IO.Path]::GetFileName($campaignPath) -ne 'campaign.json' -or
    (Split-Path -Parent $caseFolder) -ne $studyRoot -or
    [IO.Path]::GetFileName($caseFolder) -notmatch '^(main|compact)-7-[0-9]+$') {
    throw 'Expected an isolated stage-17 QA campaign file'
}
$caseRecord = Get-Content -LiteralPath $campaignPath -Raw -Encoding UTF8 | ConvertFrom-Json
if ($caseRecord.release.appBuildId -notlike '3dc90c9100d6*' -or $caseRecord.seed -ne 7) {
    throw 'Unexpected application or seed'
}

function Read-GameGpuMemory($GameProcessIds) {
    $validIds = @($GameProcessIds | ForEach-Object { [int]$_ } | Where-Object { $_ -gt 0 } | Sort-Object -Unique)
    if (-not $validIds.Count) { throw 'No QA process IDs' }
    $clause = ($validIds | ForEach-Object { 'ProcessId=' + $_ }) -join ' OR '
    $gpu = @(Get-CimInstance -ClassName Win32_Process -Filter ("Name='chrome.exe' AND (" + $clause + ')') |
        Where-Object { $_.CommandLine -match '(?:^|\s)--type=gpu-process(?:\s|$)' })
    if ($gpu.Count -ne 1) { throw 'Expected one GPU process in this QA browser group' }
    $gpuId = [int]$gpu[0].ProcessId
    $instance = '\GPU Process Memory(pid_' + $gpuId + '_*)\'
    $csvFile = Join-Path $caseFolder ('gpu-counter-' + [Guid]::NewGuid().ToString('N') + '.csv')
    try {
        & typeperf.exe ($instance + 'Dedicated Usage') ($instance + 'Shared Usage') -si 1 -sc 1 -f CSV -o $csvFile | Out-Null
        if ($LASTEXITCODE -ne 0) { throw ('typeperf failed, code '+$LASTEXITCODE) }
        $samples = @(Import-Csv -LiteralPath $csvFile)
    } finally {
        if (Test-Path -LiteralPath $csvFile -PathType Leaf) { Remove-Item -LiteralPath $csvFile }
    }
    if ($samples.Count -ne 1) { throw 'Expected one formatted GPU process memory sample' }
    $adapterValues = @{}
    foreach ($cell in $samples[0].PSObject.Properties) {
        if ($cell.Name -notmatch '(?i)\\GPU Process Memory\(pid_(\d+)_(.+?)\)\\(Dedicated Usage|Shared Usage)$') { continue }
        if ([int]$Matches[1] -ne $gpuId) { throw 'Unexpected GPU process ID' }
        $adapter = $Matches[2]
        $field = $Matches[3]
        if (-not $adapterValues.ContainsKey($adapter)) { $adapterValues[$adapter] = @{} }
        $value = [double]::Parse($cell.Value, [Globalization.CultureInfo]::InvariantCulture)
        if ($value -lt 0 -or [double]::IsNaN($value)) { throw 'Invalid GPU memory counter' }
        $adapterValues[$adapter][$field] = [int64]$value
    }
    if (-not $adapterValues.Count) { throw 'No adapter counter for the QA GPU process' }
    foreach ($counter in $adapterValues.Values) {
        if ($counter.Count -ne 2) { throw 'Dedicated or shared GPU memory counter missing' }
    }
    [pscustomobject]@{ atUtc = [DateTimeOffset]::UtcNow.ToString('o'); gpuProcess = $gpuId; adapters = $adapterValues }
}

$startLabel = if ($CheckCurrent) { 'title' } else { 'pair-' + $Arm + '-start-memory' }
$endLabel = 'pair-' + $Arm + '-end-memory'
$deadline = [DateTimeOffset]::UtcNow.AddMinutes(55)
do {
    $row = $caseRecord.rows | Select-Object -Skip $AfterRow | Where-Object label -eq $startLabel | Select-Object -Last 1
    if ($row) { break }
    if ([DateTimeOffset]::UtcNow -ge $deadline) { throw ('Timed out waiting for ' + $startLabel) }
    Start-Sleep -Seconds 3
    $caseRecord = Get-Content -LiteralPath $campaignPath -Raw -Encoding UTF8 | ConvertFrom-Json
} while ($true)
if ($CheckCurrent) {
    Read-GameGpuMemory $row.system.pids | ConvertTo-Json -Depth 5 -Compress
    exit 0
}
if ($caseRecord.rows | Select-Object -Skip $AfterRow | Where-Object label -eq $endLabel) { throw 'This window has already finished' }
$markerTime = (Get-Item -LiteralPath $campaignPath).LastWriteTimeUtc
foreach ($offset in @(45,75)) {
    $remaining = $markerTime.AddSeconds($offset) - [DateTime]::UtcNow
    if ($remaining.TotalMilliseconds -gt 0) { Start-Sleep -Milliseconds ([int][Math]::Ceiling($remaining.TotalMilliseconds)) }
    $caseRecord = Get-Content -LiteralPath $campaignPath -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($caseRecord.rows | Select-Object -Skip $AfterRow | Where-Object label -eq $endLabel) { throw 'The campaign window ended before this sample' }
    $counts = Read-GameGpuMemory $row.system.pids
    [pscustomobject]@{ arm=$Arm; startLabel=$startLabel; gateUtc=$markerTime.ToString('o');
        offsetSeconds=([DateTime]::UtcNow - $markerTime).TotalSeconds; counters=$counts } |
        ConvertTo-Json -Depth 6 -Compress
}
