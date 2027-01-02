import type { EntityManager } from "typeorm";
import { getEnv } from "@/shared/config/env";
import { generateSessionToken, hashSessionToken } from "./session-token";

// เก็บ/อ่าน/ลบ session ในตาราง user_sessions (P0-03: session อยู่ในฐานข้อมูล)
//
// อายุ session (P0-10, BR-D1-09) มี 2 เงื่อนไข หมดอย่างใดอย่างหนึ่ง = หมดอายุ
//   1) ไม่ใช้งานเกิน SESSION_IDLE_MINUTES (60 นาที) — เก็บใน expires_at และเลื่อนออกทุกครั้งที่ใช้งาน
//   2) ครบ SESSION_ABSOLUTE_HOURS (8 ชั่วโมง) นับจาก login — คิดจาก created_at เลื่อนไม่ได้
//
// คำนวณเวลาด้วย now() ของฐานข้อมูลทั้งหมด (ไม่ใช้นาฬิกาของเครื่องแอป)
// เพราะแอปมี 2 instance ถ้านาฬิกาสองเครื่องไม่ตรงกัน ผลจะไม่เหมือนกัน

// ผู้ที่ login: Local User (userId) หรือผู้ใช้ HIS ที่ไม่มี Local User (hisUsercode)
export interface SessionIdentity {
  userId: string | null;
  hisUsercode: string | null;
  hisUsername: string | null;
  hisRolecode: string | null;
  hisLocation: string | null;
}

// ข้อมูลของ browser ตอน login (ใช้ตรวจสอบย้อนหลัง)
export interface SessionClient {
  ip: string | null;
  userAgent: string | null;
}

export interface SessionRecord extends SessionIdentity {
  sessionId: string;
  createdAt: Date;
  expiresAt: Date;
}

// สร้าง session ใหม่ → คืน token ตัวจริงเพื่อใส่ใน cookie (ฐานข้อมูลไม่มี token นี้)
export async function createSession(
  manager: EntityManager,
  identity: SessionIdentity,
  client: SessionClient,
): Promise<{ token: string; sessionId: string }> {
  const env = getEnv();
  const token = generateSessionToken();

  // expires_at = เวลาที่ใกล้กว่าระหว่าง "อีก 60 นาที" กับ "ครบ 8 ชั่วโมง"
  const [row] = await manager.query(
    `INSERT INTO user_sessions
       (token_hash, user_id, his_usercode, his_username, his_rolecode, his_location, ip, user_agent, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8,
             LEAST(now() + make_interval(mins => $9), now() + make_interval(hours => $10)))
     RETURNING id`,
    [
      hashSessionToken(token, env.SESSION_TOKEN_PEPPER),
      identity.userId,
      identity.hisUsercode,
      identity.hisUsername,
      identity.hisRolecode,
      identity.hisLocation,
      client.ip,
      client.userAgent,
      env.SESSION_IDLE_MINUTES,
      env.SESSION_ABSOLUTE_HOURS,
    ],
  );
  return { token, sessionId: row.id };
}

// หา session ที่ยังไม่หมดอายุจาก token ใน cookie → ไม่เจอ/หมดอายุ = null
// เจอแล้วเลื่อนเวลาหมดอายุออกไป (ใช้งานอยู่) แต่ไม่เกินนาทีละครั้ง เพื่อลดการเขียนฐานข้อมูล
export async function findActiveSession(
  manager: EntityManager,
  token: string,
): Promise<SessionRecord | null> {
  const env = getEnv();
  const tokenHash = hashSessionToken(token, env.SESSION_TOKEN_PEPPER);

  const [row] = await manager.query(
    `SELECT id, user_id, his_usercode, his_username, his_rolecode, his_location,
            created_at, expires_at, last_seen_at < now() - interval '1 minute' AS should_touch
       FROM user_sessions
      WHERE token_hash = $1
        AND expires_at > now()
        AND created_at + make_interval(hours => $2) > now()`,
    [tokenHash, env.SESSION_ABSOLUTE_HOURS],
  );
  if (row === undefined) {
    return null;
  }

  let expiresAt: Date = row.expires_at;
  if (row.should_touch) {
    // เลื่อนออกอีก 60 นาที แต่ห้ามเกินเวลาครบ 8 ชั่วโมงนับจาก login
    // UPDATE/DELETE ผ่าน manager.query คืน [แถวที่ RETURNING, จำนวนแถว] (ต่างจาก SELECT/INSERT ที่คืนแถวตรง ๆ)
    const [touchedRows] = await manager.query(
      `UPDATE user_sessions
          SET last_seen_at = now(),
              expires_at = LEAST(now() + make_interval(mins => $2),
                                 created_at + make_interval(hours => $3))
        WHERE id = $1
        RETURNING expires_at`,
      [row.id, env.SESSION_IDLE_MINUTES, env.SESSION_ABSOLUTE_HOURS],
    );
    expiresAt = touchedRows[0].expires_at;
  }

  return {
    sessionId: row.id,
    userId: row.user_id,
    hisUsercode: row.his_usercode,
    hisUsername: row.his_username,
    hisRolecode: row.his_rolecode,
    hisLocation: row.his_location,
    createdAt: row.created_at,
    expiresAt,
  };
}

// logout: ลบ session ของ token นี้ (ไม่มีอยู่แล้วก็ไม่เป็นไร)
export async function deleteSession(
  manager: EntityManager,
  token: string,
): Promise<void> {
  const env = getEnv();
  await manager.query("DELETE FROM user_sessions WHERE token_hash = $1", [
    hashSessionToken(token, env.SESSION_TOKEN_PEPPER),
  ]);
}

// Admin ตัด session ทั้งหมดของผู้ใช้ (เช่น ตอนปิดผู้ใช้) → คืนจำนวนที่ลบ
export async function deleteSessionsOfUser(
  manager: EntityManager,
  userId: string,
): Promise<number> {
  // DELETE ผ่าน manager.query คืน [แถว, จำนวนแถว] — ใช้แค่จำนวน
  const [, deletedCount] = await manager.query(
    "DELETE FROM user_sessions WHERE user_id = $1",
    [userId],
  );
  return deletedCount;
}
