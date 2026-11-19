# ติดตั้ง Claude Code plugins บนเครื่องใหม่

ชุด plugin ที่ใช้กับ Project นี้ (ติดตั้งระดับ user = ใช้ได้ทุก Project ในเครื่อง)

| Plugin | ทำอะไร | ต้องสั่งเองไหม | สถานะ |
|---|---|---|---|
| `claude-mem@thedotmack` | จำงานข้าม session (เก็บในเครื่อง `~/.claude-mem/`) | ไม่ต้อง — ทำงานเอง, ค้นความจำ = ถามได้เลย | เปิด |
| `superpowers@superpowers-dev` | skill วิธีทำงาน: วางแผน, TDD, ดีบั๊กอย่างเป็นระบบ, ตรวจก่อนบอกเสร็จ, code review | ไม่ต้อง — Claude หยิบใช้เอง | เปิด |
| `impeccable@impeccable` | ออกแบบ/ตรวจ UI — `/impeccable audit`, `critique`, `polish`, `layout` ฯลฯ | ส่วนใหญ่สั่งเอง (มี hook ตรวจไฟล์ UI ที่แก้) | เปิด |
| `task-observer@one-skill-to-rule-them-all` | จดการแก้/งานซ้ำ แล้วเสนอปรับ skill | — | **ติดตั้งแต่ปิดไว้** (ทำงานทุกรอบ เปลือง และออกแบบมาสำหรับ Cowork) |

กฎใน `CLAUDE.md` มาก่อน skill ของ plugin เสมอ

## วิธีที่ 1 — ให้ Claude ติดตั้งให้ (แนะนำ)

เปิด Claude Code บนเครื่องใหม่ (ในโฟลเดอร์ Project นี้) แล้ววางข้อความนี้:

```text
อ่าน docs/claude-plugins-setup.md แล้วติดตั้งตามวิธีที่ 2 ให้ครบทุกขั้น
(ใช้คำสั่ง `claude plugin ...` ใน shell ไม่ใช่ /plugin) ตรวจผลด้วยขั้นที่ 6 แล้วสรุปให้
```

Claude ทำได้ทุกขั้นเอง สิ่งที่ต้องทำเอง:
- กดอนุญาตคำสั่งถ้ามีถาม
- ถ้า Bun ติดตั้งใหม่แล้ว shell ยังไม่เห็น `bun` — Claude เรียกด้วย path เต็ม `%USERPROFILE%\.bun\bin\bun.exe` ได้
- **ปิดแล้วเปิดแอป Claude ใหม่** หลังติดตั้งเสร็จ plugin จึงเริ่มทำงาน

## วิธีที่ 2 — สั่งเอง (Windows · PowerShell)

ต้องมี Claude Code และ Node.js ก่อน

### 1. ติดตั้ง Bun (claude-mem ใช้)

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -c "irm bun.sh/install.ps1 | iex"
```

แล้วปิด/เปิด PowerShell ใหม่ (macOS/Linux: `curl -fsSL https://bun.sh/install | bash`)

### 2. เพิ่ม marketplace

```powershell
claude plugin marketplace add thedotmack/claude-mem
claude plugin marketplace add obra/superpowers
claude plugin marketplace add pbakaus/impeccable
claude plugin marketplace add rebelytics/one-skill-to-rule-them-all
```

### 3. ติดตั้ง plugin (ทุก Project)

```powershell
claude plugin install claude-mem@thedotmack --scope user
claude plugin install superpowers@superpowers-dev --scope user
claude plugin install impeccable@impeccable --scope user
claude plugin install task-observer@one-skill-to-rule-them-all --scope user
```

### 4. ปิด task-observer

```powershell
claude plugin disable task-observer@one-skill-to-rule-them-all
```

### 5. เปิดสำรองความจำ claude-mem (ทุก 24 ชม. เก็บ 7 ชุด)

```powershell
node -e "const fs=require('fs'),os=require('os'),p=require('path');const d=p.join(os.homedir(),'.claude-mem'),f=p.join(d,'settings.json');fs.mkdirSync(d,{recursive:true});const s=fs.existsSync(f)?JSON.parse(fs.readFileSync(f,'utf8')):{};const t=s.env&&typeof s.env==='object'?s.env:s;t.CLAUDE_MEM_BACKUP_ENABLED='true';t.CLAUDE_MEM_BACKUP_INTERVAL_HOURS='24';t.CLAUDE_MEM_BACKUP_RETAIN_COUNT='7';fs.writeFileSync(f,JSON.stringify(s,null,2)+'\n',{mode:0o600});console.log('backup on')"
npx -y claude-mem restart
```

### 6. ตรวจผล

```powershell
claude plugin list               # 3 ตัว enabled, task-observer disabled
npx claude-mem backup status     # ต้องเห็นเวลารอบสำรองถัดไป
```

แล้วปิด/เปิดแอป Claude ใหม่

## หมายเหตุ

- `skill-observations/` และ `skill-updates/` (ของ task-observer) อยู่ใน `.gitignore` แล้ว
- ความจำ claude-mem ไม่ย้ายตามเครื่อง — คัดลอกไฟล์สำรองจาก `~/.claude-mem/backups/auto/` ไปเครื่องใหม่ แล้ว `npx claude-mem restore <ไฟล์>`
- สำรองอยู่ในเครื่องเดียวกัน — เครื่อง/ดิสก์เสียหายไปด้วย ควรคัดลอกโฟลเดอร์สำรองไว้ที่อื่นเป็นระยะ
- เปิด/ปิด plugin: `claude plugin enable|disable <ชื่อ@marketplace>` (มีผลเมื่อเปิด session ใหม่)
- ดูความจำผ่านเว็บ: http://localhost:37777 (ขณะ worker ทำงาน)
