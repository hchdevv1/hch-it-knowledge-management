-- bootstrap.sql — รันครั้งเดียวต่อ environment โดยผู้ดูแลฐานข้อมูล (superuser) ด้วย psql
-- ไม่ใช่ migration: สร้าง role, database, schema และ extension ที่ migration ต้องใช้
-- ห้ามใส่รหัสผ่านในไฟล์นี้ — ตั้งรหัสผ่านหลังรันด้วยคำสั่ง \password <role> ใน psql
--
-- วิธีรัน: ต้องส่งชื่อ locale ของระบบปฏิบัติการของ DB server เสมอ (ไม่มีค่าเริ่มต้น เพื่อกันสร้าง role ค้างครึ่งทาง)
--   Windows (production):  psql -U postgres -v ON_ERROR_STOP=1 -v libc_locale="English_United States.874" -f bootstrap.sql
--   Ubuntu:                psql -U postgres -v ON_ERROR_STOP=1 -v libc_locale="C.UTF-8" -f bootstrap.sql
-- libc_locale มีผลต่อ lc_ctype ที่ pg_trgm ใช้ตัดคำไทย (guard ด้านล่างจะหยุดถ้าตัดคำไทยไม่ได้)
-- การเรียงลำดับภาษาไทยไม่ขึ้นกับตัวแปรนี้ เพราะใช้ ICU th-TH เสมอ
-- หมายเหตุ: ไฟล์นี้ไม่ใช่ transaction; ถ้าล้มหลังสร้าง role แล้ว ให้ลบ role hchit_km_* ที่เพิ่งสร้างก่อนรันใหม่
-- ชื่อ locale ผูกกับระบบปฏิบัติการ: dump จาก Windows ไปกู้บน Linux ต้องสร้าง database ใหม่ด้วย bootstrap และ libc_locale ของ Linux

\if :{?libc_locale}
\else
  \echo 'ต้องระบุ -v libc_locale=<ชื่อ locale ของระบบปฏิบัติการ> (ดูวิธีรันด้านบน)'
  \quit
\endif

-- 1) DB role ทั้ง 3 ตัว (Phase 4 §01 §6)
CREATE ROLE hchit_km_owner LOGIN;      -- เจ้าของ schema ใช้รัน migration ตอน deploy เท่านั้น
CREATE ROLE hchit_km_app LOGIN;        -- แอปและ worker ใช้ตอนทำงาน
CREATE ROLE hchit_km_readonly LOGIN;   -- รายงานและการตรวจสอบ อ่านอย่างเดียว

-- 2) Database: ภาษาไทยเรียงลำดับด้วย ICU locale th-TH (PostgreSQL 15 ขึ้นไป)
CREATE DATABASE hchit_km
  OWNER hchit_km_owner
  ENCODING 'UTF8'
  TEMPLATE template0
  LOCALE_PROVIDER icu
  ICU_LOCALE 'th-TH'
  LOCALE :'libc_locale';

REVOKE CONNECT ON DATABASE hchit_km FROM PUBLIC;
REVOKE TEMP ON DATABASE hchit_km FROM PUBLIC;           -- ไม่ให้ role ที่ไม่เกี่ยวข้องสร้างตารางชั่วคราว
GRANT TEMP ON DATABASE hchit_km TO hchit_km_owner, hchit_km_app;
GRANT CONNECT ON DATABASE hchit_km TO hchit_km_owner, hchit_km_app, hchit_km_readonly;

\connect hchit_km

-- 3) Extension สำหรับค้นหาภาษาไทย (P0-05) — ติดตั้งใน public ให้ทุก role ใช้ได้
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA public;

-- 3.1) ตรวจว่า locale ของ database แยกภาษาไทยเป็น trigram ได้ ถ้าไม่ได้ index ค้นหาจะใช้ไม่ได้
--      (วัดบนเครื่องทดสอบ 10,000 บทความ: มี trigram 10 ms, ไม่มี 900 ms — เกือบเกินเกณฑ์ AS-09)
--      ถ้าล้มตรงนี้: ลบ database แล้วสร้างใหม่โดยใช้ LC_CTYPE ที่รู้จักอักษรไทย เช่น 'th_TH.UTF-8' (ต้อง locale-gen ก่อน)
DO $$
BEGIN
  IF public.show_trgm('เครื่องพิมพ์') = '{}' THEN
    RAISE EXCEPTION 'locale ของ database (lc_ctype = %) แยกอักษรไทยเป็น trigram ไม่ได้', current_setting('lc_ctype');
  END IF;
END $$;

-- 4) Schema ของระบบ เจ้าของคือ hchit_km_owner
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
CREATE SCHEMA hchit_km AUTHORIZATION hchit_km_owner;
GRANT USAGE ON SCHEMA hchit_km TO hchit_km_app, hchit_km_readonly;

-- 5) ให้ทุก role หาตารางใน hchit_km ก่อน
ALTER ROLE hchit_km_owner    IN DATABASE hchit_km SET search_path = hchit_km, public;
ALTER ROLE hchit_km_app      IN DATABASE hchit_km SET search_path = hchit_km, public;
ALTER ROLE hchit_km_readonly IN DATABASE hchit_km SET search_path = hchit_km, public;

-- 6) เวลาในฐานข้อมูลเป็น UTC เสมอ (BR-G-04) — แอปแปลงเป็นเวลาไทยตอนแสดงผล
ALTER DATABASE hchit_km SET timezone = 'UTC';
