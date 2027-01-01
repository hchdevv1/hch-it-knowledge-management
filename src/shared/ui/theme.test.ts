import { describe, expect, it } from "vitest";
import { DEFAULT_THEME, parseTheme } from "./theme";

describe("parseTheme", () => {
  it("รับ minimal และ manga", () => {
    expect(parseTheme("minimal")).toBe("minimal");
    expect(parseTheme("manga")).toBe("manga");
  });

  it("ค่าที่ไม่รู้จักหรือไม่มี cookie → ค่าเริ่มต้น Minimal", () => {
    expect(DEFAULT_THEME).toBe("minimal");
    expect(parseTheme(undefined)).toBe("minimal");
    expect(parseTheme("dark")).toBe("minimal");
    expect(parseTheme('"><script>')).toBe("minimal");
  });
});
