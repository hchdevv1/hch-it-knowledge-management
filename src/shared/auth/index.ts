// ประตูหน้าของ shared/auth
// ตอนนี้มีเฉพาะ session — authorize() และค่าคงที่ permission มาใน PR ถัดไป
export {
  createSession,
  deleteSession,
  deleteSessionsOfUser,
  findActiveSession,
} from "./session-store";
export type {
  SessionClient,
  SessionIdentity,
  SessionRecord,
} from "./session-store";
