import { afterAll, describe, expect, it } from "vitest";
import type { EntityManager } from "typeorm";
import { findActiveSession } from "@/shared/auth";
import { getDataSource } from "@/shared/db";
import type { HisClient, HisLoginResult } from "@/shared/his";
import { insideRollback } from "../../../../tests/db/inside-rollback";
import {
  login,
  LOGIN_RULES,
  type LoginClient,
  type RunInTransaction,
} from "../services/login.service";

// integration test: login service + PostgreSQL จริง — ROLLBACK ทุก test
//
// ใช้ "HIS ปลอม" (fakeHis) ที่เรากำหนดคำตอบเองได้ทุกกรณี
// ไม่เรียก HIS จริง เพราะต้องทดสอบกรณีรหัสผิดซ้ำ ๆ ซึ่งจะทำให้บัญชีทดสอบของ HIS ถูกล็อก
// การเรียก HIS จริงทดสอบแยกใน tests/his/ และ E2E (P5-01)
// ข้อมูลทดสอบเป็นข้อมูลสมมติ

afterAll(async () => {
  const dataSource = await getDataSource();
  await dataSource.destroy();
});

const PASSWORD = "not-a-real-password-123";

const browser: LoginClient = {
  ipAddress: "10.0.0.5",
  userAgent: "test-agent",
  requestId: "req-login",
};

// HIS ปลอม: ตอบตามที่กำหนด และจำว่าถูกเรียกกี่ครั้ง
function fakeHis(answer: HisLoginResult) {
  const calls: string[] = [];
  const client: HisClient = {
    async login(usercode) {
      calls.push(usercode);
      return answer;
    },
  };
  return { client, calls };
}

const hisAccepts = (usercode: string): HisLoginResult => ({
  ok: true,
  identity: {
    usercode,
    username: "นาย ทดสอบ ระบบ",
    rolecode: "nurse",
    location: "หอผู้ป่วยทดสอบ",
  },
});

// ทุก transaction ของ service ใช้ transaction เดียวกันของ test (ที่จะ ROLLBACK)
function sameTransaction(manager: EntityManager): RunInTransaction {
  return (work) => work(manager);
}

async function loginAudits(manager: EntityManager) {
  return manager.query(
    `SELECT result, actor_employee_code, metadata, old_values, new_values
       FROM audit_logs WHERE action = 'auth.login' ORDER BY id`,
  );
}

async function countAttempts(manager: EntityManager) {
  const [row] = await manager.query(
    "SELECT count(*)::int AS count FROM login_attempts",
  );
  return row.count;
}

describe("login — สำเร็จ", () => {
  it("ผู้ใช้ HIS ที่ไม่มี Local User: ได้ session + จด rolecode + audit SUCCESS", async () => {
    const result = await insideRollback(async (manager) => {
      const his = fakeHis(hisAccepts("0000001"));
      const outcome = await login(
        sameTransaction(manager),
        his.client,
        { employeeCode: " 0000001 ", password: PASSWORD },
        browser,
      );
      if (!outcome.ok) throw new Error("ควร login ผ่าน");

      const session = await findActiveSession(manager, outcome.data.token);
      const [sighting] = await manager.query(
        "SELECT his_role_code, seen_count FROM his_role_sightings",
      );
      return {
        hisCalls: his.calls,
        session,
        sighting,
        audits: await loginAudits(manager),
      };
    });

    expect(result.hisCalls).toEqual(["0000001"]); // ตัดช่องว่างก่อนส่ง
    expect(result.session).toMatchObject({
      userId: null,
      hisUsercode: "0000001",
      hisRolecode: "NURSE", // ปรับเป็นตัวพิมพ์ใหญ่
      hisLocation: "หอผู้ป่วยทดสอบ",
    });
    expect(result.sighting).toEqual({ his_role_code: "NURSE", seen_count: 1 });
    expect(result.audits).toHaveLength(1);
    expect(result.audits[0]).toMatchObject({
      result: "SUCCESS",
      actor_employee_code: "0000001",
      metadata: { hasLocalUser: false, userStatus: null },
    });
  });

  it("Local User: session ผูกกับ user + อัปเดตชื่อจาก HIS และเวลา login ล่าสุด", async () => {
    const result = await insideRollback(async (manager) => {
      const [user] = await manager.query(
        "INSERT INTO users (employee_code) VALUES ('0000002') RETURNING id",
      );
      const outcome = await login(
        sameTransaction(manager),
        fakeHis(hisAccepts("0000002")).client,
        { employeeCode: "0000002", password: PASSWORD },
        browser,
      );
      if (!outcome.ok) throw new Error("ควร login ผ่าน");

      const session = await findActiveSession(manager, outcome.data.token);
      const [saved] = await manager.query(
        "SELECT his_username, last_login_at IS NOT NULL AS has_login FROM users WHERE id = $1",
        [user.id],
      );
      return { userId: user.id, session, saved };
    });

    expect(result.session?.userId).toBe(result.userId);
    expect(result.saved).toEqual({
      his_username: "นาย ทดสอบ ระบบ",
      has_login: true,
    });
  });

  it("login สำเร็จ → ล้างตัวนับความล้มเหลวของรหัสนั้น", async () => {
    const remaining = await insideRollback(async (manager) => {
      await manager.query(
        "INSERT INTO login_attempts (employee_code, ip_address) VALUES ('0000001', '10.0.0.9'), ('0000001', '10.0.0.9')",
      );
      await login(
        sameTransaction(manager),
        fakeHis(hisAccepts("0000001")).client,
        { employeeCode: "0000001", password: PASSWORD },
        browser,
      );
      return countAttempts(manager);
    });
    expect(remaining).toBe(0);
  });
});

describe("login — ล้มเหลว", () => {
  it("HIS ปฏิเสธ (รหัสผิด): RULE LOGIN_FAILED + นับ 1 ครั้ง + audit FAILURE", async () => {
    const result = await insideRollback(async (manager) => {
      const outcome = await login(
        sameTransaction(manager),
        fakeHis({ ok: false, reason: "REJECTED" }).client,
        { employeeCode: "0000001", password: PASSWORD },
        browser,
      );
      return {
        outcome,
        attempts: await countAttempts(manager),
        audits: await loginAudits(manager),
      };
    });

    expect(result.outcome).toMatchObject({
      ok: false,
      error: { type: "RULE", code: LOGIN_RULES.LOGIN_FAILED },
    });
    expect(result.attempts).toBe(1);
    expect(result.audits[0]).toMatchObject({
      result: "FAILURE",
      metadata: { reason: "REJECTED" },
    });
  });

  it("HIS ล่ม / หมดเวลา: ข้อความเดียวกับรหัสผิด (BR-D1-02) แต่ไม่นับเป็นความล้มเหลว", async () => {
    const result = await insideRollback(async (manager) => {
      const rejected = await login(
        sameTransaction(manager),
        fakeHis({ ok: false, reason: "REJECTED" }).client,
        { employeeCode: "0000001", password: PASSWORD },
        browser,
      );
      const attemptsAfterRejected = await countAttempts(manager);
      const timedOut = await login(
        sameTransaction(manager),
        fakeHis({ ok: false, reason: "TIMEOUT" }).client,
        { employeeCode: "0000001", password: PASSWORD },
        browser,
      );
      return {
        rejected,
        timedOut,
        attemptsAfterRejected,
        attemptsAfterTimeout: await countAttempts(manager),
      };
    });

    expect(result.timedOut).toEqual(result.rejected); // ผู้ใช้เห็นเหมือนกันทุกอย่าง
    expect(result.attemptsAfterTimeout).toBe(result.attemptsAfterRejected);
  });

  it("ค่าในช่องรหัสไม่ตรงรูปแบบ (อาจเป็นรหัสผ่านที่พิมพ์ผิดช่อง) → ไม่เก็บค่า นับต่อ IP", async () => {
    const saved = await insideRollback(async (manager) => {
      await login(
        sameTransaction(manager),
        fakeHis({ ok: false, reason: "REJECTED" }).client,
        { employeeCode: "my secret pass", password: PASSWORD },
        browser,
      );
      return manager.query(
        "SELECT employee_code, host(ip_address) AS ip FROM login_attempts",
      );
    });
    expect(saved).toEqual([{ employee_code: null, ip: "10.0.0.5" }]);
  });

  it("ไม่มีรหัสผ่านอยู่ใน audit เลย (BR-D1-03)", async () => {
    const auditText = await insideRollback(async (manager) => {
      await login(
        sameTransaction(manager),
        fakeHis({ ok: false, reason: "REJECTED" }).client,
        { employeeCode: "0000001", password: PASSWORD },
        browser,
      );
      await login(
        sameTransaction(manager),
        fakeHis(hisAccepts("0000001")).client,
        { employeeCode: "0000001", password: PASSWORD },
        browser,
      );
      const [row] = await manager.query(
        "SELECT string_agg(audit_logs::text, ' ') AS text FROM audit_logs",
      );
      return row.text as string;
    });
    expect(auditText).not.toContain(PASSWORD);
  });
});

describe("login — ล้มเหลวบ่อยเกินไป (NFR-SEC-05)", () => {
  it("รหัสเดียวกันผิด 5 ครั้งใน 15 นาที → ครั้งที่ 6 ปฏิเสธโดยไม่ถาม HIS + audit DENIED", async () => {
    const result = await insideRollback(async (manager) => {
      const wrong = fakeHis({ ok: false, reason: "REJECTED" });
      for (let attempt = 1; attempt <= 5; attempt++) {
        // IP ต่างกันทุกครั้ง เพื่อให้นับต่อรหัสอย่างเดียว
        await login(
          sameTransaction(manager),
          wrong.client,
          { employeeCode: "0000001", password: PASSWORD },
          { ...browser, ipAddress: `10.0.1.${attempt}` },
        );
      }
      const correct = fakeHis(hisAccepts("0000001"));
      const sixth = await login(
        sameTransaction(manager),
        correct.client,
        { employeeCode: "0000001", password: PASSWORD },
        { ...browser, ipAddress: "10.0.2.1" },
      );
      const audits = await loginAudits(manager);
      return {
        sixth,
        correctHisCalls: correct.calls.length,
        lastAudit: audits.at(-1),
      };
    });

    expect(result.sixth).toMatchObject({
      ok: false,
      error: { type: "RULE", code: LOGIN_RULES.LOGIN_THROTTLED },
    });
    expect(result.correctHisCalls).toBe(0); // ไม่ส่งรหัสผ่านไป HIS เลย
    expect(result.lastAudit).toMatchObject({
      result: "DENIED",
      metadata: { reason: LOGIN_RULES.LOGIN_THROTTLED },
    });
  });

  it("IP เดียวกันผิด 5 ครั้ง (คนละรหัส) → IP นั้นถูกปฏิเสธ", async () => {
    const sixth = await insideRollback(async (manager) => {
      const wrong = fakeHis({ ok: false, reason: "REJECTED" });
      for (let attempt = 1; attempt <= 5; attempt++) {
        await login(
          sameTransaction(manager),
          wrong.client,
          { employeeCode: `000010${attempt}`, password: PASSWORD },
          browser,
        );
      }
      return login(
        sameTransaction(manager),
        fakeHis(hisAccepts("0000200")).client,
        { employeeCode: "0000200", password: PASSWORD },
        browser,
      );
    });
    expect(sixth).toMatchObject({
      ok: false,
      error: { code: LOGIN_RULES.LOGIN_THROTTLED },
    });
  });
});
