import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// ทดสอบทั้ง 2 ธีม (Phase 2 03 §5 ขั้น 6) + ตรวจคอนทราสต์ WCAG 2.1 AA ด้วย axe-core (Phase 3 06 §3)

const THEMES = ["minimal", "manga"] as const;

async function openHomeWithTheme(page: Page, theme: string) {
  await page
    .context()
    .addCookies([
      { name: "hchit_km_theme", value: theme, url: "http://localhost:3100" },
    ]);
  await page.goto("/");
}

for (const theme of THEMES) {
  test.describe(`ธีม ${theme}`, () => {
    test("server ใส่ data-theme ถูกตั้งแต่ HTML แรก", async ({ page }) => {
      await openHomeWithTheme(page, theme);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    });

    test("ผ่านการตรวจ accessibility รวมคอนทราสต์ (WCAG 2.1 AA)", async ({
      page,
    }) => {
      await openHomeWithTheme(page, theme);
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      // ถ้าล้ม แสดงชื่อกฎและจำนวนจุด เพื่อรู้ว่าต้องแก้ตรงไหน
      const summary = results.violations.map(
        (violation) => `${violation.id} (${violation.nodes.length})`,
      );
      expect(summary).toEqual([]);
    });

    test("ภาพหน้าจอสำหรับเทียบกับภาพแนวทางการออกแบบ", async ({ page }) => {
      await openHomeWithTheme(page, theme);
      // รอฟอนต์โหลดครบก่อนถ่าย
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({
        path: `test-results/screens/home-${theme}.png`,
        fullPage: true,
      });
    });
  });
}

test("สลับธีมแล้วจำค่าไว้หลังรีเฟรช", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "minimal");

  await page.getByRole("radio", { name: "Manga" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "manga");
  await expect(page.getByRole("radio", { name: "Manga" })).toHaveAttribute(
    "aria-checked",
    "true",
  );

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "manga");
});

test("GET /health ตอบ 200 และคืนเฉพาะ { status }", async ({ request }) => {
  const response = await request.get("/health");
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ status: "ok" });
});

test("ไม่โหลดไฟล์จากโดเมนภายนอก (ฟอนต์อยู่ในโปรเจกต์ — P2-11)", async ({ page }) => {
  const externalRequests: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.hostname !== "localhost") {
      externalRequests.push(url.hostname);
    }
  });
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  expect(externalRequests).toEqual([]);
});
