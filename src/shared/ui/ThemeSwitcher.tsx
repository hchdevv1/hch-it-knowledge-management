"use client";

// "use client" = component นี้ทำงานใน browser ด้วย เพราะต้องตอบสนองการกดปุ่ม
// (component อื่นส่วนใหญ่เป็น Server Component ที่รันบน server อย่างเดียว)

import { useState } from "react";
import { THEME_COOKIE_NAME, type Theme } from "./theme";

const ONE_YEAR_IN_SECONDS = 60 * 60 * 24 * 365;

const THEME_LABELS: Record<Theme, string> = {
  minimal: "Minimal",
  manga: "Manga",
};

function applyTheme(theme: Theme): void {
  // 1) เปลี่ยนหน้าจอทันที: tokens.css เลือกค่าสีตาม data-theme
  document.documentElement.dataset.theme = theme;
  // 2) จำไว้ใน cookie ให้ server render ธีมนี้ในการเปิดครั้งถัดไป
  document.cookie = `${THEME_COOKIE_NAME}=${theme}; path=/; max-age=${ONE_YEAR_IN_SECONDS}; samesite=lax`;
  // 3) เก็บใน localStorage ด้วยตาม Phase 3 06 §1
  window.localStorage.setItem(THEME_COOKIE_NAME, theme);
}

export function ThemeSwitcher({ initialTheme }: { initialTheme: Theme }) {
  const [currentTheme, setCurrentTheme] = useState<Theme>(initialTheme);

  function chooseTheme(theme: Theme) {
    applyTheme(theme);
    setCurrentTheme(theme);
  }

  return (
    <div role="radiogroup" aria-label="เลือกธีม" className="theme-switcher">
      {(Object.keys(THEME_LABELS) as Theme[]).map((theme) => (
        <button
          key={theme}
          type="button"
          role="radio"
          aria-checked={currentTheme === theme}
          className="theme-switcher__option"
          onClick={() => chooseTheme(theme)}
        >
          {THEME_LABELS[theme]}
        </button>
      ))}
    </div>
  );
}
