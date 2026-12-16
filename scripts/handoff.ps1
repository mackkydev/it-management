# สลับเครื่องทำงาน (ทีละเครื่อง): ส่งฐาน PostgreSQL + storage/private ผ่านโฟลเดอร์กลาง — คู่มือ docs/two-machines.md
# เรียกผ่าน work-start.cmd / work-end.cmd / work-status.cmd
# exit: 0 = สำเร็จ, 2 = ปฏิเสธเพื่อกันข้อมูลหาย (ยังไม่เปลี่ยนอะไร), 1 = ผิดพลาด
param(
    [Parameter(Mandatory = $true)][ValidateSet('start', 'end', 'status')][string]$Action,
    [string]$Dir,
    [switch]$UseIncoming,   # start: ทิ้งข้อมูลเครื่องนี้ แล้วใช้ชุดในโฟลเดอร์กลาง (สำรองไว้ก่อนเสมอ)
    [switch]$TakeOver,      # start: อีกเครื่องลืมกดเลิกงาน แต่จะเริ่มที่เครื่องนี้
    [switch]$Force,         # end: ส่งข้อมูลเครื่องนี้ทับ / start: โฟลเดอร์กลางว่างแต่จะทำต่อ
    # ใช้กับเทสต์ (scripts/handoff.test.ps1)
    [string]$Database = 'it_system',
    [string]$StorageDir,
    [string]$StateFile,
    [string]$BackupDir,
    [string]$Machine = $env:COMPUTERNAME,
    [switch]$SkipApp
)

$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}

$Root = Split-Path -Parent $PSScriptRoot
if (-not $StorageDir) { $StorageDir = Join-Path $Root 'storage\private' }
if (-not $StateFile) { $StateFile = Join-Path $Root '.handoff-state.json' }
if (-not $BackupDir) { $BackupDir = Join-Path (Split-Path -Parent $Root) 'it-system-backups\handoff' }
$Tar = Join-Path $env:SystemRoot 'System32\tar.exe'
$Db = 'it_pgsql'
$Migrations = Join-Path $Root 'express\prisma\postgres\migrations'
$KeepBundles = 5

function Stop-Refused([string]$Message) {
    Write-Host ''
    Write-Host "หยุด (ยังไม่ได้เปลี่ยนข้อมูล): $Message" -ForegroundColor Yellow
    exit 2
}

function Get-EnvValue([string]$File, [string]$Key) {
    if (-not (Test-Path $File)) { return $null }
    foreach ($line in [IO.File]::ReadAllLines($File)) {
        if ($line -match "^\s*$Key\s*=(.*)$") { return $Matches[1].Trim().Trim('"') }
    }
    return $null
}

function Read-Json([string]$File) {
    if (-not (Test-Path $File)) { return $null }
    return [IO.File]::ReadAllText($File) | ConvertFrom-Json
}

function Write-Json([string]$File, $Value) {
    $tmp = "$File.tmp"
    [IO.File]::WriteAllText($tmp, ($Value | ConvertTo-Json -Depth 4))
    Move-Item -Force $tmp $File
}

function Invoke-Docker {
    & docker @args
    if ($LASTEXITCODE -ne 0) { throw "คำสั่ง docker ล้มเหลว: docker $($args -join ' ')" }
}

function Invoke-Compose {
    Push-Location $Root
    try { Invoke-Docker compose @args } finally { Pop-Location }
}

function Invoke-Sql([string]$OnDatabase, [string]$Sql) {
    $out = Invoke-Docker exec $Db psql -U postgres -d $OnDatabase -v ON_ERROR_STOP=1 -q -Atc $Sql
    return $out
}

# ลายนิ้วมือข้อมูลทั้งฐาน — เรียงบรรทัดก่อน จึงไม่ขึ้นกับลำดับแถว เทียบข้ามเครื่องได้
function Get-Fingerprint {
    $cmd = "set -e; pg_dump -U postgres --data-only --inserts -f /tmp/handoff.sql $Database 2>/dev/null; " +
    "grep -v -e '^--' -e '^SET ' -e '^\\restrict' -e '^\\unrestrict' -e '^`$' /tmp/handoff.sql | LC_ALL=C sort | sha256sum | cut -c1-64; rm -f /tmp/handoff.sql"
    return (Invoke-Docker exec $Db sh -c $cmd | Select-Object -Last 1).Trim()
}

function Test-HasData {
    $n = Invoke-Sql $Database "select count(*) from information_schema.tables where table_schema = 'public'"
    return [int]$n -gt 0
}

function Get-KeyHash {
    $key = Get-EnvValue (Join-Path $Root 'express\.env') 'APP_KEY'
    if (-not $key) { return $null }
    $sha = [Security.Cryptography.SHA256]::Create()
    return ([BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($key))) -replace '-', '').Substring(0, 16)
}

function Stop-App {
    if ($SkipApp) { return }
    Invoke-Compose --profile web stop express frontend
}

function Start-Database {
    if ($SkipApp) { return }
    Invoke-Compose up -d --wait pgsql
}

function Show-GitWarning {
    if ($SkipApp) { return }
    $dirty = @(& git -C $Root status --porcelain).Count
    $unpushed = @(& git -C $Root log --branches --not --remotes --oneline).Count
    if ($dirty -or $unpushed) {
        Write-Host ''
        Write-Host "เตือน: โค้ดยังไม่ครบบน GitHub (ไฟล์ยังไม่ commit $dirty รายการ, commit ยังไม่ push $unpushed รายการ)" -ForegroundColor Yellow
        Write-Host 'อีกเครื่องจะได้โค้ดไม่ตรง — commit + push ก่อนเปลี่ยนเครื่อง' -ForegroundColor Yellow
    }
}

function Restore-Bundle($Bundle) {
    $dump = Join-Path $Dir $Bundle.dump
    $files = Join-Path $Dir $Bundle.storage
    foreach ($pair in @(@($dump, $Bundle.dumpSha256), @($files, $Bundle.storageSha256))) {
        if (-not (Test-Path $pair[0]) -or (Get-FileHash $pair[0]).Hash -ne $pair[1]) {
            Stop-Refused "ไฟล์ $(Split-Path -Leaf $pair[0]) ไม่ครบหรือเสีย — รอให้ซิงค์/คัดลอกเสร็จแล้วลองใหม่"
        }
    }
    $missing = @($Bundle.migrations | Where-Object { -not (Test-Path (Join-Path $Migrations $_)) })
    if ($missing.Count) {
        Stop-Refused "โค้ดเครื่องนี้เก่ากว่าฐานข้อมูล (ไม่มี migration: $($missing -join ', ')) — git pull ก่อน"
    }
    $keyHash = Get-KeyHash
    if ($Bundle.appKeyHash -and $keyHash -ne $Bundle.appKeyHash) {
        Stop-Refused 'APP_KEY ใน express\.env ไม่ตรงกับเครื่องที่ส่งข้อมูล — ถ้ากู้จะเปิดรหัสผ่านในคลังไม่ได้'
    }
    if (-not $SkipApp) { Invoke-Compose build express }
    Stop-App

    # สำรองของเครื่องนี้ก่อนทับทุกครั้ง
    $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
    New-Item -ItemType Directory -Force $BackupDir | Out-Null
    if (Test-HasData) {
        Invoke-Docker exec $Db pg_dump -U postgres -Fc -f /tmp/handoff-before.dump $Database
        Invoke-Docker cp "${Db}:/tmp/handoff-before.dump" (Join-Path $BackupDir "before-$stamp.dump")
        Invoke-Docker exec $Db rm -f /tmp/handoff-before.dump
    }
    New-Item -ItemType Directory -Force $StorageDir | Out-Null
    & $Tar -czf (Join-Path $BackupDir "before-$stamp-storage.tar.gz") -C $StorageDir .
    if ($LASTEXITCODE -ne 0) { throw 'สำรอง storage ของเครื่องนี้ไม่สำเร็จ' }
    Write-Host "สำรองของเครื่องนี้ไว้ที่ $BackupDir (before-$stamp*)"

    # กู้ลงฐานพักก่อน สำเร็จแล้วค่อยสลับชื่อ — ล้มกลางทางฐานเดิมยังอยู่
    $incoming = "${Database}_incoming"
    $previous = "${Database}_previous"
    Invoke-Sql 'postgres' "drop database if exists $incoming with (force)"
    Invoke-Sql 'postgres' "create database $incoming owner it_app"
    Invoke-Sql $incoming 'alter schema public owner to it_app'
    Invoke-Docker cp $dump "${Db}:/tmp/handoff-in.dump"
    Invoke-Docker exec $Db pg_restore -U postgres -d $incoming --exit-on-error --section=pre-data /tmp/handoff-in.dump
    if (Invoke-Sql $incoming "select 1 from pg_proc where proname = 'eam_subject_ref'") {
        # ไม่ตั้ง search_path ให้ฟังก์ชันนี้ pg_restore จะล้มด้วย type citext does not exist
        Invoke-Sql $incoming 'alter function public.eam_subject_ref(text) set search_path = pg_catalog, public'
    }
    Invoke-Docker exec $Db pg_restore -U postgres -d $incoming --exit-on-error --section=data --section=post-data /tmp/handoff-in.dump
    Invoke-Docker exec $Db rm -f /tmp/handoff-in.dump

    Invoke-Sql 'postgres' "drop database if exists $previous with (force)"
    Invoke-Sql 'postgres' "select pg_terminate_backend(pid) from pg_stat_activity where datname = '$Database' and pid <> pg_backend_pid()" | Out-Null
    Invoke-Sql 'postgres' "alter database $Database rename to $previous"
    try { Invoke-Sql 'postgres' "alter database $incoming rename to $Database" }
    catch { Invoke-Sql 'postgres' "alter database $previous rename to $Database"; throw }

    Get-ChildItem -Force $StorageDir | Where-Object { $_.Name -ne '_backups' } | Remove-Item -Recurse -Force -Confirm:$false
    & $Tar -xzf $files -C $StorageDir
    if ($LASTEXITCODE -ne 0) { throw "แตกไฟล์ storage ไม่สำเร็จ — ของเดิมอยู่ใน $BackupDir" }

    if (-not $SkipApp) { Invoke-Compose run --rm --no-deps express npx prisma migrate deploy }
}

# ---------- ตรวจค่าตั้งต้น ----------
if ($Database -notmatch '^[a-z0-9_]+$') { throw 'ชื่อฐานข้อมูลไม่ถูกต้อง' }
if ($Database -ne 'it_system' -and -not $SkipApp) { throw '-Database ใช้กับเทสต์เท่านั้น (ต้องใส่ -SkipApp)' }
if (-not $Dir) { $Dir = Get-EnvValue (Join-Path $Root '.env') 'IT_HANDOFF_DIR' }
if (-not $Dir) { Stop-Refused 'ยังไม่ได้ตั้งโฟลเดอร์กลาง — เพิ่มบรรทัด IT_HANDOFF_DIR=<โฟลเดอร์> ใน .env ข้าง docker-compose.yml' }
if (-not (Test-Path $Dir)) { Stop-Refused "เปิดโฟลเดอร์กลางไม่ได้: $Dir (เสียบไดรฟ์ / รอซิงค์ แล้วลองใหม่)" }
if (-not $SkipApp) {
    $client = Get-EnvValue (Join-Path $Root '.env') 'IT_DB_CLIENT'
    if ($client -and $client -ne 'postgres') { Stop-Refused "สคริปต์นี้ใช้กับ PostgreSQL เท่านั้น (.env ตั้ง IT_DB_CLIENT=$client)" }
}

$latestFile = Join-Path $Dir 'latest.json'
$holderFile = Join-Path $Dir 'holder.json'
$latest = Read-Json $latestFile
$holder = (Read-Json $holderFile).machine
$state = Read-Json $StateFile
if ($state -and $state.machine -ne $Machine) { $state = $null }   # คัดลอกโฟลเดอร์มาจากเครื่องอื่น

if ($Action -eq 'status') {
    Write-Host "เครื่องนี้        : $Machine"
    Write-Host "โฟลเดอร์กลาง     : $Dir"
    Write-Host "กำลังถูกใช้โดย    : $(if ($holder) { $holder } else { '(ไม่มี)' })"
    Write-Host "ชุดล่าสุดในโฟลเดอร์ : $(if ($latest) { "#$($latest.sequence) จาก $($latest.machine) เมื่อ $($latest.createdAt)" } else { '(ยังไม่มี)' })"
    Write-Host "เครื่องนี้อยู่ที่ชุด   : $(if ($state) { "#$($state.sequence)" } else { '(ยังไม่เคยซิงค์)' })"
    exit 0
}

# ---------- เริ่มงาน ----------
if ($Action -eq 'start') {
    if ($holder -and $holder -ne $Machine -and -not $TakeOver) {
        Stop-Refused "เครื่อง $holder ยังไม่ได้กดเลิกงาน — กลับไปรัน work-end ที่เครื่องนั้นก่อน (ถ้าทำไม่ได้และยอมทิ้งงานที่ค้างที่นั่น: work-start -TakeOver)"
    }
    Start-Database
    $restore = $false
    if ($latest) {
        if ($state -and $latest.sequence -lt $state.sequence) {
            Stop-Refused "ชุดในโฟลเดอร์กลาง (#$($latest.sequence)) เก่ากว่าเครื่องนี้ (#$($state.sequence)) — รอซิงค์ หรือเสียบไดรฟ์ให้ถูกอัน"
        }
        if (-not ($state -and $latest.id -eq $state.id)) {
            if (-not $UseIncoming) {
                if ($state -and ($latest.sequence -eq $state.sequence -or (Get-Fingerprint) -ne $state.fingerprint)) {
                    Stop-Refused "ทั้งเครื่องนี้และชุด #$($latest.sequence) จาก $($latest.machine) มีข้อมูลใหม่ (รวมกันไม่ได้) — เลือกเก็บของเครื่องนี้: work-end -Force / เลือกของอีกเครื่อง: work-start -UseIncoming"
                }
                if (-not $state -and (Test-HasData)) {
                    Stop-Refused "เครื่องนี้มีข้อมูลอยู่แล้วแต่ไม่เคยซิงค์ — ถ้าจะแทนที่ด้วยชุด #$($latest.sequence): work-start -UseIncoming"
                }
            }
            $restore = $true
        }
    }
    elseif ($state -and -not $Force) {
        Stop-Refused "โฟลเดอร์กลางว่าง ทั้งที่เครื่องนี้เคยซิงค์ถึง #$($state.sequence) — ตรวจว่าใช้โฟลเดอร์ถูกอัน"
    }

    if ($restore) {
        Write-Host "กู้ข้อมูลชุด #$($latest.sequence) จากเครื่อง $($latest.machine) ..."
        Restore-Bundle $latest
        Write-Json $StateFile @{ machine = $Machine; id = $latest.id; sequence = $latest.sequence; fingerprint = (Get-Fingerprint) }
    }
    else {
        Write-Host 'ข้อมูลเครื่องนี้เป็นชุดล่าสุดแล้ว ไม่ต้องกู้'
    }
    Write-Json $holderFile @{ machine = $Machine; since = (Get-Date -Format 's') }
    if (-not $SkipApp) { Invoke-Compose --profile web up -d --build }
    Write-Host ''
    Write-Host 'พร้อมทำงาน — เสร็จแล้วอย่าลืมรัน work-end' -ForegroundColor Green
    exit 0
}

# ---------- เลิกงาน ----------
if (-not $Force) {
    if ($holder -and $holder -ne $Machine) { Stop-Refused "ตอนนี้เครื่อง $holder เป็นฝ่ายใช้งานอยู่ ถ้าส่งจากเครื่องนี้จะทับงานของเขา" }
    if ($latest -and -not ($state -and $latest.id -eq $state.id)) {
        Stop-Refused "โฟลเดอร์กลางมีชุด #$($latest.sequence) จาก $($latest.machine) ที่เครื่องนี้ยังไม่เคยรับ — รัน work-start ก่อน (หรือ work-end -Force ถ้าจะทับ)"
    }
    if (-not $latest -and $state) { Stop-Refused 'โฟลเดอร์กลางว่าง ทั้งที่เครื่องนี้เคยซิงค์แล้ว — ตรวจว่าใช้โฟลเดอร์ถูกอัน' }
}

Start-Database
Stop-App   # หยุดรับข้อมูลใหม่ และปล่อยหยุดไว้จนกว่าจะ work-start
$sequence = 1 + [Math]::Max([int]$latest.sequence, [int]$state.sequence)
$name = "handoff-$('{0:D6}' -f $sequence)-$Machine"
$dumpPath = Join-Path $Dir "$name.dump"
$filesPath = Join-Path $Dir "$name-storage.tar.gz"

Invoke-Docker exec $Db pg_dump -U postgres -Fc -f /tmp/handoff-out.dump $Database
Invoke-Docker exec $Db pg_restore --list /tmp/handoff-out.dump | Out-Null
Invoke-Docker cp "${Db}:/tmp/handoff-out.dump" $dumpPath
Invoke-Docker exec $Db rm -f /tmp/handoff-out.dump
New-Item -ItemType Directory -Force $StorageDir | Out-Null
& $Tar -czf $filesPath --exclude=_backups -C $StorageDir .
if ($LASTEXITCODE -ne 0) { throw 'บีบอัด storage ไม่สำเร็จ' }

$manifest = @{
    id            = [guid]::NewGuid().ToString()
    sequence      = $sequence
    machine       = $Machine
    createdAt     = (Get-Date -Format 's')
    dump          = "$name.dump"
    dumpSha256    = (Get-FileHash $dumpPath).Hash
    storage       = "$name-storage.tar.gz"
    storageSha256 = (Get-FileHash $filesPath).Hash
    appKeyHash    = (Get-KeyHash)
    migrations    = @(Invoke-Sql $Database 'select migration_name from _prisma_migrations where finished_at is not null and rolled_back_at is null')
}
$fingerprint = Get-Fingerprint
Write-Json $latestFile $manifest   # เขียนท้ายสุด: มีไฟล์นี้ = ชุดข้อมูลครบแล้ว
Write-Json $StateFile @{ machine = $Machine; id = $manifest.id; sequence = $sequence; fingerprint = $fingerprint }
Write-Json $holderFile @{ machine = $null; since = (Get-Date -Format 's') }

Get-ChildItem $Dir -Filter 'handoff-*.dump' | Sort-Object Name -Descending | Select-Object -Skip $KeepBundles | ForEach-Object {
    Remove-Item -Force -Confirm:$false $_.FullName, (Join-Path $Dir "$($_.BaseName)-storage.tar.gz") -ErrorAction SilentlyContinue
}

Write-Host ''
Write-Host "ส่งข้อมูลชุด #$sequence เรียบร้อย — รอให้โฟลเดอร์กลางซิงค์ครบก่อนปิดเครื่อง" -ForegroundColor Green
Show-GitWarning
exit 0
