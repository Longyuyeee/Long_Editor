# Only the two relevant event records. Do not keep device names, paths or wake sources.
function Confirm-HibernateObservation {
    param(
        [Parameter(Mandatory)][string[]]$Events,
        [Parameter(Mandatory)][DateTimeOffset]$Start,
        [Parameter(Mandatory)][DateTimeOffset]$End,
        [Parameter(Mandatory)][System.Collections.IDictionary]$Before,
        [Parameter(Mandatory)][System.Collections.IDictionary]$After
    )
    foreach ($key in 'processId','started','binary','original','modified') {
        if (!$Before[$key] -or $Before[$key] -cne $After[$key]) { throw "Changed or missing $key" }
    }
    if ($Events.Count -ne 2) { throw 'Expected exactly one hibernate and resume pair' }
    [xml]$entry = $Events[0]
    [xml]$resume = $Events[1]
    if ($entry.Event.System.Provider.Name -cne 'Microsoft-Windows-Kernel-Power' -or
        $entry.Event.System.EventID -ne '42' -or
        $resume.Event.System.Provider.Name -cne 'Microsoft-Windows-Power-Troubleshooter' -or
        $resume.Event.System.EventID -ne '1' -or
        [long]$entry.Event.System.EventRecordID -le 0 -or
        [long]$resume.Event.System.EventRecordID -le [long]$entry.Event.System.EventRecordID) {
        throw 'Wrong power event sequence'
    }
    foreach ($record in $entry,$resume) {
        $fields = @{}
        foreach ($field in $record.Event.EventData.Data) { $fields.Add($field.Name, $field.InnerText) }
        # SYSTEM_POWER_STATE in winnt.h. Sleeping3 is 4 and Hibernate is 5.
        if ($fields.TargetState -ne '5' -or $fields.EffectiveState -ne '5') { throw 'Expected S4 hibernation' }
    }
    $sleep = [DateTimeOffset]::Parse($fields.SleepTime, [cultureinfo]::InvariantCulture)
    $wake = [DateTimeOffset]::Parse($fields.WakeTime, [cultureinfo]::InvariantCulture)
    if ($sleep -lt $Start -or $wake -le $sleep -or $wake -gt $End) { throw 'Cycle outside measured interval' }
    [ordered]@{
        entryId = [long]$entry.Event.System.EventRecordID
        resumeId = [long]$resume.Event.System.EventRecordID
        effectiveState = 5
        sleepUtc = $sleep.UtcDateTime.ToString('o')
        wakeUtc = $wake.UtcDateTime.ToString('o')
    }
}

# Observe only a caller-verified installation and the unchanged synthetic file.
function Watch-ReviewedHibernateCycle {
    param(
        [Parameter(Mandatory)][int]$EditorProcess,
        [Parameter(Mandatory)][string]$Fixture,
        [Parameter(Mandatory)][string]$ReviewedVersion,
        [Parameter(Mandatory)][pscustomobject]$Package
    )
    $installerHash = $Package.installer
    $sample = "# 出差安排`n`n周五出发，请核实车次。`n"
    $sampleHash = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData([Text.Encoding]::UTF8.GetBytes($sample)))

    function Get-ReviewSnapshot {
        $editor = Get-Process -Id $EditorProcess
        if ($editor.ProcessName -ne 'tauri-app' -or $editor.MainModule.FileVersionInfo.ProductVersion -notmatch ('^' + [regex]::Escape($ReviewedVersion) + '(\.0)?$')) {
            throw 'Wrong application or version'
        }
        $binary = (Get-FileHash -LiteralPath $editor.Path -Algorithm SHA256).Hash.ToLowerInvariant()
        if ($binary -cne $package.payload) { throw 'Installed application does not match installer' }
        $note = Get-Item -LiteralPath $Fixture
        if ($note.Name -cne '出差安排.markdown' -or $note.Length -ne [Text.Encoding]::UTF8.GetByteCount($sample) -or
            (Get-FileHash -LiteralPath $note.FullName -Algorithm SHA256).Hash -cne $sampleHash) {
            throw 'Expected the original synthetic note, unchanged on disk'
        }
        if ($editor.HasExited) { throw 'Editor exited' }
        [ordered]@{
            processId = $editor.Id
            started = $editor.StartTime.ToUniversalTime().ToString('o')
            binary = $binary
            original = $sampleHash
            modified = $note.LastWriteTimeUtc.ToString('o')
        }
    }

    $before = Get-ReviewSnapshot
    $cursor = (Get-WinEvent -LogName System -MaxEvents 1).RecordId
    $start = [DateTimeOffset]::UtcNow
    $null = Read-Host '只在隔离测试机手动休眠。唤醒后先不要保存，核对草稿，再回此终端按回车'
    $after = Get-ReviewSnapshot
    $end = [DateTimeOffset]::UtcNow
    $filter = "*[System[(EventRecordID > $cursor) and ((Provider[@Name='Microsoft-Windows-Kernel-Power'] and EventID=42) or (Provider[@Name='Microsoft-Windows-Power-Troubleshooter'] and EventID=1))]]"
    $events = @(Get-WinEvent -LogName System -FilterXPath $filter -Oldest | ForEach-Object { $_.ToXml() })
    $cycle = Confirm-HibernateObservation -Events $events -Start $start -End $end -Before $before -After $after
    [ordered]@{
        observation = 'power-cycle-and-unchanged-disk-only'
        build = $package.buildRun
        commit = $package.commit
        format = $package.format
        installer = $installerHash
        windows = [Environment]::OSVersion.Version.ToString()
        start = $start.ToString('o')
        end = $end.ToString('o')
        before = $before
        after = $after
        cycle = $cycle
    } | ConvertTo-Json -Depth 4
}
