# เทสต์ handoff.ps1: จำลองเครื่อง A / B ด้วยฐาน it_handoff_a / it_handoff_b — ไม่แตะ it_system (อ่านอย่างเดียวเพื่อทำสำเนา) และไม่แตะแอป
# ต้องมี container it_pgsql ทำงานอยู่:  powershell -ExecutionPolicy Bypass -File scripts\handoff.test.ps1
$ErrorActionPreference = 'Continue'
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}
$work = Join-Path $env:TEMP "handoff-test-$PID"
$share = Join-Path $work 'share'
$script = Join-Path $PSScriptRoot 'handoff.ps1'
$failed = 0

function Sql($db, $q) { docker exec it_pgsql psql -U postgres -d $db -v ON_ERROR_STOP=1 -q -Atc $q }

function Run($m, $action, [string[]]$extra) {
    $db = "it_handoff_$($m.ToLower())"
    $a = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $script, '-Action', $action, '-Dir', $share,
        '-Database', $db, '-SkipApp', '-Machine', $m, '-StorageDir', (Join-Path $work "$m\storage"),
        '-StateFile', (Join-Path $work "$m\state.json"), '-BackupDir', (Join-Path $work "$m\backups")) + $extra
    $script:output = (& powershell @a) -join "`n"
    return $LASTEXITCODE
}

function Check($name, $condition) {
    if ($condition) { Write-Host "PASS  $name" }
    else { Write-Host "FAIL  $name`n$script:output"; $script:failed++ }
}

function Marker($m) { (Sql "it_handoff_$($m.ToLower())" "select coalesce(string_agg(v, ',' order by v), '') from handoff_marker") -join '' }
function Change($m, $v) { Sql "it_handoff_$($m.ToLower())" "insert into handoff_marker values ('$v')" | Out-Null }

New-Item -ItemType Directory -Force $share, "$work\A\storage\tickets", "$work\B\storage" | Out-Null
try {
    foreach ($db in 'it_handoff_a', 'it_handoff_b') {
        Sql postgres "drop database if exists $db with (force)" | Out-Null
        Sql postgres "create database $db owner it_app" | Out-Null
        Sql $db 'alter schema public owner to it_app' | Out-Null
    }
    docker exec it_pgsql pg_dump -U postgres -Fc -f /tmp/handoff-seed.dump it_system
    docker exec it_pgsql pg_restore -U postgres -d it_handoff_a --exit-on-error --section=pre-data /tmp/handoff-seed.dump
    Sql it_handoff_a 'alter function public.eam_subject_ref(text) set search_path = pg_catalog, public' | Out-Null
    docker exec it_pgsql pg_restore -U postgres -d it_handoff_a --exit-on-error --section=data --section=post-data /tmp/handoff-seed.dump
    docker exec it_pgsql rm -f /tmp/handoff-seed.dump
    Sql it_handoff_a 'create table handoff_marker (v text)' | Out-Null
    Set-Content "$work\A\storage\tickets\file.txt" 'from-a'
    $users = Sql it_handoff_a 'select count(*) from users'

    Check 'A starts with an empty share' ((Run A start) -eq 0)
    Check 'B is refused while A has not ended' ((Run B start) -eq 2)
    Check 'A ends and sends bundle 1' ((Run A end) -eq 0 -and (Test-Path "$share\latest.json"))
    Check 'B receives bundle 1' ((Run B start) -eq 0)
    Check 'B has the same users and files' ((Sql it_handoff_b 'select count(*) from users') -eq $users -and (Get-Content "$work\B\storage\tickets\file.txt") -eq 'from-a')
    Change B b1
    Remove-Item "$work\B\storage\tickets\file.txt" -Confirm:$false
    Check 'B ends and sends bundle 2' ((Run B end) -eq 0)
    Check 'A receives B changes, deleted file is gone' ((Run A start) -eq 0 -and (Marker A) -eq 'b1' -and -not (Test-Path "$work\A\storage\tickets\file.txt"))
    Check 'A kept a backup before restoring' (@(Get-ChildItem "$work\A\backups" -Filter 'before-*.dump').Count -ge 1)

    Check 'A ends and sends bundle 3' ((Change A a2) -eq $null -and (Run A end) -eq 0)
    $good = [IO.File]::ReadAllText("$share\latest.json")
    $stale = $good | ConvertFrom-Json; $stale.sequence = 1
    [IO.File]::WriteAllText("$share\latest.json", ($stale | ConvertTo-Json))
    Check 'A refuses a bundle older than itself' ((Run A start) -eq 2 -and (Marker A) -eq 'a2,b1')
    [IO.File]::WriteAllText("$share\latest.json", $good)

    Change B unsent
    Check 'B refuses when both sides have new data' ((Run B start) -eq 2 -and (Marker B) -eq 'b1,unsent')

    $dump = Join-Path $share ($good | ConvertFrom-Json).dump
    $bytes = [IO.File]::ReadAllBytes($dump)
    [IO.File]::WriteAllBytes($dump, $bytes[0..($bytes.Length - 100)])
    Check 'B refuses a truncated bundle, data untouched' ((Run B start @('-UseIncoming')) -eq 2 -and (Marker B) -eq 'b1,unsent')
    [IO.File]::WriteAllBytes($dump, $bytes)

    $newer = $good | ConvertFrom-Json; $newer.migrations = @($newer.migrations) + '29990101000000_future'
    [IO.File]::WriteAllText("$share\latest.json", ($newer | ConvertTo-Json))
    Check 'B refuses a bundle from newer code' ((Run B start @('-UseIncoming')) -eq 2 -and (Marker B) -eq 'b1,unsent')
    [IO.File]::WriteAllText("$share\latest.json", $good)

    Check 'B takes bundle 3 when told to drop its own' ((Run B start @('-UseIncoming')) -eq 0 -and (Marker B) -eq 'a2,b1')

    # B ลืมเลิกงาน
    Change B forgot
    Check 'A is refused while B holds it' ((Run A start) -eq 2)
    Check 'A can take over on request' ((Run A start @('-TakeOver')) -eq 0)
    Check 'B cannot overwrite after take over' ((Run B end) -eq 2)
    Check 'A ends and sends bundle 4' ((Change A a3) -eq $null -and (Run A end) -eq 0)
    Check 'B cannot silently overwrite its unsent work' ((Run B start) -eq 2 -and (Marker B) -eq 'a2,b1,forgot')
    Check 'B cannot send over bundle 4' ((Run B end) -eq 2)
    Check 'status works' ((Run B status) -eq 0)

    Check 'real database untouched' ((Sql it_system "select count(*) from information_schema.tables where table_name = 'handoff_marker'") -eq '0')
}
finally {
    foreach ($db in 'it_handoff_a', 'it_handoff_b') {
        foreach ($suffix in '', '_incoming', '_previous') { Sql postgres "drop database if exists $db$suffix with (force)" | Out-Null }
    }
    Remove-Item -Recurse -Force -Confirm:$false $work -ErrorAction SilentlyContinue
}
Write-Host "`nfailed: $failed"
exit $failed
