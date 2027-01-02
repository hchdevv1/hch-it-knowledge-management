import { describe, expect, it } from "vitest";
import { generateSessionToken, hashSessionToken } from "./session-token";

describe("session token", () => {
  it("token สุ่มใหม่ทุกครั้ง ยาว 43 ตัว ใช้ในคุกกี้ได้ (base64url)", () => {
    const first = generateSessionToken();
    const second = generateSessionToken();
    expect(first).not.toBe(second);
    expect(first).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it("hash เดิมเสมอเมื่อ token และ pepper เดิม (จึงค้นในฐานข้อมูลได้)", () => {
    const pepper = "p".repeat(32);
    expect(hashSessionToken("abc", pepper)).toEqual(
      hashSessionToken("abc", pepper),
    );
  });

  it("pepper ต่างกัน → hash ต่างกัน (ไม่มี pepper ก็ตรวจย้อนไม่ได้)", () => {
    const hashA = hashSessionToken("abc", "a".repeat(32));
    const hashB = hashSessionToken("abc", "b".repeat(32));
    expect(hashA).not.toEqual(hashB);
    expect(hashA).toHaveLength(32); // SHA-256 = 32 ไบต์
  });
});
