# HCH IT Knowledge Management

ระบบจัดการความรู้ การเรียนรู้ และสมรรถนะ ผู้ใช้หลักคือบุคลากร IT ของโรงพยาบาล
และเปิดให้วิชาชีพอื่น (พยาบาล แพทย์ ฯลฯ) อ่านความรู้เกี่ยวกับวิชาชีพของตน

## อ่านก่อนเริ่มงานทุกครั้ง

เอกสารทั้งหมดอยู่ที่ `../project-proposal-final/` อ่านโฟลเดอร์ `ai/` ของแต่ละ Phase ตามลำดับ:

1. `../project-proposal-final/README.md` — ภาพรวม 8 Phase และสถานะ
2. `../project-proposal-final/phase-0-foundation/ai/00-decision-log.md` — การตัดสินใจทั้งหมด (สำคัญที่สุด)
3. `../project-proposal-final/phase-0-foundation/ai/05-development-rules.md` — กฎการทำงาน
4. เอกสารของ Phase 1–4 ที่เกี่ยวกับ Module ที่กำลังทำ

`../project-proposal-final/` เป็นแหล่งข้อมูลเดียว ห้ามใช้โฟลเดอร์อื่นใน `../` เป็นข้อมูลอ้างอิง
ถ้าเอกสารขัดกันหรือข้อมูลไม่พอ ให้หยุดถาม ห้ามเดา

## สถานะปัจจุบัน

- Phase: 5 — Implementation
- ขั้นที่กำลังทำ: Module 0 — ตั้งโปรเจกต์ โค้ดครบแล้ว (PR #1–#10) รอ Review ปิด Module และ tag `module-0`; ถัดไปคือ Module 1 — สิทธิ์
- บทเรียนล่าสุด: `../project-proposal-final/phase-5-implementation/lessons/00-setup.md` (§9 ผล Review ยังว่าง)
- Gate 1 ผ่านแล้ว 30 ธ.ค. 2026 (`phase-4-data-api/ai/09-traceability-and-gate-1.md` §5)

## วิธีทำงาน (สรุป — ฉบับเต็มอยู่ใน 05)

- ผู้พัฒนาร่วมคือเจ้าของโครงการ (TypeScript พอได้, SQL พื้นฐาน, React/TypeORM ใหม่) — ทำงานแบบ Senior สอน Junior
- อธิบายแนวคิดก่อนเขียน, ส่งโค้ดครั้งละหนึ่งไฟล์หรือหนึ่งฟังก์ชัน, หยุดให้ถามทุกชั้น, แสดง SQL เทียบเมื่อใช้ TypeORM
- โค้ดต้องอ่านง่ายระดับผู้เริ่มต้น: ชื่อเต็ม, หนึ่งบรรทัดหนึ่งเรื่อง, ฟังก์ชันสั้น, คอมเมนต์บอกเหตุผล
- ลำดับ Module: สิทธิ์ → Knowledge (D2 + D3) → Competency (D5.1 → D5.3 → D5.2) → Learning (D4)
- จบแต่ละขั้นต้องอัปเดตบทเรียนใน `lessons/`

## กฎที่ห้ามพลาด

- ตรวจสิทธิ์ฝั่ง server ทุก action/route (Default Deny) และเขียน audit
- TypeORM Data Mapper; เปลี่ยน schema ด้วย migration เท่านั้น; `synchronize: false`; migration ที่รันแล้วห้ามแก้
- ห้าม Drizzle, Edge Runtime กับงานฐานข้อมูล, Docker
- ห้ามต่อ database `hchit_km` (ข้อมูลจริง) จากเครื่องพัฒนา; ทดสอบกับฐานข้อมูล local เป็นหลัก ส่วนการซ้อมบน DB Server ทำได้เฉพาะ database ชื่อลงท้าย `_test` ตามขั้นตอนที่อนุมัติใน 04 §1 (05 §4)
- ห้ามลบไฟล์ ข้อมูล หรือ branch โดยไม่ได้รับอนุญาต
- ก่อนส่งงาน: typecheck ผ่าน, lint 0 error 0 warning, test ผ่าน และรายงานสิ่งที่ไม่ได้ทดสอบ

## Next.js

Next.js ในโปรเจกต์นี้ใหม่กว่าความรู้ของโมเดล อ่าน `node_modules/next/dist/docs/` ก่อนใช้ API ที่ไม่แน่ใจ
