-- 00 base (Module 0) — ฟังก์ชันกลางและสิทธิ์เริ่มต้นของ schema
-- รันด้วย hchit_km_owner หลัง bootstrap.sql
SET search_path = hchit_km, public;

-- ใส่เวลาปัจจุบันลง updated_at ทุกครั้งที่แถวถูกแก้ (ใช้กับทุกตารางที่มีคอลัมน์ updated_at)
CREATE FUNCTION set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$;

-- ตาข่ายชั้นสุดท้ายของตารางหลักฐาน: ห้าม UPDATE และ DELETE
-- (แอปไม่มีสิทธิ์ UPDATE/DELETE ตารางเหล่านี้อยู่แล้ว trigger นี้กันกรณีใช้ role อื่น)
CREATE FUNCTION forbid_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '%: แก้ไขหรือลบไม่ได้ (append-only) — คำสั่ง % ถูกปฏิเสธ', TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'restrict_violation';
END $$;

-- ตารางที่สร้างในอนาคตทุกตาราง: role readonly อ่านได้อัตโนมัติ
ALTER DEFAULT PRIVILEGES FOR ROLE hchit_km_owner IN SCHEMA hchit_km
  GRANT SELECT ON TABLES TO hchit_km_readonly;

-- function ใน schema นี้ไม่เปิดให้ทุกคนเรียกโดยอัตโนมัติ (GRANT EXECUTE ทีละตัว)
ALTER DEFAULT PRIVILEGES FOR ROLE hchit_km_owner
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;  -- ต้องเป็นแบบไม่ระบุ schema จึงถอนค่าเริ่มต้นของ PostgreSQL ได้
