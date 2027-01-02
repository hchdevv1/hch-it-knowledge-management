-- 02b D1 login throttle (Module 1) — นับการ login ที่ล้มเหลว เพื่อจำกัดความถี่ (NFR-SEC-05, P4-53)
-- รันด้วย hchit_km_owner
SET search_path = hchit_km, public;

-- @table login_attempts | การ login ที่ล้มเหลวแต่ละครั้ง ใช้นับ "ผิด 5 ครั้งใน 15 นาที" ต่อรหัสพนักงานและต่อ IP; worker ลบแถวเก่า | NFR-SEC-05
CREATE TABLE login_attempts (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_code text,                                  -- รหัสที่ผู้ใช้พิมพ์ (ตัดช่องว่าง ตัวพิมพ์เล็ก; ไม่ต้องมีอยู่ใน users) ว่าง = ไม่ตรงรูปแบบรหัสพนักงาน (กันเก็บรหัสผ่านที่พิมพ์ผิดช่อง) นับตาม IP อย่างเดียว
  ip_address    inet,                                  -- IP ของผู้พยายาม
  attempted_at  timestamptz NOT NULL DEFAULT now(),    -- เวลาที่ล้มเหลว
  CONSTRAINT ck_login_attempts_code CHECK (employee_code IS NULL OR (btrim(employee_code) <> '' AND char_length(employee_code) <= 100)),
  CONSTRAINT ck_login_attempts_who CHECK (employee_code IS NOT NULL OR ip_address IS NOT NULL)  -- ต้องรู้อย่างน้อยรหัสหรือ IP จึงนับได้
);
-- นับตามรหัสพนักงานและตาม IP ในช่วงเวลาล่าสุด
CREATE INDEX ix_login_attempts_code ON login_attempts (employee_code, attempted_at);
CREATE INDEX ix_login_attempts_ip   ON login_attempts (ip_address, attempted_at);

-- แอปเขียนเมื่อล้มเหลว อ่านเพื่อนับ และลบของเก่า (หรือของผู้ใช้ที่ login สำเร็จ); ไม่แก้แถว
GRANT SELECT, INSERT, DELETE ON login_attempts TO hchit_km_app;

-- role readonly (รายงาน) ไม่ควรเห็น login_attempts: default privileges ให้ SELECT ทุกตาราง จึงถอนเฉพาะตารางนี้
REVOKE SELECT ON login_attempts FROM hchit_km_readonly;
