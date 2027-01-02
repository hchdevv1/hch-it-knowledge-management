-- 02b D1 login throttle — ย้อนกลับ
-- กันรันโดยไม่ตั้งใจ: down ทิ้งตารางและข้อมูล ใช้ได้เฉพาะสภาพแวดล้อมซ้อม/ก่อนมีข้อมูลจริง
-- ต้องตั้งค่า hchit.allow_down=yes ในการเชื่อมต่อนั้น เช่น PGOPTIONS="-c hchit.allow_down=yes"
DO $$
BEGIN
  IF current_setting('hchit.allow_down', true) IS DISTINCT FROM 'yes' THEN
    RAISE EXCEPTION 'down ถูกปฏิเสธ: ตั้ง hchit.allow_down=yes ถ้าแน่ใจว่าอยู่ในสภาพแวดล้อมซ้อม (down ลบข้อมูล)';
  END IF;
END $$;

SET search_path = hchit_km, public;

DROP TABLE login_attempts;
