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
