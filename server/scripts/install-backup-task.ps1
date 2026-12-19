# Register the daily backup task in Windows Task Scheduler.
# Run this script again after you move the project folder.

[CmdletBinding()]
param(
    [string]$TaskName = 'Milk Distribution DB Backup',
    [string]$Time = '02:00',
    [ValidateSet('CurrentUser', 'SYSTEM')]
    [string]$RunAs = 'CurrentUser'
)

$ErrorActionPreference = 'Stop'

$wrapper = Join-Path $PSScriptRoot 'backup-database.cmd'

if (-not (Test-Path $wrapper)) {
    throw "wrapper not found: $wrapper"
}

$action = New-ScheduledTaskAction -Execute $wrapper -WorkingDirectory $PSScriptRoot
$trigger = New-ScheduledTaskTrigger -Daily -At $Time
$settings = New-ScheduledTaskSettingsSet `
    -StartWhenAvailable `
    -ExecutionTimeLimit (New-TimeSpan -Hours 1) `
    -MultipleInstances IgnoreNew

if ($RunAs -eq 'SYSTEM') {
    Register-ScheduledTask `
        -TaskName $TaskName `
        -Action $action `
        -Trigger $trigger `
        -Settings $settings `
        -User 'SYSTEM' `
        -RunLevel Highest `
        -Force | Out-Null
} else {
    Register-ScheduledTask `
        -TaskName $TaskName `
        -Action $action `
        -Trigger $trigger `
        -Settings $settings `
        -Force | Out-Null
}

$task = Get-ScheduledTask -TaskName $TaskName
$info = Get-ScheduledTaskInfo -TaskName $TaskName

Write-Host "Task registered: $TaskName"
Write-Host "Runs as: $($task.Principal.UserId)"
Write-Host "Daily at: $Time"
Write-Host "Next run: $($info.NextRunTime)"
