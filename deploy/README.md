# IT-SYSTEM — คู่มือขึ้นระบบจริง (ด้านความปลอดภัย)

เอกสารนี้ครอบคลุมสิ่งที่ต้องทำ **ก่อนเปิดใช้งานออนไลน์** — ตามลำดับ ทำครบแล้วรัน `npm run security:check` ต้องไม่มี FAIL

## 1. ตรวจความพร้อมด้วยคำสั่ง

```bash
cd express && npm run security:check            # เครื่องพัฒนา (tsx)
docker compose exec express npm run security:check:prod   # ใน container บนเครื่องจริง
```

- FAIL = ต้องแก้ก่อนเปิดใช้ (exit code 1 — ใส่ใน script deploy ได้), WARN = ควรแก้หรือตรวจสอบ
- ตรวจ: บัญชีตัวอย่าง `@example.com`, บัญชีที่ยังใช้รหัสผ่านของ seed (`SEED_ADMIN_PASSWORD`), super_admin บัญชี LOCAL จริง,
  2FA ของผู้ดูแลระบบ, `NODE_ENV`, ผู้ใช้/รหัสผ่านฐานข้อมูล, อายุ session, `BCRYPT_ROUNDS`, การป้องกันตอนเปิดดูข้อมูลลับ

## 2. บัญชีผู้ใช้

1. สร้างบัญชี **super_admin บัญชี LOCAL จริง** (อีเมลจริง รหัสผ่านยาว) ที่หน้า ผู้ใช้งาน → เพิ่มผู้ใช้
2. login ด้วยบัญชีใหม่ แล้วเปิด **ยืนยันตัวตน 2 ขั้น** ที่หน้า ข้อมูลส่วนตัว (ต้องมีแอป Google / Microsoft Authenticator)
3. **ปิดใช้งานบัญชีตัวอย่าง** (`admin@example.com`, `it.head@example.com`, `it.staff@example.com`, `*.sales.*`, `*.acc.*` ฯลฯ)
   หรือเปลี่ยนเป็นอีเมล/รหัสผ่านจริงถ้าจะใช้ต่อ — บัญชีเหล่านี้ใช้รหัสผ่านเดียวกันทั้งหมด
4. เปิด **บังคับ 2FA ผู้ดูแลระบบ** ที่หน้า ตั้งค่าระบบ (เฉพาะผู้ดูแลระบบสูงสุด) — ผู้ดูแลระบบที่ยังไม่ตั้งจะถูกให้ตั้งตอน login ครั้งถัดไป
   - โทรศัพท์หาย: ผู้ดูแลระบบสูงสุดกด "รีเซ็ต 2FA" ที่หน้าแก้ไขผู้ใช้ (ผู้ใช้จะถูกออกจากระบบทุกอุปกรณ์) หรือผู้ใช้ใช้ **รหัสสำรอง** ที่ได้ตอนเปิดใช้
5. หน้า ตั้งค่าระบบ → การเปิดดูข้อมูลลับ: เปิด "ยืนยันตัวตนซ้ำ" และ **จำกัด IP** เฉพาะ IP สำนักงาน / VPN

## 3. ค่าในไฟล์ `.env` (ไม่ขึ้น git — ย้ายมาจากเครื่องเดิม)

| ไฟล์ | ค่า | หมายเหตุ |
|---|---|---|
| `.env` (โฟลเดอร์หลัก) | `IT_DB_PASSWORD`, `IT_DB_ROOT_PASSWORD` | สุ่มยาว ≥ 24 ตัว (`openssl rand -base64 32`) — ไม่ตั้ง = ได้ค่าตั้งต้น `change_me…` ที่ใครก็รู้ |
| `express/.env` | `APP_KEY` | **ต้องเป็นค่าเดิม** — ข้อมูลที่เข้ารหัสไว้ (รหัสผ่านคลัง, license key, ลายเซ็น, 2FA) ใช้คีย์นี้ |
| `express/.env` | `DB_PASSWORD` | = `IT_DB_PASSWORD` |
| `express/.env` | `NODE_ENV=production`, `TRUST_PROXY` ใช้ค่าตั้งต้น | หน้าเว็บ (container `it_frontend`) เรียก API ผ่าน docker network (IP 172.x = uniquelocal) — อย่าแก้เป็น `loopback` |
| `express/.env` | `SEED_ADMIN_PASSWORD` | ลบออกหลัง seed ครั้งแรก (ใช้แค่ตอนสร้างบัญชีตัวอย่าง / ตอนรัน security:check) |

## 4. เครือข่าย / reverse proxy

```
ผู้ใช้ ──https──▶ Caddy (443) ──▶ it_frontend 127.0.0.1:3000 ──(docker network)──▶ it_express :8020 ──▶ it_mysql
```

- เปิดสู่ภายนอก **เฉพาะ 80/443 ของ Caddy** — MySQL (3308), API (8020), phpMyAdmin (8082), Adminer (8081) bind `127.0.0.1` อยู่แล้ว ห้ามแก้เป็น `0.0.0.0`
- เครื่องจริงรันเฉพาะ 3 service: `docker compose --profile web up -d --build mysql express frontend`
  ไม่ต้องรัน phpMyAdmin / Adminer (ใช้ผ่าน SSH tunnel เมื่อจำเป็น)
- หน้าเว็บ = image จาก [`frontend/Dockerfile`](../frontend/Dockerfile) (Next.js standalone, รันด้วยผู้ใช้ `node` ไม่ใช่ root, healthcheck)
  ค่าเดียวที่ต้องมีคือ `API_URL` (ตั้งใน docker-compose.yml แล้ว) — เปลี่ยนพอร์ตบนเครื่องด้วย `IT_WEB_PORT` ใน `.env` โฟลเดอร์หลัก
- ตัวอย่าง Caddy อยู่ที่ [`deploy/Caddyfile`](Caddyfile) — **ต้องเขียนทับ `X-Real-IP` / `X-Forwarded-For`** ด้วย IP จริง
  ไม่งั้นผู้ใช้ปลอม IP ได้ (หน้าเว็บส่ง IP นี้ต่อให้ API ใช้กับการจำกัด IP ตอนเปิดดูข้อมูลลับ, rate limit การ login และ audit log)
- ผ่าน **Cloudflare Tunnel**: ใช้บล็อกท้ายไฟล์ Caddyfile (cloudflared → Caddy → Next.js) — IP จริงมาจาก `CF-Connecting-IP`
- ใช้ภายในบริษัทอย่างเดียว: ปลอดภัยที่สุดคือไม่เปิดสู่อินเทอร์เน็ตตรงๆ — เข้าผ่าน VPN หรือ Cloudflare Access

### header ความปลอดภัย (มีในแอปแล้ว)

- **CSP** แบบ nonce ต่อ request — `frontend/src/proxy.ts` (script ได้เฉพาะของเราเอง, ห้ามฝังหน้าในเว็บอื่น)
- **HSTS** (1 ปี) ทั้งหน้าเว็บ (`frontend/next.config.ts`, production เท่านั้น) และ API (เมื่อเรียกผ่าน https)
- `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`
- cookie session: `httpOnly` + `SameSite=Lax` + `Secure` (เมื่อไม่ใช่ localhost), หมดอายุ 12 ชม.

## 4.1 กุญแจคลังบัญชี (VAULT_KEY) — แยกจาก APP_KEY

รหัสผ่าน / หมายเหตุลับในคลังบัญชีเข้ารหัสด้วย **กุญแจคลัง** แยกจาก `APP_KEY` — คนที่ได้ไฟล์ `.env` / ไฟล์สำรองไปพร้อมฐานข้อมูล
ยังอ่านรหัสผ่านในคลังไม่ได้ ถ้ากุญแจคลังเก็บไว้นอกโฟลเดอร์ระบบและนอกไฟล์สำรอง (ไม่ตั้ง = ใช้ `APP_KEY` เหมือนเดิม, `security:check` เตือน)

```bash
sudo mkdir -p /etc/it-system
docker compose run --rm express node -e "process.stdout.write('base64:'+require('crypto').randomBytes(32).toString('base64')+'\n')" | sudo tee /etc/it-system/vault.key >/dev/null
sudo chmod 600 /etc/it-system/vault.key          # หรือบนเครื่องที่มี Node: cd express && npm run vault:keygen -- /etc/it-system/vault.key
# สำรองฐานข้อมูลก่อน แล้วเปิดใช้กุญแจ (mount ไฟล์เข้า container แบบอ่านอย่างเดียว)
docker compose -f docker-compose.yml -f deploy/docker-compose.vault.yml --profile web up -d --build
docker compose -f docker-compose.yml -f deploy/docker-compose.vault.yml exec express npm run vault:rekey:prod -- --dry-run
docker compose -f docker-compose.yml -f deploy/docker-compose.vault.yml exec express npm run vault:rekey:prod   # เข้ารหัสข้อมูลเดิมใหม่ด้วยกุญแจคลัง
docker compose -f docker-compose.yml -f deploy/docker-compose.vault.yml exec express npm run security:check:prod
```

- **กุญแจคลังหาย = เปิดรหัสผ่านในคลังไม่ได้อีกเลย** — เก็บสำเนาไฟล์ `vault.key` ไว้นอกเครื่อง (ตู้เซฟ / password manager ของบริษัท) แยกจากไฟล์สำรองข้อมูล
- `deploy/backup.sh` **ไม่สำรองไฟล์กุญแจคลัง** (ตั้งใจ) — กู้คืนเครื่องใหม่ต้องนำ `vault.key` สำเนามาวางที่เดิมด้วย
- ห้ามใส่ `VAULT_KEY` ไว้ใน `express/.env` บนเครื่องจริง (ไฟล์ `.env` อยู่ในไฟล์สำรอง) — ใช้ `VAULT_KEY_FILE` ตามด้านบน
- ระหว่างย้าย: ข้อมูลเดิมที่ยังเข้ารหัสด้วย `APP_KEY` ยังเปิดดูได้ (ระบบลองกุญแจคลังก่อนแล้วจึงลอง `APP_KEY`) — `vault:rekey` รันซ้ำได้ ไม่แตะแถวที่ย้ายแล้ว

## 5. สำรองข้อมูล (เข้ารหัส)

สคริปต์ [`deploy/backup.sh`](backup.sh): dump ฐานข้อมูล + `storage/private` + ไฟล์ `.env` → tar → เข้ารหัส **AES-256 (openssl, PBKDF2)**
(ไฟล์ dump ก่อนเข้ารหัสอยู่ในโฟลเดอร์ชั่วคราวและลบเมื่อสคริปต์จบ) แล้วลบไฟล์ที่เก่ากว่า `KEEP_DAYS` วัน — ส่งสำเนาออกนอกเครื่องด้วย rclone ได้

ฐานที่สำรอง = ตาม `IT_DB_CLIENT` ใน `.env` โฟลเดอร์หลัก (สคริปต์อ่านผ่าน `docker compose config` — อ่านไม่ได้จะหยุด ไม่เดา)

| `IT_DB_CLIENT` | ดึงจาก | ไฟล์ในชุดสำรอง |
|---|---|---|
| ไม่ตั้ง / `mysql` | `it_mysql` (`mysqldump`) | `it_system.sql.gz` |
| `postgres` | `it_pgsql` (`pg_dump -Fc`) | `it_system.dump` |

บรรทัดแรกของ log บอกว่าสำรองฐานไหน (`เริ่มสำรองข้อมูล (ฐาน …)`) — ตรวจให้ตรงกับฐานที่ใช้จริง

```bash
cp deploy/backup.env.example deploy/backup.env && chmod 600 deploy/backup.env   # แก้ค่า
openssl rand -base64 48 | sudo tee /root/.it-system-backup-pass >/dev/null && sudo chmod 600 /root/.it-system-backup-pass
sudo bash deploy/backup.sh                                                       # ทดสอบ
# crontab -e (ทุกวัน 02:30)
30 2 * * * /usr/bin/bash /opt/it-management/deploy/backup.sh >> /var/log/it-system-backup.log 2>&1
```

**เก็บสำเนาไฟล์รหัสผ่าน `/root/.it-system-backup-pass` ไว้นอกเครื่อง** (ตู้เซฟ / password manager ของบริษัท) — หายแล้วถอดไฟล์สำรองไม่ได้

### กู้คืนข้อมูล

**1. ถอดไฟล์สำรอง** แล้ววางไฟล์กลับ — ต้องวาง `.env` ก่อนเปิดฐานข้อมูลครั้งแรก (รหัสผ่านฐานถูกตั้งตอนสร้าง volume)

```bash
sha256sum -c it-system-YYYYmmdd-HHMM.tar.gz.enc.sha256
mkdir restore && openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass file:/root/.it-system-backup-pass \
  -in it-system-YYYYmmdd-HHMM.tar.gz.enc | tar -xzf - -C restore
# restore/express/.env, restore/.env  → วางกลับที่เดิม (APP_KEY ต้องตรง)
# restore/storage/private              → คัดลอกกลับไปที่ storage/private
```

**2. กู้ฐานข้อมูล** — เลือกตามไฟล์ที่ได้ใน `restore/`

MySQL (`it_system.sql.gz`):

```bash
gunzip -c restore/it_system.sql.gz | docker exec -i it_mysql sh -c 'exec mysql -uroot -p"$MYSQL_ROOT_PASSWORD" it_system'
docker compose up -d --build express
```

PostgreSQL (`it_system.dump` — `restore/.env` มี `IT_DB_CLIENT=postgres`) ต้องกู้ลง**ฐานว่าง**:

```bash
docker compose stop express
docker compose --profile postgres up -d pgsql
# รอจนสร้างฐานเสร็จ (ตรวจผ่าน TCP — ช่วง init ครั้งแรกยังไม่รับ TCP)
until docker exec it_pgsql pg_isready -h 127.0.0.1 -d it_system; do sleep 2; done
docker cp restore/it_system.dump it_pgsql:/tmp/it_system.dump
docker exec it_pgsql pg_restore -U postgres -d it_system --exit-on-error /tmp/it_system.dump
docker exec it_pgsql rm -f /tmp/it_system.dump
docker compose --profile postgres up -d --build express
```

**ไฟล์สำรองเก่า** — ถ้า `pg_restore` ล้มด้วย `type "citext" does not exist` แปลว่า dump มาจากฐานที่ยังไม่ได้รัน migration
`20261229090000_subject_ref_search_path` ให้เก็บฐานที่กู้ค้างไว้ สร้างฐานว่างใหม่ แล้วกู้ 2 รอบ:

```bash
docker compose stop express
docker exec it_pgsql psql -U postgres -d postgres -c 'ALTER DATABASE it_system RENAME TO it_system_failed_restore'
docker exec it_pgsql createdb -U postgres -O it_app it_system
docker cp restore/it_system.dump it_pgsql:/tmp/it_system.dump
docker exec it_pgsql pg_restore -U postgres -d it_system --exit-on-error --section=pre-data /tmp/it_system.dump
docker exec it_pgsql psql -U postgres -d it_system -v ON_ERROR_STOP=1 -c 'ALTER FUNCTION public.eam_subject_ref(text) SET search_path = pg_catalog, public'
docker exec it_pgsql pg_restore -U postgres -d it_system --exit-on-error --section=data --section=post-data /tmp/it_system.dump
docker exec it_pgsql rm -f /tmp/it_system.dump
docker compose --profile postgres up -d --build express
docker compose --profile postgres exec express npx prisma migrate deploy   # ฐานจะได้ migration ข้างต้น — dump ครั้งต่อไปกู้รอบเดียวได้
```

ถ้า `it_system` มีตารางอยู่แล้ว (`pg_restore` แจ้ง `already exists`) ให้เปลี่ยนชื่อฐานเดิมเก็บไว้แล้วสร้างฐานว่างใหม่ (หยุด `express` ก่อน) จากนั้นรัน `docker cp` และ `pg_restore` อีกครั้ง:

```bash
docker exec it_pgsql psql -U postgres -d postgres -c 'ALTER DATABASE it_system RENAME TO it_system_before_restore'
docker exec it_pgsql createdb -U postgres -O it_app it_system
```

**3. เก็บกวาด**

```bash
rm -rf restore                                        # ไฟล์ที่ถอดแล้วมีข้อมูลลับ — ลบทิ้งหลังกู้คืน
```

ทดสอบกู้คืนกับเครื่องสำรองอย่างน้อยเดือนละครั้ง — ไฟล์สำรองที่ไม่เคยลองกู้คืน = ไม่แน่ใจว่าใช้ได้

## 6. อัปเดตเวอร์ชัน

ใช้ PostgreSQL (`IT_DB_CLIENT=postgres`): ใส่ `--profile postgres` ต่อจาก `docker compose` ทุกคำสั่งด้านล่าง

```bash
git pull
sudo bash deploy/backup.sh                                  # สำรองก่อนเสมอ (ได้ฐานตาม IT_DB_CLIENT)
docker compose --profile web build express frontend         # build ก่อน — migration ใหม่อยู่ใน image
docker compose run --rm express npx prisma migrate deploy   # migration ใหม่
docker compose --profile web up -d express frontend
docker compose exec express npm run security:check:prod     # ต้องไม่มี FAIL
(cd express && npm audit --omit=dev) && (cd frontend && npm audit --omit=dev)   # ต้องไม่มี high / critical
```
