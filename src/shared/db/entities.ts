// รายการ entity ทั้งหมดของระบบ — ที่เดียวที่ต้องแก้เมื่อเพิ่ม entity (P5-08)
//
// TypeORM ต้องรู้จัก entity ทุกตัวตั้งแต่ตอนเชื่อมต่อ จึงต้องรวมไว้ที่นี่
// นี่คือข้อยกเว้นเดียวของกฎ "shared ห้ามรู้จัก modules" (ตั้งไว้ใน eslint.config.mjs)
// และ import ได้เฉพาะ modules/*/entities/index.ts เท่านั้น
import { d1CoreEntities } from "@/modules/d1-core/entities";

export const allEntities = [...d1CoreEntities];
