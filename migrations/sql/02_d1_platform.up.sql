-- 02 D1 platform (Module 1) — session, audit log, outbox
-- รันด้วย hchit_km_owner
SET search_path = hchit_km, public;

-- @table user_sessions | session หลัง login ผ่าน HIS; cookie เก็บ token ตัวจริง DB เก็บแค่ hash | G-01, NFR-SEC-02
CREATE TABLE user_sessions (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash   bytea       NOT NULL,                      -- SHA-256 ของ token ใน cookie (ไม่เก็บ token ตัวจริง)
  user_id      uuid        REFERENCES users (id),         -- Local User (ว่าง = ผู้ใช้ HIS ที่ไม่มี Local User)
  his_usercode text,                                      -- usercode จาก HIS (ใช้เมื่อไม่มี Local User)
  his_username text,                                      -- ชื่อจาก HIS ตอน login
  his_rolecode text,                                      -- rolecode จาก HIS ตอน login (ใช้หากลุ่มของผู้ไม่มี Local User)
  his_location text,                                      -- location จาก HIS ตอน login
  ip           inet,                                      -- IP ตอน login
  user_agent   text,                                      -- browser ตอน login
  created_at   timestamptz NOT NULL DEFAULT now(),        -- เวลา login
  last_seen_at timestamptz NOT NULL DEFAULT now(),        -- ใช้งานล่าสุด (อัปเดตไม่เกินนาทีละครั้ง)
  expires_at   timestamptz NOT NULL,                      -- หมดอายุ (เลื่อนออกเมื่อใช้งาน)
  CONSTRAINT ux_user_sessions_token UNIQUE (token_hash),
  CONSTRAINT ck_user_sessions_identity CHECK (user_id IS NOT NULL OR his_usercode IS NOT NULL),
  CONSTRAINT ck_user_sessions_expiry CHECK (expires_at > created_at)
);
CREATE INDEX ix_user_sessions_user ON user_sessions (user_id);
CREATE INDEX ix_user_sessions_expires ON user_sessions (expires_at);

-- @table audit_logs | บันทึกการกระทำสำคัญ แก้หรือลบไม่ได้; แบ่ง partition รายเดือน เก็บ 3 ปี | NFR-SEC-04, FR-D1-10
CREATE SEQUENCE audit_logs_id_seq;
CREATE TABLE audit_logs (
  id                  bigint      NOT NULL DEFAULT nextval('audit_logs_id_seq'), -- เลขลำดับ
  occurred_at         timestamptz NOT NULL DEFAULT now(),  -- เวลาที่เกิด (ใช้แบ่ง partition)
  actor_user_id       uuid        REFERENCES users (id),   -- ผู้กระทำ (ว่าง = ระบบ หรือผู้ที่ไม่มี Local User)
  actor_employee_code text,                                -- รหัสพนักงานของผู้กระทำ ณ ตอนนั้น
  source_domain       text        NOT NULL,                -- Domain ที่บันทึก: D1 | D2 | D3 | D4 | D5
  action              text        NOT NULL,                -- การกระทำ เช่น role.assign, article.publish
  resource_type       text        NOT NULL,                -- ชนิดข้อมูล เช่น user, article
  resource_id         text,                                -- id ของข้อมูล
  result              text        NOT NULL,                -- SUCCESS | FAILURE | DENIED
  old_values          jsonb,                               -- ค่าก่อนแก้ (ห้ามมีรหัสผ่าน token หรือข้อมูลลับ)
  new_values          jsonb,                               -- ค่าหลังแก้ (ห้ามมีข้อมูลลับเช่นกัน)
  ip_address          inet,                                -- IP ของผู้กระทำ
  user_agent          text,                                -- browser ของผู้กระทำ
  request_id          text,                                -- รหัสคำขอ ใช้เชื่อมกับ log ของแอป
  metadata            jsonb       NOT NULL DEFAULT '{}'::jsonb, -- ข้อมูลเพิ่มเติม
  CONSTRAINT pk_audit_logs PRIMARY KEY (id, occurred_at),
  CONSTRAINT ck_audit_logs_domain CHECK (source_domain IN ('D1', 'D2', 'D3', 'D4', 'D5')),
  CONSTRAINT ck_audit_logs_result CHECK (result IN ('SUCCESS', 'FAILURE', 'DENIED'))
) PARTITION BY RANGE (occurred_at);
ALTER SEQUENCE audit_logs_id_seq OWNED BY audit_logs.id;
CREATE TABLE audit_logs_default PARTITION OF audit_logs DEFAULT; -- รับแถวที่ไม่มี partition รองรับ (ไม่ควรมีแถว)
CREATE INDEX ix_audit_logs_actor    ON audit_logs (actor_user_id, occurred_at DESC);
CREATE INDEX ix_audit_logs_resource ON audit_logs (resource_type, resource_id, occurred_at DESC);
CREATE INDEX ix_audit_logs_action   ON audit_logs (action, occurred_at DESC);
CREATE TRIGGER trg_audit_logs_append_only BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

-- สร้าง partition รายเดือนล่วงหน้า (worker เรียกทุกวัน); ทำงานด้วยสิทธิ์ owner เพราะแอปไม่มีสิทธิ์ CREATE TABLE
CREATE FUNCTION ensure_audit_partitions(months_ahead integer DEFAULT 3) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = hchit_km, pg_temp AS $$
DECLARE
  m       date    := date_trunc('month', now() AT TIME ZONE 'UTC')::date;
  name    text;
  created integer := 0;
BEGIN
  IF months_ahead < 0 OR months_ahead > 24 THEN
    RAISE EXCEPTION 'months_ahead ต้องอยู่ระหว่าง 0 ถึง 24';
  END IF;
  FOR i IN 0..months_ahead LOOP
    name := 'audit_logs_' || to_char(m, 'YYYY_MM');
    IF to_regclass('hchit_km.' || name) IS NULL THEN
      EXECUTE format('CREATE TABLE hchit_km.%I PARTITION OF hchit_km.audit_logs FOR VALUES FROM (%L) TO (%L)',
                     name, m::timestamptz, (m + interval '1 month')::date::timestamptz);
      EXECUTE format('GRANT SELECT ON hchit_km.%I TO hchit_km_readonly', name);
      created := created + 1;
    END IF;
    m := (m + interval '1 month')::date;
  END LOOP;
  RETURN created;
END $$;

-- ลบ partition ที่ทั้งเดือนเก่ากว่าวันที่กำหนด (ใช้เมื่อพ้นอายุเก็บ 3 ปี; DBA สำรองก่อน)
CREATE FUNCTION drop_audit_partitions_before(cutoff date) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = hchit_km, pg_temp AS $$
DECLARE
  part    record;
  dropped integer := 0;
BEGIN
  IF cutoff > (now() - interval '3 years')::date THEN
    RAISE EXCEPTION 'ลบได้เฉพาะข้อมูลที่เก่ากว่า 3 ปี (cutoff ต้องไม่เกิน %)', (now() - interval '3 years')::date;
  END IF;
  FOR part IN
    SELECT c.relname
    FROM pg_inherits i
    JOIN pg_class c ON c.oid = i.inhrelid
    WHERE i.inhparent = 'hchit_km.audit_logs'::regclass
      AND c.relname ~ '^audit_logs_[0-9]{4}_[0-9]{2}$'
  LOOP
    IF (to_date(substr(part.relname, 12), 'YYYY_MM') + interval '1 month')::date <= cutoff THEN
      EXECUTE format('DROP TABLE hchit_km.%I', part.relname);
      dropped := dropped + 1;
    END IF;
  END LOOP;
  RETURN dropped;
END $$;

SELECT ensure_audit_partitions(3); -- เดือนปัจจุบัน + 3 เดือนข้างหน้า

-- @table outbox_events | เหตุการณ์ข้าม Domain ที่บันทึกใน transaction เดียวกับข้อมูล แล้ว worker ส่งต่อ | Phase 0 §03
CREATE TABLE outbox_events (
  id             uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type     text        NOT NULL,                     -- ชนิดเหตุการณ์ เช่น knowledge.article.published
  aggregate_type text        NOT NULL,                     -- ชนิดข้อมูลต้นทาง เช่น article
  aggregate_id   text        NOT NULL,                     -- id ของข้อมูลต้นทาง
  payload        jsonb       NOT NULL DEFAULT '{}'::jsonb, -- รายละเอียดเหตุการณ์ (ห้ามมีข้อมูลลับ)
  occurred_at    timestamptz NOT NULL DEFAULT now(),       -- เวลาที่เกิด
  available_at   timestamptz NOT NULL DEFAULT now(),       -- ส่งได้ตั้งแต่เวลานี้ (เลื่อนเมื่อส่งไม่สำเร็จ)
  dispatched_at  timestamptz,                              -- ส่งครบทุกผู้รับแล้ว (ว่าง = ยังค้าง)
  attempts       integer     NOT NULL DEFAULT 0,           -- จำนวนครั้งที่พยายามส่ง
  last_error     text,                                     -- ข้อผิดพลาดล่าสุด
  CONSTRAINT ck_outbox_events_attempts CHECK (attempts >= 0)
);
CREATE INDEX ix_outbox_events_pending ON outbox_events (available_at) WHERE dispatched_at IS NULL;

-- @table outbox_consumptions | ผู้รับคนไหนประมวลผลเหตุการณ์ไหนแล้ว กันทำซ้ำ | Phase 0 §03
CREATE TABLE outbox_consumptions (
  event_id     uuid        NOT NULL REFERENCES outbox_events (id), -- เหตุการณ์
  consumer     text        NOT NULL,                     -- ชื่อผู้รับ เช่น d4.course-link
  processed_at timestamptz NOT NULL DEFAULT now(),       -- เวลาประมวลผลสำเร็จ
  CONSTRAINT pk_outbox_consumptions PRIMARY KEY (event_id, consumer)
);

-- สิทธิ์ของแอป (Phase 4 §01 §6.1)
GRANT SELECT, INSERT, UPDATE, DELETE ON user_sessions TO hchit_km_app;
GRANT SELECT, INSERT                 ON audit_logs TO hchit_km_app;
GRANT SELECT, INSERT, UPDATE         ON outbox_events TO hchit_km_app;
GRANT SELECT, INSERT                 ON outbox_consumptions TO hchit_km_app;
GRANT USAGE                          ON SEQUENCE audit_logs_id_seq TO hchit_km_app;
GRANT EXECUTE ON FUNCTION ensure_audit_partitions(integer), drop_audit_partitions_before(date) TO hchit_km_app;

-- role readonly (รายงาน) ไม่ควรเห็น user_sessions: default privileges ให้ SELECT ทุกตาราง จึงถอนเฉพาะตารางนี้
REVOKE SELECT ON user_sessions FROM hchit_km_readonly;
