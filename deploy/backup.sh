#!/usr/bin/env bash
# สำรองข้อมูล IT-SYSTEM แบบเข้ารหัส (เครื่องจริง Linux) — ฐานข้อมูล + ไฟล์แนบ/ลายเซ็น/license + ไฟล์ .env (มี APP_KEY)
#
#   1) cp deploy/backup.env.example deploy/backup.env แล้วแก้ค่า (chmod 600)
#   2) สร้างไฟล์รหัสผ่านสำหรับเข้ารหัส: openssl rand -base64 48 > /root/.it-system-backup-pass && chmod 600 /root/.it-system-backup-pass
#      ** เก็บสำเนารหัสนี้ไว้นอกเครื่อง (เช่น ตู้เซฟ / password manager ของบริษัท) — หายแล้วถอดไฟล์สำรองไม่ได้ **
#   3) ทดสอบ: bash deploy/backup.sh  → ได้ไฟล์ it-system-YYYYmmdd-HHMM.tar.gz.enc + .sha256
#   4) ตั้งเวลา (crontab -e): 30 2 * * * /usr/bin/bash /opt/it-management/deploy/backup.sh >> /var/log/it-system-backup.log 2>&1
#
# ฐานที่ dump = ตาม IT_DB_CLIENT ใน .env โฟลเดอร์หลัก (ไม่ตั้ง = mysql):
#   mysql    → mysqldump จาก it_mysql  → it_system.sql.gz
#   postgres → pg_dump -Fc จาก it_pgsql → it_system.dump
#
# ข้อมูลในไฟล์สำรองไม่ออกนอกเครื่องแบบไม่เข้ารหัส: dump → tar → openssl AES-256 (PBKDF2)
# ไฟล์ dump ก่อนเข้ารหัสอยู่ในโฟลเดอร์ชั่วคราว (อ่านได้เฉพาะผู้รัน) และลบเมื่อสคริปต์จบ
# วิธีกู้คืน: deploy/README.md หัวข้อ "กู้คืนข้อมูล"
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=/dev/null
source "${HERE}/backup.env"

: "${PROJECT_DIR:?ตั้ง PROJECT_DIR ใน backup.env}"
: "${BACKUP_DIR:?ตั้ง BACKUP_DIR ใน backup.env}"
: "${PASSPHRASE_FILE:?ตั้ง PASSPHRASE_FILE ใน backup.env}"
KEEP_DAYS="${KEEP_DAYS:-30}"
MYSQL_CONTAINER="${MYSQL_CONTAINER:-it_mysql}"
PG_CONTAINER="${PG_CONTAINER:-it_pgsql}"

[ -r "${PASSPHRASE_FILE}" ] || { echo "อ่านไฟล์รหัสผ่าน ${PASSPHRASE_FILE} ไม่ได้" >&2; exit 1; }
mkdir -p "${BACKUP_DIR}"
chmod 700 "${BACKUP_DIR}"
umask 077

STAMP="$(date +%Y%m%d-%H%M)"
WORK="$(mktemp -d)"
trap 'rm -rf "${WORK}"' EXIT
OUT="${BACKUP_DIR}/it-system-${STAMP}.tar.gz.enc"

# ฐานที่ระบบใช้จริง = ค่าที่ docker compose ส่งให้ container express (จาก IT_DB_CLIENT) — อ่านไม่ได้ต้องหยุด ห้ามเดา
DB_KIND="$(cd "${PROJECT_DIR}" && docker compose config express | awk '$1 == "DB_CLIENT:" { gsub(/"/, "", $2); print tolower($2) }')" \
  || { echo "อ่านค่า IT_DB_CLIENT ไม่ได้ (docker compose config ล้มเหลว)" >&2; exit 1; }

echo "[$(date -Is)] เริ่มสำรองข้อมูล (ฐาน ${DB_KIND:-ไม่ทราบ}) → ${OUT}"

# 1) dump ฐานข้อมูล
case "${DB_KIND}" in
  mysql)
    DUMP=it_system.sql.gz
    # ใช้ root ใน container — รหัสอยู่ใน env ของ container ไม่ผ่าน command line ของเครื่อง
    docker exec "${MYSQL_CONTAINER}" sh -c 'exec mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" --single-transaction --routines --triggers --hex-blob it_system' \
      2>/dev/null | gzip > "${WORK}/${DUMP}"
    [ -s "${WORK}/${DUMP}" ] || { echo "mysqldump ไม่ได้ข้อมูล" >&2; exit 1; }
    ;;
  postgres | postgresql | pg)
    DUMP=it_system.dump
    PG_TMP="/tmp/it_system-backup-$$.dump"
    trap 'docker exec "${PG_CONTAINER}" rm -f "${PG_TMP}" >/dev/null 2>&1 || true; rm -rf "${WORK}"' EXIT
    # เขียนไฟล์ใน container แล้ว docker cp ออกมา (ผู้ใช้ postgres ผ่าน socket ใน container ไม่ต้องใช้รหัสผ่าน)
    docker exec "${PG_CONTAINER}" sh -c 'umask 077; exec pg_dump -U postgres -Fc -f "$1" it_system' sh "${PG_TMP}"
    docker cp "${PG_CONTAINER}:${PG_TMP}" "${WORK}/${DUMP}"
    [ -s "${WORK}/${DUMP}" ] || { echo "pg_dump ไม่ได้ข้อมูล" >&2; exit 1; }
    ;;
  *)
    echo "IT_DB_CLIENT ต้องเป็น mysql หรือ postgres (ได้ '${DB_KIND}')" >&2
    exit 1
    ;;
esac

# 2) รวมไฟล์ส่วนตัว + .env (APP_KEY ต้องตรงกับข้อมูลที่เข้ารหัสไว้) แล้วเข้ารหัสทันที
FILES=(storage/private)
for f in express/.env .env; do [ -f "${PROJECT_DIR}/${f}" ] && FILES+=("${f}"); done
tar -C "${PROJECT_DIR}" -czf - \
  "${FILES[@]}" \
  -C "${WORK}" "${DUMP}" \
  | openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass "file:${PASSPHRASE_FILE}" -out "${OUT}"

sha256sum "${OUT}" > "${OUT}.sha256"
echo "[$(date -Is)] เสร็จ: $(du -h "${OUT}" | cut -f1)"

# 3) ส่งสำเนาออกนอกเครื่อง (ไม่บังคับ) — ไฟล์เข้ารหัสแล้ว ส่งไป cloud ได้ เช่น rclone remote ชื่อ offsite:
if [ -n "${RCLONE_REMOTE:-}" ]; then
  rclone copy "${OUT}" "${RCLONE_REMOTE}" && rclone copy "${OUT}.sha256" "${RCLONE_REMOTE}"
  echo "[$(date -Is)] ส่งสำเนาไป ${RCLONE_REMOTE} แล้ว"
fi

# 4) ลบไฟล์สำรองในเครื่องที่เก่ากว่า KEEP_DAYS วัน
find "${BACKUP_DIR}" -name 'it-system-*.tar.gz.enc*' -type f -mtime "+${KEEP_DAYS}" -print -delete
