import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// register() อ่าน env ผ่าน getEnv() ซึ่งจำผลไว้ในโมดูล
// จึงต้องล้างโมดูลทุก test เพื่อให้แต่ละ test ตรวจ env ใหม่
async function loadRegister() {
  vi.resetModules();
  const instrumentation = await import("./instrumentation");
  return instrumentation.register;
}

describe("register (ตรวจ env ตอนเซิร์ฟเวอร์เริ่ม)", () => {
  // แทน process.exit ด้วยตัวปลอม ไม่ให้ test runner ปิดตัวเองจริง
  let exitSpy: ReturnType<typeof vi.spyOn>;
  let errorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    exitSpy = vi
      .spyOn(process, "exit")
      .mockImplementation(() => undefined as never);
    errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("env ถูกต้อง → เริ่มต่อได้ ไม่ออกจากโปรแกรม", async () => {
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.stubEnv("HIS_BASE_URL", "https://his.example.test/api");
    vi.stubEnv("HIS_LOGIN_PATH", "login");
    vi.stubEnv("HIS_USER_INFO_PATH", "userInfo");

    const register = await loadRegister();
    await register();

    expect(exitSpy).not.toHaveBeenCalled();
  });

  it("env ผิด → พิมพ์ชื่อตัวแปรที่ผิด แล้วออกด้วย code 1", async () => {
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.stubEnv("HIS_BASE_URL", "");

    const register = await loadRegister();
    await register();

    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining("HIS_BASE_URL: ไม่ได้ตั้งค่า"),
    );
    expect(exitSpy).toHaveBeenCalledWith(1);
  });

  it("ไม่ใช่ Node.js runtime → ไม่ตรวจ", async () => {
    vi.stubEnv("NEXT_RUNTIME", "edge");
    vi.stubEnv("HIS_BASE_URL", "");

    const register = await loadRegister();
    await register();

    expect(exitSpy).not.toHaveBeenCalled();
  });
});
