import { describe, expect, it } from "vitest";
import { assertNoSecrets } from "./no-secrets";

describe("assertNoSecrets", () => {
  it("ข้อมูลธรรมดา → ผ่าน", () => {
    expect(() =>
      assertNoSecrets({ employeeCode: "0000001", firstName: "ทดสอบ" }),
    ).not.toThrow();
    expect(() => assertNoSecrets(null)).not.toThrow();
  });

  it("มี key ที่ดูเหมือนข้อมูลลับ → throw พร้อมบอกตำแหน่ง", () => {
    expect(() => assertNoSecrets({ password: "x" })).toThrow("values.password");
    expect(() => assertNoSecrets({ sessionToken: "x" })).toThrow(
      "values.sessionToken",
    );
  });

  it("ตรวจทุกชั้น (object ซ้อน)", () => {
    expect(() =>
      assertNoSecrets({ his: { userPassword: "x" } }, "newValues"),
    ).toThrow("newValues.his.userPassword");
  });
});
