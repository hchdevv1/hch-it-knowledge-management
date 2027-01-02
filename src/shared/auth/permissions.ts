// รายชื่อ permission ทั้ง 23 รายการ (Phase 2 §02 §2 — ตรงกับ seed ใน migration 01s)
// ใช้ค่าคงที่แทนการพิมพ์ข้อความเอง: พิมพ์ผิด TypeScript จะเตือนทันที
// test ใน tests/db/permissions.test.ts ตรวจว่ารายการนี้ตรงกับตาราง permissions ในฐานข้อมูล

export const PERMISSIONS = [
  // D1 ดูแลระบบ
  "admin.users",
  "admin.his_mapping",
  "admin.audit",
  "files.manage",
  // D2/D3 ความรู้
  "knowledge.read",
  "knowledge.write",
  "knowledge.review",
  "knowledge.publish",
  "knowledge.category.manage",
  "knowledge.import",
  // D5 สมรรถนะและแผนพัฒนา
  "competency.self",
  "competency.assess",
  "competency.cycle.manage",
  "competency.framework.manage",
  "competency.report.view",
  "competency.skill.approve",
  "development.self",
  "development.review",
  // D4 การเรียน
  "learning.read",
  "learning.course.manage",
  "learning.quiz.manage",
  "learning.assignment.manage",
  "learning.quiz.review",
] as const;

// ชนิดข้อมูลที่รับได้เฉพาะ 23 ค่าข้างบน เช่น "admin.users"
export type Permission = (typeof PERMISSIONS)[number];

// Scope = ทำกับข้อมูลของใครได้ (Phase 2 §02 §1)
export type Scope = "SYSTEM" | "GROUP" | "DEPARTMENT" | "ASSIGNED" | "OWN";

// ความกว้างของ scope: มีหลาย Role ให้ permission เดียวกันคนละ scope → ใช้ตัวที่กว้างที่สุด
// GROUP และ DEPARTMENT กว้างเท่ากัน (สำรองไว้ ยังไม่ใช้ในรอบเปิดใช้)
export const SCOPE_BREADTH: Record<Scope, number> = {
  SYSTEM: 3,
  GROUP: 2,
  DEPARTMENT: 2,
  ASSIGNED: 1,
  OWN: 0,
};

// permission ที่ต้องมี users.competency_enabled = true ด้วย (Phase 2 §02 เครื่องหมาย *)
export const NEEDS_COMPETENCY_ENABLED: readonly Permission[] = [
  "competency.self",
  "development.self",
];
