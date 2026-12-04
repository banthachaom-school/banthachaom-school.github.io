# ระบบเก็บค่ารถ — คู่มือติดตั้งและดูแลระบบ

ระบบเก็บค่ารถนักเรียน โรงเรียนบ้านท่าชะอม
ใช้ Google Sheet **เล่มเดียวกับระบบออมทรัพย์** (อ่านชีต `นักเรียน` อย่างเดียว) แต่โปรเจกต์ Apps Script แยกต่างหาก และเชื่อมต่อผ่าน **School Portal → Supabase Edge Gateway (`school-gas-gateway`)**

## โครงสร้างข้อมูลใน Google Sheets

| ชีต | หน้าที่ | รีเซตตามเทอม? |
|---|---|---|
| `นักเรียน` | รายชื่อนักเรียน (ของระบบออมทรัพย์ — อ่านอย่างเดียว) | — |
| `คนนั่งรถ` | รายชื่อคนนั่งรถและสายรถ | ❌ อยู่ถาวร |
| `ค่ารถ` | บันทึกจ่ายรายเดือน (1 แถว = 1 เดือนที่จ่าย) | แยกตาม `ปีการศึกษา` + `เทอม` |
| `บันทึกเงินนอก` | รายรับถาวร (เฉพาะ `transport:admin`) | ❌ อยู่ถาวร |
| `ค่ารถ_audit` | บันทึกประวัติคำขอและ idempotency receipt | ❌ อยู่ถาวร |

## ตั้งค่าอัตราค่ารถ (หัวไฟล์ `Code.gs`)

```js
const FARE_PER_MONTH = 100;
const TERM_MONTHS = {
  '1': ['มิ.ย.','ก.ค.','ส.ค.','ก.ย.'],   // เทอม 1 = 4 เดือน
  '2': ['พ.ย.','ธ.ค.','ม.ค.','ก.พ.']    // เทอม 2 = 4 เดือน
};
```

หน้าเว็บจะคำนวณข้อความปุ่มจ่ายทั้งเทอม (`จ่าย ...`) อัตโนมัติจาก `farePerMonth * monthList.length`

## การเข้าใช้งานและสิทธิ์

- ต้องล็อกอินผ่าน **School Portal** ด้วยบัญชีโรงเรียน (`js/school-auth.js`) เท่านั้น — ห้ามวาง Apps Script Web App URL ใน `index.html` และ `doGet` จะปฏิเสธคำขอตรงทั้งหมด
- **`transport:admin`**: ดูและจัดการได้ทุกชั้น + เห็นแท็บ "เงินนอก" (`getExternalLog`, `recordExternal`, `deleteExternal`, `initSheets`)
- **`transport:read` / `transport:write`**: ดูและบันทึกได้เฉพาะชั้นที่ได้รับมอบหมาย (`allowedGrades`)

## ขั้นตอน Deploy Apps Script

1. ใช้โปรเจกต์ Apps Script แบบ standalone (แยกจากระบบออมทรัพย์)
2. ตั้งค่า **Script Properties** ใน Apps Script:
   - `GATEWAY_HMAC_SECRET` = คีย์เดียวกับ `TRANSPORT_GAS_HMAC_SECRET` ใน Supabase Edge Function
3. อัปโหลดโค้ดเฉพาะ `Code.gs` และ `appsscript.json` (โฟลเดอร์นี้มี `.claspignore` บังคับ allowlist กันไฟล์อื่นหลุดขึ้น Apps Script)
4. Deploy เป็น Web App (Execute as = **Me**, Who has access = **Anyone** — เพราะการตรวจสอบสิทธิ์ทำผ่าน HMAC Signed Envelope จาก Edge Gateway)
5. นำ Web App URL ไปตั้งใน secret `TRANSPORT_GAS_URL` ของ Supabase Edge Function `school-gas-gateway` (ไม่ใส่ในฝั่ง browser)
6. รัน `initSheets` ครั้งแรกจากเมนู `🚌 ระบบค่ารถ` ใน Google Sheet หรือผ่าน admin gateway action เพื่อสร้างชีตให้ครบ

## หมายเหตุไฟล์เก่า

- หากยังมีไฟล์ `รหัส.js` (สำเนาเก่าก่อนระบบ Gateway) อยู่ในเครื่อง `.claspignore` จะกันไม่ให้ถูกอัปโหลดขึ้น Apps Script และสามารถลบออกได้เมื่อไม่ต้องการเก็บสำเนาเก่าแล้ว
