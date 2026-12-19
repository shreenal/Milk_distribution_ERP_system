# Delete all data in milk_distribution and set every id counter back to 1.
# _prisma_migrations is kept, so the migration history stays correct.
# The script makes a backup first and stops if the backup fails.

[CmdletBinding()]
param(
    [string]$EnvFile = '',

    [string]$BackupDir = 'D:\Milk_distribution_backups',

    # The reset deletes all data. This switch is the confirmation.
    [switch]$Confirm
)

$ErrorActionPreference = 'Stop'

function Fail {
    param([string]$Message)

    Write-Host "FAILED: $Message"
    exit 1
}

if (-not $Confirm) {
    Write-Host 'This script deletes ALL data in milk_distribution.'
    Write-Host 'Run it again with -Confirm to continue.'
    exit 2
}

$serverRoot = Split-Path -Parent $PSScriptRoot

if ([string]::IsNullOrWhiteSpace($EnvFile)) {
    $EnvFile = Join-Path $serverRoot '.env'
}

if (-not (Test-Path $EnvFile)) {
    Fail "env file not found: $EnvFile"
}

# --- Read DATABASE_URL -------------------------------------------------------

$databaseUrl = $null

foreach ($line in Get-Content $EnvFile) {
    if ($line -match '^\s*DATABASE_URL\s*=\s*(.+?)\s*$') {
        $databaseUrl = $Matches[1].Trim('"').Trim("'")
        break
    }
}

if ([string]::IsNullOrWhiteSpace($databaseUrl)) {
    Fail "DATABASE_URL is missing in $EnvFile"
}

$uri = [System.Uri]$databaseUrl
$userInfo = [System.Uri]::UnescapeDataString($uri.UserInfo)
$separator = $userInfo.IndexOf(':')

if ($separator -lt 1) {
    Fail 'DATABASE_URL has no user name or password'
}

$dbUser = $userInfo.Substring(0, $separator)
$dbPassword = $userInfo.Substring($separator + 1)
$dbHost = $uri.Host
$dbPort = if ($uri.Port -gt 0) { $uri.Port } else { 5432 }
$dbName = $uri.AbsolutePath.Trim('/')

if ($dbName -ne 'milk_distribution') {
    Fail "This script resets milk_distribution only. Found: $dbName"
}

$env:PGPASSWORD = $dbPassword
$env:PGHOST = $dbHost
$env:PGPORT = "$dbPort"
$env:PGUSER = $dbUser

function Find-PgTool {
    param([string]$Name)

    $candidates = @(
        "C:\Program Files\PostgreSQL\17\bin\$Name.exe",
        "C:\Program Files\PostgreSQL\16\bin\$Name.exe",
        "C:\Program Files\PostgreSQL\15\bin\$Name.exe"
    )

    foreach ($candidate in $candidates) {
        if (Test-Path $candidate) {
            return $candidate
        }
    }

    $command = Get-Command $Name -ErrorAction SilentlyContinue

    if ($command) {
        return $command.Source
    }

    Fail "$Name.exe not found. Install the PostgreSQL client tools."
}

$psql = Find-PgTool 'psql'

# --- Backup first ------------------------------------------------------------

Write-Host 'Step 1: backup before the reset.'

& (Join-Path $PSScriptRoot 'backup-database.ps1') -BackupDir $BackupDir

if ($LASTEXITCODE -ne 0) {
    Fail 'the backup failed, so the reset did not run'
}

# --- Build the TRUNCATE statement -------------------------------------------

Write-Host 'Step 2: find the data tables.'

$tables = & $psql --dbname $dbName --no-psqlrc --tuples-only --no-align --command `
    "SELECT tablename FROM pg_catalog.pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations' ORDER BY tablename;"

if ($LASTEXITCODE -ne 0) {
    Fail 'cannot list the tables'
}

$tableNames = @($tables | ForEach-Object { $_.Trim() } | Where-Object { $_ -ne '' })

if ($tableNames.Count -eq 0) {
    Fail 'no data tables found'
}

$quoted = $tableNames | ForEach-Object { 'public."{0}"' -f $_ }
$truncateSql = 'TRUNCATE TABLE {0} RESTART IDENTITY CASCADE;' -f ($quoted -join ', ')

Write-Host "Tables to empty: $($tableNames.Count). _prisma_migrations is kept."

# --- Reset -------------------------------------------------------------------

Write-Host 'Step 3: delete the data and restart the id counters.'

$sqlFile = Join-Path ([System.IO.Path]::GetTempPath()) 'milk_reset.sql'
$script = @"
BEGIN;
$truncateSql
COMMIT;
"@

Set-Content -Path $sqlFile -Value $script -Encoding utf8

& $psql --dbname $dbName --no-psqlrc --set ON_ERROR_STOP=1 --file $sqlFile

$resetExit = $LASTEXITCODE

Remove-Item $sqlFile -Force

if ($resetExit -ne 0) {
    Fail "the reset failed (code $resetExit). The backup is in $BackupDir"
}

# --- Check -------------------------------------------------------------------

Write-Host 'Step 4: check the result.'

$check = & $psql --dbname $dbName --no-psqlrc --tuples-only --no-align --command `
    "SELECT (SELECT count(*) FROM _prisma_migrations) AS migrations, (SELECT coalesce(sum(n_live_tup), 0) FROM pg_stat_user_tables WHERE relname <> '_prisma_migrations') AS rows;"

if ($LASTEXITCODE -ne 0) {
    Fail 'cannot read the result'
}

$parts = ($check.Trim() -split '\|')
$migrations = [int]$parts[0]
$rows = [int64]$parts[1]

$sequences = & $psql --dbname $dbName --no-psqlrc --tuples-only --no-align --command `
    "SELECT count(*) FROM pg_sequences WHERE schemaname = 'public' AND last_value IS NOT NULL;"

$usedSequences = [int]$sequences.Trim()

Write-Host ''
Write-Host "Migrations kept: $migrations"
Write-Host "Rows left (estimate): $rows"
Write-Host "Id counters that are not at 1: $usedSequences"

if ($migrations -eq 0) {
    Fail 'the migration history is empty'
}

if ($rows -ne 0) {
    Fail 'some rows are still in the database'
}

if ($usedSequences -ne 0) {
    Fail 'some id counters are not back at 1'
}

Write-Host ''
Write-Host 'RESET PASSED: all data tables are empty and every id counter starts at 1.'

exit 0
