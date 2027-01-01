import { afterAll, describe, expect, it } from "vitest";
import { GET } from "@/app/health/route";
import { getDataSource } from "@/shared/db";

afterAll(async () => {
  const dataSource = await getDataSource();
  await dataSource.destroy();
});

describe("GET /health", () => {
  it("ต่อฐานข้อมูลได้ → 200 และคืนเฉพาะ { status }", async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
  });
});
