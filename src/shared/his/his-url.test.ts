import { describe, expect, it } from "vitest";
import { buildHisUrl } from "./his-url";

describe("buildHisUrl", () => {
  it("ต่อ URL ส่วนหน้า + ชื่อ path", () => {
    expect(buildHisUrl("https://his.example/app", "loginKM")).toBe(
      "https://his.example/app/loginKM",
    );
  });

  it("ไม่เกิด // เมื่อ URL ส่วนหน้าลงท้ายด้วย /", () => {
    expect(buildHisUrl("https://his.example/app/", "loginKM")).toBe(
      "https://his.example/app/loginKM",
    );
  });

  it("ต่อส่วนเพิ่ม เช่น usercode", () => {
    expect(
      buildHisUrl("https://his.example/app", "userInfoKM", "0000001"),
    ).toBe("https://his.example/app/userInfoKM/0000001");
  });

  it("เข้ารหัสอักขระพิเศษ ไม่ให้เปลี่ยนความหมายของ URL", () => {
    expect(
      buildHisUrl("https://his.example/app", "userInfoKM", "a/../b?x"),
    ).toBe("https://his.example/app/userInfoKM/a%2F..%2Fb%3Fx");
  });
});
