// ธีมของระบบ (Phase 3 06 §1): Minimal (ค่าเริ่มต้น) และ Manga
// ธีมที่เลือกเก็บใน cookie เพื่อให้ server ใส่ data-theme ได้ถูกตั้งแต่แรก (ไม่กระพริบ)

export const THEMES = ["minimal", "manga"] as const;
export type Theme = (typeof THEMES)[number];

export const DEFAULT_THEME: Theme = "minimal";
export const THEME_COOKIE_NAME = "hchit_km_theme";

// ค่าจาก cookie อาจเป็นอะไรก็ได้ (ผู้ใช้แก้เองได้) — ค่าที่ไม่รู้จักให้ใช้ค่าเริ่มต้น
export function parseTheme(value: string | undefined): Theme {
  if (value === "minimal" || value === "manga") {
    return value;
  }
  return DEFAULT_THEME;
}
