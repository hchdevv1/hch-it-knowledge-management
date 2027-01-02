-- 01s D1 seed (Module 1) — Role 10 รายการ, Permission 23 รายการ, Role→Permission+scope ตาม Phase 2 §02 §3, กลุ่ม UNMAPPED
-- รันด้วย hchit_km_owner หลัง 01_d1_core
-- หมายเหตุ: ผู้ใช้ SUPER_ADMIN คนแรกไม่อยู่ใน seed นี้ สร้างด้วยสคริปต์ตอนติดตั้ง (Phase 4 §08)
SET search_path = hchit_km, public;

INSERT INTO roles (code, name, kind, is_assignable, description) VALUES
  ('HIS_READER',      'HIS Reader',          'SYSTEM',     false, 'ผู้ login ผ่าน HIS ที่ไม่มี Local User หรือ Local User ที่ INACTIVE — ระบบใช้ให้อัตโนมัติ'),
  ('READER',          'Reader',              'FUNCTIONAL', true,  'ผู้อ่านความรู้ ผู้เรียน และผู้ถูกประเมิน'),
  ('KN_EDITOR',       'Knowledge Editor',    'FUNCTIONAL', true,  'เขียนและแก้ Draft ของตน ส่งตรวจ'),
  ('KN_REVIEWER',     'Knowledge Reviewer',  'FUNCTIONAL', true,  'ตรวจ อนุมัติ หรือตีกลับบทความ'),
  ('KN_ADMIN',        'Knowledge Admin',     'FUNCTIONAL', true,  'เผยแพร่ เก็บเข้าคลัง จัดหมวด แท็ก ประเภท นำเข้าความรู้'),
  ('LEARNING_ADMIN',  'Learning Admin',      'FUNCTIONAL', true,  'จัดการหลักสูตร คลังข้อสอบ การมอบหมาย และตรวจข้ออัตนัย'),
  ('LEARNING_GRADER', 'Learning Grader',     'FUNCTIONAL', true,  'ตรวจข้ออัตนัย'),
  ('COMP_MANAGER',    'Competency Manager',  'FUNCTIONAL', true,  'ประเมินและทบทวน IDP ของผู้ที่ได้รับมอบหมาย'),
  ('COMP_ADMIN',      'Competency Admin',    'FUNCTIONAL', true,  'จัดการ Framework รอบประเมิน รายงาน และ Master Catalog'),
  ('SUPER_ADMIN',     'Super Admin',         'FUNCTIONAL', true,  'จัดการผู้ใช้ map HIS ดู audit และทะเบียนไฟล์ (ไม่มีสิทธิ์งานความรู้ การเรียน สมรรถนะ)');

INSERT INTO permissions (code, domain, description) VALUES
  ('admin.users',                 'D1', 'จัดการผู้ใช้ Role กลุ่ม หน่วยงาน และตัด session'),
  ('admin.his_mapping',           'D1', 'map HIS rolecode → กลุ่ม'),
  ('admin.audit',                 'D1', 'ดู audit log'),
  ('files.manage',                'D1', 'ดูทะเบียนไฟล์'),
  ('knowledge.read',              'D3', 'อ่านบทความที่เผยแพร่'),
  ('knowledge.write',             'D2', 'สร้าง/แก้ Draft ส่งตรวจ'),
  ('knowledge.review',            'D2', 'รับตรวจ อนุมัติ ตีกลับ'),
  ('knowledge.publish',           'D2', 'เผยแพร่ เก็บเข้าคลัง นำกลับ'),
  ('knowledge.category.manage',   'D3', 'หมวด แท็ก ประเภท สิทธิ์อ่านรายหมวด'),
  ('knowledge.import',            'D2', 'นำเข้าความรู้จากไฟล์'),
  ('competency.self',             'D5', 'ดูผลของตน ประเมินตนเอง บันทึกทักษะ เสนอหัวข้อ'),
  ('competency.assess',           'D5', 'ประเมินแบบ Manager ดูภาพรวมทีม'),
  ('competency.cycle.manage',     'D5', 'รอบประเมิน window การมอบหมาย'),
  ('competency.framework.manage', 'D5', 'Framework และเวอร์ชัน'),
  ('competency.report.view',      'D5', 'ดูผลประเมินของทุกคน'),
  ('competency.skill.approve',    'D5', 'อนุมัติคำขอหัวข้อทักษะ จัด Master Catalog'),
  ('development.self',            'D5', 'สร้างและบันทึก IDP ของตน'),
  ('development.review',          'D5', 'ทบทวน IDP'),
  ('learning.read',               'D4', 'ลงเรียน ทำบทเรียน ทำแบบทดสอบ'),
  ('learning.course.manage',      'D4', 'หลักสูตร เวอร์ชัน และรายงานการเรียน'),
  ('learning.quiz.manage',        'D4', 'คลังข้อสอบ ชุด Pre/Post'),
  ('learning.assignment.manage',  'D4', 'มอบหมายการเรียน'),
  ('learning.quiz.review',        'D4', 'ตรวจข้ออัตนัย');

-- ตาราง Role → Permission → scope (คัดจาก Phase 2 §02 §3 ทีละแถว)
CREATE TEMP TABLE seed_matrix (role_code text, permission_code text, scope_type text);
INSERT INTO seed_matrix VALUES
  ('SUPER_ADMIN',     'admin.users',                 'SYSTEM'),
  ('SUPER_ADMIN',     'admin.his_mapping',           'SYSTEM'),
  ('SUPER_ADMIN',     'admin.audit',                 'SYSTEM'),
  ('SUPER_ADMIN',     'files.manage',                'SYSTEM'),
  ('HIS_READER',      'knowledge.read',              'SYSTEM'),
  ('READER',          'knowledge.read',              'SYSTEM'),
  ('KN_EDITOR',       'knowledge.read',              'SYSTEM'),
  ('KN_REVIEWER',     'knowledge.read',              'SYSTEM'),
  ('KN_ADMIN',        'knowledge.read',              'SYSTEM'),
  ('KN_EDITOR',       'knowledge.write',             'OWN'),
  ('KN_ADMIN',        'knowledge.write',             'SYSTEM'),
  ('KN_REVIEWER',     'knowledge.review',            'SYSTEM'),
  ('KN_ADMIN',        'knowledge.review',            'SYSTEM'),
  ('KN_ADMIN',        'knowledge.publish',           'SYSTEM'),
  ('KN_ADMIN',        'knowledge.category.manage',   'SYSTEM'),
  ('KN_ADMIN',        'knowledge.import',            'SYSTEM'),
  ('READER',          'competency.self',             'OWN'),     -- ต้องมี users.competency_enabled = true ด้วย (ตรวจใน service)
  ('COMP_MANAGER',    'competency.assess',           'ASSIGNED'),
  ('COMP_ADMIN',      'competency.cycle.manage',     'SYSTEM'),
  ('COMP_ADMIN',      'competency.framework.manage', 'SYSTEM'),
  ('COMP_ADMIN',      'competency.report.view',      'SYSTEM'),
  ('COMP_ADMIN',      'competency.skill.approve',    'SYSTEM'),
  ('READER',          'development.self',            'OWN'),     -- ต้องมี users.competency_enabled = true ด้วย
  ('COMP_MANAGER',    'development.review',          'ASSIGNED'),-- [รอยืนยัน] Phase 2 §02
  ('READER',          'learning.read',               'OWN'),
  ('LEARNING_ADMIN',  'learning.course.manage',      'SYSTEM'),
  ('LEARNING_ADMIN',  'learning.quiz.manage',        'SYSTEM'),
  ('LEARNING_ADMIN',  'learning.assignment.manage',  'SYSTEM'),
  ('LEARNING_ADMIN',  'learning.quiz.review',        'SYSTEM'),
  ('LEARNING_GRADER', 'learning.quiz.review',        'SYSTEM');

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM seed_matrix m
JOIN roles r       ON r.code = m.role_code
JOIN permissions p ON p.code = m.permission_code;

INSERT INTO role_permission_scopes (role_permission_id, scope_type)
SELECT rp.id, m.scope_type
FROM seed_matrix m
JOIN roles r             ON r.code = m.role_code
JOIN permissions p       ON p.code = m.permission_code
JOIN role_permissions rp ON rp.role_id = r.id AND rp.permission_id = p.id;

DROP TABLE seed_matrix;

-- ตรวจว่าครบ: ถ้าจำนวนไม่ตรง ให้ล้มทั้ง migration (ป้องกันพิมพ์รหัสผิด)
DO $$
BEGIN
  IF (SELECT count(*) FROM roles) <> 10 THEN RAISE EXCEPTION 'seed: roles ต้องมี 10 รายการ'; END IF;
  IF (SELECT count(*) FROM permissions) <> 23 THEN RAISE EXCEPTION 'seed: permissions ต้องมี 23 รายการ'; END IF;
  IF (SELECT count(*) FROM role_permission_scopes) <> 30 THEN RAISE EXCEPTION 'seed: role_permission_scopes ต้องมี 30 แถว'; END IF;
END $$;

-- กลุ่มที่ระบบใช้เอง: ผู้ login ผ่าน HIS ที่ rolecode ยังไม่ถูก map (BR-D1-06)
-- กลุ่มอื่น (เช่น IT) รอข้อมูล Q-07 แล้วค่อยเพิ่มใน seed รอบถัดไป
INSERT INTO person_groups (code, name, description, is_system, sort_order) VALUES
  ('UNMAPPED', 'ยังไม่ระบุกลุ่ม', 'ผู้ใช้จาก HIS ที่ rolecode ยังไม่ถูก map เข้ากลุ่มใด', true, 9999);
