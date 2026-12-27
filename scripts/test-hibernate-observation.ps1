#requires -Version 7.2
# Synthetic records validate the reader only. They can never count as an installed run.
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot/lib/hibernate-observation.ps1"
$entry = @'
<Event xmlns="http://schemas.microsoft.com/win/2004/08/events/event">
<System><Provider Name="Microsoft-Windows-Kernel-Power"/><EventID>42</EventID><EventRecordID>101</EventRecordID></System>
<EventData><Data Name="TargetState">5</Data><Data Name="EffectiveState">5</Data></EventData>
</Event>
'@
$resume = @'
<Event xmlns="http://schemas.microsoft.com/win/2004/08/events/event">
<System><Provider Name="Microsoft-Windows-Power-Troubleshooter"/><EventID>1</EventID><EventRecordID>109</EventRecordID></System>
<EventData><Data Name="SleepTime">2026-12-27T04:01:00.0000000Z</Data><Data Name="WakeTime">2026-12-27T04:02:00.0000000Z</Data>
<Data Name="TargetState">5</Data><Data Name="EffectiveState">5</Data><Data Name="WakeSourceText">private</Data></EventData>
</Event>
'@
$snapshot = @{ processId=24; started='t1'; binary='binary'; original='fixture'; modified='t2' }
$interval = @{ Start=[DateTimeOffset]'2026-12-27T04:00:00Z'; End=[DateTimeOffset]'2026-12-27T04:03:00Z' }
$good = Confirm-HibernateObservation -Before $snapshot -After $snapshot -Events @($entry,$resume) @interval
if ($good.effectiveState -ne 5 -or $good.resumeId -ne 109 -or $good.entryId -ne 101 -or
    $good.wakeUtc -ne '2026-12-27T04:02:00.0000000Z' -or ($good | ConvertTo-Json) -match 'private') {
    throw 'Incorrect cycle summary'
}
function Assert-RejectedObservation($Records, $Reason, $Sample=$snapshot) {
    try {
        $null = Confirm-HibernateObservation -Before $snapshot -After $Sample -Events $Records @interval
    } catch {
        if ($_.Exception.Message -notlike "*$Reason*") { throw }
        return
    }
    throw "Failed to reject $Reason"
}
Assert-RejectedObservation @($entry) 'exactly one'
Assert-RejectedObservation @($entry,$resume,$resume) 'exactly one'
Assert-RejectedObservation @($resume,$entry) 'sequence'
Assert-RejectedObservation @($entry,$resume.Replace('109','101')) 'sequence'
Assert-RejectedObservation @($entry.Replace('>5<','>4<'),$resume) 'S4'
Assert-RejectedObservation @($entry,$resume.Replace('EffectiveState">5','EffectiveState">4')) 'S4'
Assert-RejectedObservation @($entry,$resume.Replace('04:01','03:59')) 'interval'
Assert-RejectedObservation @($entry,$resume.Replace('04:02','04:01')) 'interval'
Assert-RejectedObservation @($entry,$resume.Replace('04:02','04:04')) 'interval'
foreach ($key in $snapshot.Keys) {
    $changed = $snapshot.Clone()
    $changed[$key] = if ($key -eq 'processId') { 25 } else { 'changed' }
    Assert-RejectedObservation @($entry,$resume) "missing $key" $changed
}
Write-Output 'Passed the synthetic S4 reader test and 14 rejection cases. No real power action exercised.'
