# Restore a pg_dump file into a scratch database and check the result.
# This script never writes to milk_distribution.
# It only uses database names that start with milk_distribution_restore_.

[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [string]$DumpFile,

    [string]$ScratchDatabase = 'milk_distribution_restore_test',

    [string]$EnvFile = '',

    [switch]$Keep
)

$ErrorActionPreference = 'Stop'

$serverRoot = Split-Path -Parent $PSScriptRoot

if ([string]::IsNullOrWhiteSpace($EnvFile)) {
    $EnvFile = Join-Path $serverRoot '.env'
}

function Fail {
    param([string]$Message)

    Write-Host "FAILED: $Message"
    exit 1
}

# --- Safety checks -----------------------------------------------------------

$sourceName = 'milk_distribution'
$scratchPattern = '^milk_distribution_restore_[a-z0-9_]+$'

if (-not (Test-Path $DumpFile)) {
    Fail "dump file not found: $DumpFile"
}

if ($ScratchDatabase -notmatch $scratchPattern) {
    Fail "scratch database name must match $scratchPattern. Found: $ScratchDatabase"
}

# --- Read DATABASE_URL -------------------------------------------------------

if (-not (Test-Path $EnvFile)) {
    Fail "env file not found: $EnvFile"
}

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

$env:PGPASSWORD = $dbPassword
$env:PGHOST = $dbHost
$env:PGPORT = "$dbPort"
$env:PGUSER = $dbUser

# --- Find the PostgreSQL tools ----------------------------------------------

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
$pgRestore = Find-PgTool 'pg_restore'
$dropDb = Find-PgTool 'dropdb'
$createDb = Find-PgTool 'createdb'

# --- Count rows in every public table ---------------------------------------

function Get-TableCounts {
    param([string]$Database)

    $counts = [ordered]@{}

    $tables = & $psql --dbname $Database --no-psqlrc --tuples-only --no-align --command `
        "SELECT tablename FROM pg_catalog.pg_tables WHERE schemaname = 'public' ORDER BY tablename;"

    if ($LASTEXITCODE -ne 0) {
        Fail "cannot list tables in $Database"
    }

    foreach ($table in $tables) {
        $name = $table.Trim()

        if ([string]::IsNullOrWhiteSpace($name)) {
            continue
        }

        $sql = 'SELECT count(*) FROM public."{0}";' -f $name
        $count = & $psql --dbname $Database --no-psqlrc --tuples-only --no-align --command $sql

        if ($LASTEXITCODE -ne 0) {
            Fail "cannot count rows in $Database.public.$name"
        }

        $counts[$name] = [int64]$count.Trim()
    }

    return $counts
}

# --- Restore -----------------------------------------------------------------

Write-Host "Dump file: $DumpFile"
Write-Host "Source database: $sourceName"
Write-Host "Scratch database: $ScratchDatabase"

& $dropDb --if-exists --force $ScratchDatabase

if ($LASTEXITCODE -ne 0) {
    Fail "cannot drop the old scratch database (code $LASTEXITCODE)"
}

& $createDb $ScratchDatabase

if ($LASTEXITCODE -ne 0) {
    Fail "cannot create the scratch database (code $LASTEXITCODE)"
}

Write-Host 'Restoring...'

& $pgRestore --dbname $ScratchDatabase --no-owner --no-privileges --exit-on-error "$DumpFile"

if ($LASTEXITCODE -ne 0) {
    Fail "pg_restore exited with code $LASTEXITCODE"
}

Write-Host 'Restore finished. Comparing row counts...'

# --- Compare -----------------------------------------------------------------

$sourceCounts = Get-TableCounts -Database $sourceName
$restoredCounts = Get-TableCounts -Database $ScratchDatabase

$differences = 0

foreach ($table in $sourceCounts.Keys) {
    $expected = $sourceCounts[$table]

    if (-not $restoredCounts.Contains($table)) {
        Write-Host "MISSING TABLE: $table"
        $differences++
        continue
    }

    $actual = $restoredCounts[$table]

    if ($actual -ne $expected) {
        Write-Host "COUNT DIFFERS: $table source=$expected restored=$actual"
        $differences++
    }
}

foreach ($table in $restoredCounts.Keys) {
    if (-not $sourceCounts.Contains($table)) {
        Write-Host "EXTRA TABLE: $table"
        $differences++
    }
}

$totalRows = ($sourceCounts.Values | Measure-Object -Sum).Sum
$tableCount = $sourceCounts.Count

if ($differences -gt 0) {
    Write-Host ''
    Write-Host "RESTORE TEST FAILED: $differences differences in $tableCount tables."
    exit 1
}

Write-Host ''
Write-Host "RESTORE TEST PASSED: $tableCount tables, $totalRows rows match."
Write-Host "Migrations: $($sourceCounts['_prisma_migrations']) rows."

# --- Clean up ----------------------------------------------------------------

if ($Keep) {
    Write-Host "Scratch database kept: $ScratchDatabase"
} else {
    & $dropDb --if-exists --force $ScratchDatabase

    if ($LASTEXITCODE -ne 0) {
        Fail "cannot drop the scratch database (code $LASTEXITCODE)"
    }

    Write-Host "Scratch database dropped: $ScratchDatabase"
}

exit 0
