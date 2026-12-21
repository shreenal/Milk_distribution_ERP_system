# Database backup and restore

These scripts back up the `milk_distribution` database on `localhost:5433`.
They read the connection from `server/.env` (`DATABASE_URL`).
The password is never written to a file.

## Files

| File                      | Use                                                                                 |
| ------------------------- | ----------------------------------------------------------------------------------- |
| `backup-database.ps1`     | Makes one backup, checks it, deletes old copies.                                    |
| `backup-database.cmd`     | Wrapper for Task Scheduler.                                                         |
| `install-backup-task.ps1` | Registers the daily task.                                                           |
| `restore-database.ps1`    | Restores a backup into a scratch database and compares row counts.                  |
| `reset-database.ps1`      | Empties all data tables, keeps `_prisma_migrations`, and restarts every id counter. |
| `create-first-admin.ts`   | Creates the `ADMIN` and `EMPLOYEE` roles and the first administrator.               |

## Where the backups go

`D:\Milk_distribution_backups`

Each backup is a custom-format `pg_dump` file:

```
milk_distribution_20261211_124018.dump
milk_distribution_20261211_124018.dump.sha256
```

`backup.log` records each run: time, file, size, SHA-256, and deleted files.

## Retention

The backup script keeps 14 days of daily backups.
It deletes older `milk_distribution_*.dump` files and their `.sha256` files.

To change it, pass `-RetentionDays`:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File server\scripts\backup-database.ps1 -RetentionDays 30
```

## Run a backup now

```powershell
server\scripts\backup-database.cmd
```

## Daily task

The task name is `Milk Distribution DB Backup`. It runs every day at 02:00.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File server\scripts\install-backup-task.ps1
```

By default the task runs as your Windows user and only while you are logged on.
To run it also when you are logged out, open PowerShell as administrator and run:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File server\scripts\install-backup-task.ps1 -RunAs SYSTEM
```

## Test a restore

This never writes to `milk_distribution`.
It restores into `milk_distribution_restore_test`, compares the row count of every table, then drops the scratch database.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File server\scripts\restore-database.ps1 -DumpFile "D:\Milk_distribution_backups\milk_distribution_20261211_124018.dump"
```

Add `-Keep` to keep the scratch database for inspection.

## Restore the real database

Stop the server first. Then restore over `milk_distribution` by hand:

```powershell
& "C:\Program Files\PostgreSQL\17\bin\pg_restore.exe" --dbname milk_distribution --clean --if-exists --no-owner --no-privileges "D:\Milk_distribution_backups\<file>.dump"
```

`--clean` drops the current objects first. Check the dump file name before you run this.

## Reset the data before real use

The reset makes a backup, then empties all 50 data tables.
It keeps `_prisma_migrations`, so the schema history stays correct.
Every id counter starts again at 1.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File server\scripts\reset-database.ps1 -Confirm
```

Without `-Confirm` the script only prints a warning.

## Create the first administrator

After a reset no user can log in. Run this once from the `server` folder:

```powershell
$env:ADMIN_PASSWORD = 'your-password'
npx tsx scripts/create-first-admin.ts --username admin --email admin@example.com --first-name Main --last-name Admin
Remove-Item Env:ADMIN_PASSWORD
```

It creates the roles `ADMIN` (id 1) and `EMPLOYEE` (id 2), then the user.
Rules: username 3 to 50 characters, email valid, password 8 to 72 bytes, names 2 to 50 characters.
Add `--dry-run` to test and roll back.
