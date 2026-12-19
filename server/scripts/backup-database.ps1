# Backup the milk_distribution PostgreSQL database with pg_dump.
# The connection settings come from server/.env (DATABASE_URL).
# The password is read at run time and never written to a file.

[CmdletBinding()]
param(
    [string]$BackupDir = 'D:\Milk_distribution_backups',
    [int]$RetentionDays = 14,
    [string]$EnvFile = ''
)

$ErrorActionPreference = 'Stop'

function Write-Log {
    param([string]$Message)

    $line = '{0} {1}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $Message
    Write-Host $line
    Add-Content -Path $script:LogPath -Value $line -Encoding utf8
}

function Fail {
    param([string]$Message)

    Write-Log "FAILED: $Message"
    exit 1
}

# --- Paths -------------------------------------------------------------------

$serverRoot = Split-Path -Parent $PSScriptRoot

if ([string]::IsNullOrWhiteSpace($EnvFile)) {
    $EnvFile = Join-Path $serverRoot '.env'
}

if (-not (Test-Path $EnvFile)) {
    Write-Host "FAILED: env file not found: $EnvFile"
    exit 1
}

if (-not (Test-Path $BackupDir)) {
    New-Item -ItemType Directory -Path $BackupDir -Force | Out-Null
}

$script:LogPath = Join-Path $BackupDir 'backup.log'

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

try {
    $uri = [System.Uri]$databaseUrl
} catch {
    Fail 'DATABASE_URL is not a valid URL'
}

if ($uri.Scheme -ne 'postgresql' -and $uri.Scheme -ne 'postgres') {
    Fail "DATABASE_URL must start with postgresql://"
}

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

if ([string]::IsNullOrWhiteSpace($dbName)) {
    Fail 'DATABASE_URL has no database name'
}

if ($dbName -ne 'milk_distribution') {
    Fail "This script backs up milk_distribution only. Found: $dbName"
}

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

$pgDump = Find-PgTool 'pg_dump'
$pgRestore = Find-PgTool 'pg_restore'

# --- Dump --------------------------------------------------------------------

$env:PGPASSWORD = $dbPassword
$env:PGHOST = $dbHost
$env:PGPORT = "$dbPort"
$env:PGUSER = $dbUser
$env:PGDATABASE = $dbName

$stamp = Get-Date -Format 'yyyyMMdd_HHmmss'
$dumpFile = Join-Path $BackupDir "milk_distribution_$stamp.dump"

Write-Log "Backup start. Database: $dbName on ${dbHost}:${dbPort}. User: $dbUser."
Write-Log "Target file: $dumpFile"

& $pgDump --format=custom --compress=6 --file="$dumpFile"

if ($LASTEXITCODE -ne 0) {
    if (Test-Path $dumpFile) { Remove-Item $dumpFile -Force }
    Fail "pg_dump exited with code $LASTEXITCODE"
}

if (-not (Test-Path $dumpFile)) {
    Fail 'pg_dump made no file'
}

$dumpInfo = Get-Item $dumpFile

if ($dumpInfo.Length -lt 1024) {
    Fail "Dump file is too small: $($dumpInfo.Length) bytes"
}

# The file must be readable by pg_restore.
& $pgRestore --list "$dumpFile" > $null

if ($LASTEXITCODE -ne 0) {
    Fail "pg_restore cannot read the dump (code $LASTEXITCODE)"
}

# SHA-256 checksum, to prove later that the file did not change.
$hash = (Get-FileHash -Path $dumpFile -Algorithm SHA256).Hash
Set-Content -Path "$dumpFile.sha256" -Value "$hash  $(Split-Path -Leaf $dumpFile)" -Encoding ascii

$sizeMb = [math]::Round($dumpInfo.Length / 1MB, 2)
Write-Log "Backup OK. Size: $sizeMb MB. SHA256: $hash"

# --- Retention ---------------------------------------------------------------

$cutoff = (Get-Date).AddDays(-$RetentionDays)
$oldDumps = Get-ChildItem -Path $BackupDir -Filter 'milk_distribution_*.dump' |
    Where-Object { $_.LastWriteTime -lt $cutoff }

foreach ($old in $oldDumps) {
    Remove-Item $old.FullName -Force

    if (Test-Path "$($old.FullName).sha256") {
        Remove-Item "$($old.FullName).sha256" -Force
    }

    Write-Log "Deleted old backup: $($old.Name)"
}

$kept = @(Get-ChildItem -Path $BackupDir -Filter 'milk_distribution_*.dump').Count
Write-Log "Retention: $RetentionDays days. Backups kept: $kept."

exit 0
