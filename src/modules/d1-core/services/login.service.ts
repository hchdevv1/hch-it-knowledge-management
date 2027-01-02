import type { EntityManager } from "typeorm";
import { writeAudit, type AuditEntry } from "@/shared/audit";
import { createSession } from "@/shared/auth";
import type { HisClient, HisFailureReason, HisIdentity } from "@/shared/his";
import { failure, success, type Result } from "@/shared/lib/result";
import { recordRoleSighting } from "../repositories/his-role-sighting.repository";
import {
  clearFailuresOfCode,
  countRecentFailuresByCode,
  countRecentFailuresByIp,
  recordFailedAttempt,
} from "../repositories/login-attempt.repository";
import {
  findUserByEmployeeCode,
  recordSuccessfulLogin,
} from "../repositories/user.repository";

// Login ผ่าน HIS (FR-D1-01, BR-D1-01…03, Phase 1 §04 หัวข้อ 10, Phase 4 07 §6)
//
// ขั้นตอน:
//   1) ตรวจว่าล้มเหลวบ่อยเกินไปไหม (ผิด 5 ครั้งใน 15 นาที ต่อรหัสหรือต่อ IP) → ถ้าใช่ ปฏิเสธโดยไม่เรียก HIS
//   2) ถาม HIS — ทำ "นอก" transaction เพราะอาจรอถึง 8 วินาที ไม่ควรถือ connection ของฐานข้อมูลค้างไว้
//   3) บันทึกผล: ล้มเหลว → นับ + audit · สำเร็จ → ล้างตัวนับ + สร้าง session + audit
//
// ผู้ใช้เห็นข้อความล้มเหลวเดียวกันทุกกรณี (BR-D1-02) — เหตุผลจริงอยู่ใน audit เท่านั้น
// ห้ามบันทึกรหัสผ่านที่ใดเลย (BR-D1-03)

export const LOGIN_RULES = {
  LOGIN_FAILED: "LOGIN_FAILED",
  LOGIN_THROTTLED: "LOGIN_THROTTLED",
} as const;

const MAX_FAILURES = 5;
const FAILURE_WINDOW_MINUTES = 15;

// รูปแบบรหัสพนักงานที่นับต่อรหัสได้ (Phase 4 07 §6: ผู้ใช้มักพิมพ์รหัสผ่านผิดช่อง
// ถ้าค่าไม่ตรงรูปแบบ ให้ถือว่าอาจเป็นรหัสผ่าน ไม่เก็บ และนับต่อ IP อย่างเดียว)
// [รอยืนยัน — Q-07] รูปแบบรหัสพนักงานจริงของโรงพยาบาล
const EMPLOYEE_CODE_PATTERN = /^[A-Za-z0-9._-]{1,30}$/;

// rolecode ที่เก็บใน his_role_sightings ได้ (ตรงกับ CHECK ในฐานข้อมูล)
const ROLE_CODE_PATTERN = /^[A-Z0-9_.-]+$/;

// HIS ล้มเหลวแบบไหนบ้างที่นับเป็น "ลองรหัสผิด"
// HIS ล่ม / ช้า / ตอบแปลก ไม่นับ — ไม่อย่างนั้น HIS ล่มครั้งเดียวผู้ใช้ทั้งโรงพยาบาลจะโดนล็อก
const COUNTED_FAILURES: readonly HisFailureReason[] = [
  "REJECTED",
  "USERCODE_MISMATCH",
];

// ให้ผู้เรียกกำหนดว่า "รันงานใน transaction" อย่างไร
// action ส่ง withTransaction (COMMIT จริง) · test ส่งตัวที่ใช้ transaction ที่ ROLLBACK
export type RunInTransaction = <T>(
  work: (manager: EntityManager) => Promise<T>,
) => Promise<T>;

export interface LoginInput {
  employeeCode: string;
  password: string;
}

export interface LoginClient {
  ipAddress: string | null; // อ่านจาก header ของ Nginx เท่านั้น (ห้ามเชื่อค่าจาก client)
  userAgent: string | null;
  requestId: string;
}

export interface LoginSuccess {
  token: string; // ใส่ใน cookie — ฐานข้อมูลไม่มี token ตัวจริง
  sessionId: string;
}

export async function login(
  runInTransaction: RunInTransaction,
  hisClient: HisClient,
  input: LoginInput,
  client: LoginClient,
): Promise<Result<LoginSuccess>> {
  const typedCode = input.employeeCode.trim();
  // ค่าที่ใช้นับ: ตัวพิมพ์เล็ก ไม่เกิน 100 ตัว; ไม่ตรงรูปแบบ = null (นับต่อ IP อย่างเดียว)
  const countedCode = EMPLOYEE_CODE_PATTERN.test(typedCode)
    ? typedCode.toLowerCase().slice(0, 100)
    : null;

  // ---- 1) ล้มเหลวบ่อยเกินไป? ----
  const throttled = await runInTransaction(async (manager) => {
    const byCode = await countRecentFailuresByCode(
      manager,
      countedCode,
      FAILURE_WINDOW_MINUTES,
    );
    const byIp = await countRecentFailuresByIp(
      manager,
      client.ipAddress,
      FAILURE_WINDOW_MINUTES,
    );
    if (byCode < MAX_FAILURES && byIp < MAX_FAILURES) {
      return false;
    }
    await writeAudit(manager, {
      ...loginAudit(client, countedCode),
      result: "DENIED",
      metadata: { reason: LOGIN_RULES.LOGIN_THROTTLED },
    });
    return true;
  });
  if (throttled) {
    return failure({
      type: "RULE",
      code: LOGIN_RULES.LOGIN_THROTTLED,
      message: "เข้าสู่ระบบไม่สำเร็จหลายครั้ง กรุณาลองใหม่อีกครั้งภายหลัง",
    });
  }

  // ---- 2) ถาม HIS (นอก transaction) ----
  const hisResult = await hisClient.login(typedCode, input.password);

  // ---- 3ก) ล้มเหลว ----
  if (!hisResult.ok) {
    await runInTransaction(async (manager) => {
      if (COUNTED_FAILURES.includes(hisResult.reason)) {
        await recordFailedAttempt(manager, countedCode, client.ipAddress);
      }
      await writeAudit(manager, {
        ...loginAudit(client, countedCode),
        result: "FAILURE",
        metadata: { reason: hisResult.reason },
      });
    });
    return failure({
      type: "RULE",
      code: LOGIN_RULES.LOGIN_FAILED,
      message: "เข้าสู่ระบบไม่สำเร็จ กรุณาตรวจสอบรหัสพนักงานและรหัสผ่าน แล้วลองใหม่",
    });
  }

  // ---- 3ข) สำเร็จ ----
  const session = await runInTransaction((manager) =>
    startSession(manager, hisResult.identity, client),
  );
  return success(session);
}

// สร้าง session ของคนที่ HIS ยืนยันแล้ว + บันทึกสิ่งที่เกี่ยวข้อง (ทั้งหมดใน transaction เดียว)
async function startSession(
  manager: EntityManager,
  identity: HisIdentity,
  client: LoginClient,
): Promise<LoginSuccess> {
  await clearFailuresOfCode(manager, identity.usercode.toLowerCase());

  // BR-D1-01: ไม่สร้าง Local User อัตโนมัติ — มีก็ใช้ ไม่มีก็เป็นผู้ใช้ HIS
  const localUser = await findUserByEmployeeCode(manager, identity.usercode);
  if (localUser !== null) {
    await recordSuccessfulLogin(manager, localUser.id, identity.username);
  }

  // จด rolecode ที่เห็น ให้ Admin รู้ว่ามี rolecode อะไรบ้างที่ยังไม่ได้ map (FR-D1-08)
  const roleCode = identity.rolecode.trim().toUpperCase();
  if (ROLE_CODE_PATTERN.test(roleCode)) {
    await recordRoleSighting(manager, roleCode);
  }

  const { token, sessionId } = await createSession(
    manager,
    {
      userId: localUser?.id ?? null,
      hisUsercode: identity.usercode,
      hisUsername: identity.username,
      hisRolecode: roleCode === "" ? null : roleCode,
      hisLocation: identity.location, // อยู่ใน session เท่านั้น หมดอายุแล้วก็หายไป (BR-D1-06)
    },
    { ip: client.ipAddress, userAgent: client.userAgent },
  );

  await writeAudit(manager, {
    ...loginAudit(client, identity.usercode),
    actor: { userId: localUser?.id ?? null, employeeCode: identity.usercode },
    resourceId: sessionId,
    result: "SUCCESS",
    metadata: {
      hasLocalUser: localUser !== null,
      userStatus: localUser?.status ?? null,
    },
  });

  return { token, sessionId };
}

// ส่วนที่เหมือนกันของ audit auth.login ทุกกรณี
function loginAudit(
  client: LoginClient,
  employeeCode: string | null,
): Omit<AuditEntry, "result"> {
  return {
    actor: { userId: null, employeeCode },
    sourceDomain: "D1",
    action: "auth.login",
    resourceType: "session",
    requestId: client.requestId,
    ipAddress: client.ipAddress,
    userAgent: client.userAgent,
  };
}
