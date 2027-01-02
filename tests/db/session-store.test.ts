import { afterAll, describe, expect, it } from "vitest";
import type { EntityManager } from "typeorm";
import {
  createSession,
  deleteSession,
  deleteSessionsOfUser,
  findActiveSession,
  type SessionIdentity,
} from "@/shared/auth";
import { getDataSource } from "@/shared/db";
import { insideRollback } from "./inside-rollback";

// session store กับฐานข้อมูลจริง — ROLLBACK ทุก test
// ใน transaction เดียว now() ของ PostgreSQL คงที่ จึงจำลอง "เวลาผ่านไป" ด้วยการแก้เวลาในแถวแทน
// ค่า env ที่ใช้: SESSION_IDLE_MINUTES = 60, SESSION_ABSOLUTE_HOURS = 8 (ค่าเริ่มต้น)

afterAll(async () => {
  const dataSource = await getDataSource();
  await dataSource.destroy();
});

const hisOnlyUser: SessionIdentity = {
  userId: null,
  hisUsercode: "0000001",
  hisUsername: "นาย ทดสอบ ระบบ",
  hisRolecode: "NURSE",
  hisLocation: "หอผู้ป่วยทดสอบ",
};
const client = { ip: "10.0.0.5", userAgent: "test-agent" };

// จำนวนนาทีจาก now() ถึง expires_at ของ session
async function minutesUntilExpiry(manager: EntityManager, sessionId: string) {
  const [row] = await manager.query(
    `SELECT round(extract(epoch FROM expires_at - now()) / 60)::int AS minutes
       FROM user_sessions WHERE id = $1`,
    [sessionId],
  );
  return row.minutes;
}

describe("session store", () => {
  it("สร้างแล้วหาเจอด้วย token และฐานข้อมูลไม่มี token ตัวจริง", async () => {
    const result = await insideRollback(async (manager) => {
      const { token, sessionId } = await createSession(
        manager,
        hisOnlyUser,
        client,
      );
      const found = await findActiveSession(manager, token);
      // ค้นหา token ตัวจริงทุกคอลัมน์ข้อความ — ต้องไม่เจอ
      const [leak] = await manager.query(
        `SELECT count(*)::int AS count FROM user_sessions
          WHERE encode(token_hash, 'escape') LIKE '%' || $1 || '%'`,
        [token],
      );
      return {
        sessionId,
        found,
        leakCount: leak.count,
        minutes: await minutesUntilExpiry(manager, sessionId),
      };
    });

    expect(result.found).toMatchObject({
      sessionId: result.sessionId,
      userId: null,
      hisUsercode: "0000001",
      hisRolecode: "NURSE",
    });
    expect(result.leakCount).toBe(0);
    expect(result.minutes).toBe(60); // หมดอายุเมื่อไม่ใช้งาน 60 นาที
  });

  it("token ที่ไม่มีอยู่ → null", async () => {
    const found = await insideRollback((manager) =>
      findActiveSession(manager, "not-a-real-token"),
    );
    expect(found).toBeNull();
  });

  it("ไม่ใช้งานเกิน 60 นาที → null", async () => {
    const found = await insideRollback(async (manager) => {
      const { token, sessionId } = await createSession(
        manager,
        hisOnlyUser,
        client,
      );
      await manager.query(
        `UPDATE user_sessions
            SET created_at = now() - interval '2 hours',
                last_seen_at = now() - interval '61 minutes',
                expires_at = now() - interval '1 minute'
          WHERE id = $1`,
        [sessionId],
      );
      return findActiveSession(manager, token);
    });
    expect(found).toBeNull();
  });

  it("ครบ 8 ชั่วโมงนับจาก login → null แม้ยังใช้งานอยู่", async () => {
    const found = await insideRollback(async (manager) => {
      const { token, sessionId } = await createSession(
        manager,
        hisOnlyUser,
        client,
      );
      await manager.query(
        `UPDATE user_sessions
            SET created_at = now() - interval '8 hours 1 minute',
                expires_at = now() + interval '30 minutes'
          WHERE id = $1`,
        [sessionId],
      );
      return findActiveSession(manager, token);
    });
    expect(found).toBeNull();
  });

  it("ใช้งานอยู่ → เลื่อนหมดอายุออกไปอีก 60 นาที", async () => {
    const minutes = await insideRollback(async (manager) => {
      const { token, sessionId } = await createSession(
        manager,
        hisOnlyUser,
        client,
      );
      // ใช้งานล่าสุด 5 นาทีก่อน เหลืออีก 10 นาทีจะหมดอายุ
      await manager.query(
        `UPDATE user_sessions
            SET created_at = now() - interval '1 hour',
                last_seen_at = now() - interval '5 minutes',
                expires_at = now() + interval '10 minutes'
          WHERE id = $1`,
        [sessionId],
      );
      await findActiveSession(manager, token);
      return minutesUntilExpiry(manager, sessionId);
    });
    expect(minutes).toBe(60);
  });

  it("เลื่อนออกได้ไม่เกินเวลาครบ 8 ชั่วโมง", async () => {
    const minutes = await insideRollback(async (manager) => {
      const { token, sessionId } = await createSession(
        manager,
        hisOnlyUser,
        client,
      );
      // login มาแล้ว 7 ชั่วโมง 40 นาที → เหลือ 20 นาทีก่อนครบ 8 ชั่วโมง
      await manager.query(
        `UPDATE user_sessions
            SET created_at = now() - interval '7 hours 40 minutes',
                last_seen_at = now() - interval '5 minutes',
                expires_at = now() + interval '10 minutes'
          WHERE id = $1`,
        [sessionId],
      );
      await findActiveSession(manager, token);
      return minutesUntilExpiry(manager, sessionId);
    });
    expect(minutes).toBe(20);
  });

  it("deleteSession (logout) → หาไม่เจออีก", async () => {
    const found = await insideRollback(async (manager) => {
      const { token } = await createSession(manager, hisOnlyUser, client);
      await deleteSession(manager, token);
      return findActiveSession(manager, token);
    });
    expect(found).toBeNull();
  });

  it("deleteSessionsOfUser → ลบทุก session ของผู้ใช้คนนั้น", async () => {
    const result = await insideRollback(async (manager) => {
      const [user] = await manager.query(
        "INSERT INTO users (employee_code) VALUES ('0000002') RETURNING id",
      );
      const identity = { ...hisOnlyUser, userId: user.id, hisUsercode: null };
      const first = await createSession(manager, identity, client);
      await createSession(manager, identity, client);
      const other = await createSession(manager, hisOnlyUser, client);

      const deleted = await deleteSessionsOfUser(manager, user.id);
      return {
        deleted,
        firstFound: await findActiveSession(manager, first.token),
        otherFound: await findActiveSession(manager, other.token),
      };
    });
    expect(result.deleted).toBe(2);
    expect(result.firstFound).toBeNull();
    expect(result.otherFound).not.toBeNull(); // session ของคนอื่นไม่โดนลบ
  });
});
