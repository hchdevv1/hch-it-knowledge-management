-- 01 D1 core (Module 1) — ผู้ใช้ Role Permission กลุ่ม หน่วยงาน และการ map HIS role
-- รันด้วย hchit_km_owner
SET search_path = hchit_km, public;

-- @table users | ผู้ใช้ในระบบ (Local User) ที่ Admin สร้าง; จับคู่กับ HIS ด้วย employee_code | BR-D1-01, BR-D1-05, BR-D1-07
CREATE TABLE users (
  id                    uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_code         text        NOT NULL,                -- รหัสพนักงาน = usercode ของ HIS; ไม่ซ้ำ แก้ไม่ได้หลังสร้าง
  his_username          text,                                -- ชื่อจาก HIS อัปเดตทุกครั้งที่ login; ว่างจนกว่าจะ login ครั้งแรก
  display_name_override text,                                -- ชื่อที่แสดงที่ Admin ตั้ง (ใช้แทน his_username)
  first_name            text,                                -- ชื่อ
  last_name             text,                                -- นามสกุล
  position_title        text,                                -- ตำแหน่ง
  bio                   text,                                -- แนะนำตัวสั้น ๆ ไม่เกิน 2,000 ตัวอักษร
  status                text        NOT NULL DEFAULT 'ACTIVE', -- ACTIVE | INACTIVE (INACTIVE = Role ไม่มีผล ใช้สิทธิ์ HIS_READER)
  competency_enabled    boolean     NOT NULL DEFAULT false,  -- อยู่ในระบบประเมินสมรรถนะหรือไม่ (ไม่ใช่ Role)
  deactivated_at        timestamptz,                         -- เวลาที่ปิดใช้งาน (มีค่าเมื่อ status = INACTIVE เท่านั้น)
  last_login_at         timestamptz,                         -- login สำเร็จครั้งล่าสุด
  created_by            uuid        REFERENCES users (id),   -- Admin ที่สร้าง
  created_at            timestamptz NOT NULL DEFAULT now(),  -- เวลาสร้าง
  updated_at            timestamptz NOT NULL DEFAULT now(),  -- เวลาแก้ล่าสุด
  CONSTRAINT ux_users_employee_code UNIQUE (employee_code),
  CONSTRAINT ck_users_employee_code CHECK (btrim(employee_code) <> ''),
  CONSTRAINT ck_users_status CHECK (status IN ('ACTIVE', 'INACTIVE')),
  CONSTRAINT ck_users_deactivated CHECK ((status = 'INACTIVE') = (deactivated_at IS NOT NULL)),
  CONSTRAINT ck_users_bio_len CHECK (bio IS NULL OR char_length(bio) <= 2000)
);
CREATE INDEX ix_users_status ON users (status);

-- employee_code แก้ไม่ได้หลังสร้าง (BR-D1-05)
CREATE FUNCTION users_employee_code_immutable() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.employee_code IS DISTINCT FROM OLD.employee_code THEN
    RAISE EXCEPTION 'users: employee_code แก้ไขไม่ได้' USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_users_employee_code_immutable BEFORE UPDATE OF employee_code ON users
  FOR EACH ROW EXECUTE FUNCTION users_employee_code_immutable();
CREATE TRIGGER trg_users_updated_at BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- @table roles | รายการ Role (มาจาก seed เท่านั้น แก้ผ่านหน้าจอไม่ได้) | FR-D1-07
CREATE TABLE roles (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  code          text        NOT NULL,                        -- รหัส เช่น KN_EDITOR
  name          text        NOT NULL,                        -- ชื่อที่แสดง
  kind          text        NOT NULL,                        -- SYSTEM (ระบบใช้เอง) | FUNCTIONAL (ตามหน้าที่งาน)
  description   text,                                        -- คำอธิบายหน้าที่
  is_assignable boolean     NOT NULL DEFAULT true,           -- false = มอบให้ผู้ใช้ไม่ได้ (HIS_READER ระบบใช้อัตโนมัติ)
  created_at    timestamptz NOT NULL DEFAULT now(),          -- เวลาสร้าง
  CONSTRAINT ux_roles_code UNIQUE (code),
  CONSTRAINT ck_roles_kind CHECK (kind IN ('SYSTEM', 'FUNCTIONAL'))
);

-- @table permissions | รายการ permission 23 รายการ (มาจาก seed เท่านั้น) | Phase 2 §02
CREATE TABLE permissions (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  code        text        NOT NULL,                          -- รหัส เช่น knowledge.publish
  domain      text        NOT NULL,                          -- Domain เจ้าของ: D1 | D2 | D3 | D4 | D5
  description text,                                          -- คำอธิบาย
  created_at  timestamptz NOT NULL DEFAULT now(),            -- เวลาสร้าง
  CONSTRAINT ux_permissions_code UNIQUE (code),
  CONSTRAINT ck_permissions_domain CHECK (domain IN ('D1', 'D2', 'D3', 'D4', 'D5'))
);

-- @table role_permissions | Role ไหนมี permission อะไร (seed เท่านั้น) | Phase 2 §02 §3
CREATE TABLE role_permissions (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  role_id       uuid        NOT NULL REFERENCES roles (id),       -- Role
  permission_id uuid        NOT NULL REFERENCES permissions (id), -- Permission
  created_at    timestamptz NOT NULL DEFAULT now(),               -- เวลาสร้าง
  CONSTRAINT ux_role_permissions UNIQUE (role_id, permission_id)
);

-- @table person_groups | กลุ่มบุคลากร (วิชาชีพ / กลุ่มงาน) ใช้กับสิทธิ์อ่านรายหมวดและเลือก Framework | FR-D1-09
CREATE TABLE person_groups (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  code        text        NOT NULL,                          -- รหัส เช่น IT-DEV
  name        text        NOT NULL,                          -- ชื่อ
  description text,                                          -- คำอธิบาย
  is_system   boolean     NOT NULL DEFAULT false,            -- true = ระบบใช้เอง ปิดใช้ไม่ได้ (UNMAPPED)
  sort_order  integer     NOT NULL DEFAULT 0,                -- ลำดับที่แสดง
  is_active   boolean     NOT NULL DEFAULT true,             -- false = ปิดใช้ (ไม่ลบ)
  created_at  timestamptz NOT NULL DEFAULT now(),            -- เวลาสร้าง
  updated_at  timestamptz NOT NULL DEFAULT now(),            -- เวลาแก้ล่าสุด
  CONSTRAINT ux_person_groups_code UNIQUE (code),
  CONSTRAINT ck_person_groups_code CHECK (btrim(code) <> ''),
  CONSTRAINT ck_person_groups_system_active CHECK (NOT is_system OR is_active)
);
CREATE TRIGGER trg_person_groups_updated_at BEFORE UPDATE ON person_groups
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- @table departments | หน่วยงานตามโครงสร้างโรงพยาบาล ใช้กับสิทธิ์อ่านรายหมวด | FR-D1-09
CREATE TABLE departments (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  code        text        NOT NULL,                          -- รหัสหน่วยงาน
  name        text        NOT NULL,                          -- ชื่อหน่วยงาน
  description text,                                          -- คำอธิบาย
  is_active   boolean     NOT NULL DEFAULT true,             -- false = ปิดใช้ (ไม่ลบ)
  created_at  timestamptz NOT NULL DEFAULT now(),            -- เวลาสร้าง
  updated_at  timestamptz NOT NULL DEFAULT now(),            -- เวลาแก้ล่าสุด
  CONSTRAINT ux_departments_code UNIQUE (code),
  CONSTRAINT ck_departments_code CHECK (btrim(code) <> '')
);
CREATE TRIGGER trg_departments_updated_at BEFORE UPDATE ON departments
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- @table role_permission_scopes | scope ของแต่ละคู่ Role–Permission (seed เท่านั้น) | Phase 2 §02 §1
CREATE TABLE role_permission_scopes (
  id                 uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  role_permission_id uuid        NOT NULL REFERENCES role_permissions (id), -- คู่ Role–Permission
  scope_type         text        NOT NULL,                     -- SYSTEM | GROUP | DEPARTMENT | ASSIGNED | OWN
  group_id           uuid        REFERENCES person_groups (id),-- ใช้เมื่อ scope_type = GROUP (สำรองไว้)
  department_id      uuid        REFERENCES departments (id),  -- ใช้เมื่อ scope_type = DEPARTMENT (สำรองไว้)
  created_at         timestamptz NOT NULL DEFAULT now(),       -- เวลาสร้าง
  CONSTRAINT ck_rps_scope_type CHECK (scope_type IN ('SYSTEM', 'GROUP', 'DEPARTMENT', 'ASSIGNED', 'OWN')),
  CONSTRAINT ck_rps_target CHECK (
    (scope_type = 'GROUP'      AND group_id IS NOT NULL AND department_id IS NULL) OR
    (scope_type = 'DEPARTMENT' AND department_id IS NOT NULL AND group_id IS NULL) OR
    (scope_type IN ('SYSTEM', 'ASSIGNED', 'OWN') AND group_id IS NULL AND department_id IS NULL))
);
-- คู่ Role–Permission หนึ่งคู่มี scope ชนิดเดียวกันซ้ำไม่ได้
CREATE UNIQUE INDEX ux_rps_scope ON role_permission_scopes (role_permission_id, scope_type,
  COALESCE(group_id, '00000000-0000-0000-0000-000000000000'::uuid),
  COALESCE(department_id, '00000000-0000-0000-0000-000000000000'::uuid));

-- @table user_roles | Role ที่ผู้ใช้ถือ; ถอน = ใส่ revoked_at (เก็บประวัติ) | FR-D1-05, BR-D1-04
CREATE TABLE user_roles (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid        NOT NULL REFERENCES users (id),    -- ผู้ใช้
  role_id     uuid        NOT NULL REFERENCES roles (id),    -- Role
  assigned_by uuid        REFERENCES users (id),             -- Admin ที่มอบ
  assigned_at timestamptz NOT NULL DEFAULT now(),            -- เวลาที่มอบ
  revoked_by  uuid        REFERENCES users (id),             -- Admin ที่ถอน
  revoked_at  timestamptz,                                   -- เวลาที่ถอน (ว่าง = ยังมีผล)
  CONSTRAINT ck_user_roles_revoked CHECK (revoked_at IS NULL OR revoked_at >= assigned_at),
  CONSTRAINT ck_user_roles_revoked_by CHECK ((revoked_at IS NULL) = (revoked_by IS NULL))
);
-- ผู้ใช้ถือ Role เดียวกันที่ยังมีผลได้ครั้งเดียว
CREATE UNIQUE INDEX ux_user_roles_active ON user_roles (user_id, role_id) WHERE revoked_at IS NULL;
CREATE INDEX ix_user_roles_role ON user_roles (role_id) WHERE revoked_at IS NULL;

-- @table user_groups | กลุ่มของ Local User: กลุ่มหลัก 1 กลุ่ม + กลุ่มเพิ่มเติม | BR-D1-07
CREATE TABLE user_groups (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid        NOT NULL REFERENCES users (id),         -- ผู้ใช้
  group_id    uuid        NOT NULL REFERENCES person_groups (id), -- กลุ่ม
  is_primary  boolean     NOT NULL DEFAULT false,                 -- true = กลุ่มหลัก
  assigned_by uuid        REFERENCES users (id),                  -- Admin ที่กำหนด
  created_at  timestamptz NOT NULL DEFAULT now(),                 -- เวลาสร้าง
  CONSTRAINT ux_user_groups UNIQUE (user_id, group_id)
);
CREATE UNIQUE INDEX ux_user_groups_one_primary ON user_groups (user_id) WHERE is_primary;
CREATE INDEX ix_user_groups_group ON user_groups (group_id);

-- @table user_departments | หน่วยงานของ Local User: หน่วยงานหลัก 1 แห่ง + เพิ่มเติม | FR-D1-05
CREATE TABLE user_departments (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid        NOT NULL REFERENCES users (id),       -- ผู้ใช้
  department_id uuid        NOT NULL REFERENCES departments (id), -- หน่วยงาน
  is_primary    boolean     NOT NULL DEFAULT false,               -- true = หน่วยงานหลัก
  assigned_by   uuid        REFERENCES users (id),                -- Admin ที่กำหนด
  created_at    timestamptz NOT NULL DEFAULT now(),               -- เวลาสร้าง
  CONSTRAINT ux_user_departments UNIQUE (user_id, department_id)
);
CREATE UNIQUE INDEX ux_user_departments_one_primary ON user_departments (user_id) WHERE is_primary;
CREATE INDEX ix_user_departments_department ON user_departments (department_id);

-- @table his_group_mappings | map rolecode ของ HIS → กลุ่ม (ใช้กับผู้ที่ไม่มี Local User เท่านั้น); ไม่ลบ ใช้ปิดใช้ | BR-D1-06, FR-D1-08
CREATE TABLE his_group_mappings (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  his_role_code text        NOT NULL,                          -- rolecode จาก HIS (A-Z 0-9 _ . - ตัวพิมพ์ใหญ่)
  group_id      uuid        NOT NULL REFERENCES person_groups (id), -- กลุ่มที่ได้
  is_active     boolean     NOT NULL DEFAULT true,             -- false = ปิดใช้ → ผู้ใช้ rolecode นี้เป็น UNMAPPED ทันที
  created_by    uuid        REFERENCES users (id),             -- Admin ที่สร้าง
  updated_by    uuid        REFERENCES users (id),             -- Admin ที่แก้ล่าสุด
  created_at    timestamptz NOT NULL DEFAULT now(),            -- เวลาสร้าง
  updated_at    timestamptz NOT NULL DEFAULT now(),            -- เวลาแก้ล่าสุด
  CONSTRAINT ux_his_group_mappings_code UNIQUE (his_role_code),
  CONSTRAINT ck_his_group_mappings_code CHECK (his_role_code ~ '^[A-Z0-9_.-]+$')
);
CREATE TRIGGER trg_his_group_mappings_updated_at BEFORE UPDATE ON his_group_mappings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- @table his_role_sightings | rolecode ที่พบตอน login (ใช้แสดงรายการที่ยังไม่ map) | FR-D1-08
CREATE TABLE his_role_sightings (
  his_role_code text        PRIMARY KEY,                       -- rolecode จาก HIS
  first_seen_at timestamptz NOT NULL DEFAULT now(),            -- พบครั้งแรก
  last_seen_at  timestamptz NOT NULL DEFAULT now(),            -- พบล่าสุด
  seen_count    integer     NOT NULL DEFAULT 1,                -- จำนวนครั้งที่พบ
  CONSTRAINT ck_his_role_sightings_code CHECK (his_role_code ~ '^[A-Z0-9_.-]+$'),
  CONSTRAINT ck_his_role_sightings_count CHECK (seen_count >= 1)
);

-- สิทธิ์ของแอป (Phase 4 §01 §6.1)
GRANT SELECT                         ON roles, permissions, role_permissions, role_permission_scopes TO hchit_km_app;
GRANT SELECT, INSERT, UPDATE         ON users, user_roles, person_groups, departments, his_group_mappings, his_role_sightings TO hchit_km_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON user_groups, user_departments TO hchit_km_app;
