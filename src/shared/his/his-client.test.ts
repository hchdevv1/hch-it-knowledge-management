import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createHisClient } from "./his-client";
import { createHttpTransport } from "./http-transport";
import { interpretHisResponse } from "./interpret-response";
import {
  MOCK_PASSWORD,
  MOCK_SPECIAL_USERCODES,
  mockTransport,
} from "./mock-transport";

const SHORT_TIMEOUT_MS = 100;

describe("HIS จำลอง — 4 กรณีของ Module 0 (BR-D1-02)", () => {
  const client = createHisClient(mockTransport, SHORT_TIMEOUT_MS);

  it("1) ผ่าน: ได้ตัวตนจาก HIS", async () => {
    const result = await client.login("nurse-his", MOCK_PASSWORD);
    expect(result).toEqual({
      ok: true,
      identity: {
        usercode: "nurse-his",
        username: "Nurse HIS (ทดสอบ)",
        rolecode: "NURSE",
        location: "MOCK",
      },
    });
  });

  it("2) รหัสผิด → REJECTED", async () => {
    const result = await client.login("nurse-his", "wrong-password");
    expect(result).toEqual({ ok: false, reason: "REJECTED" });
  });

  it("3) HIS ไม่ตอบ → TIMEOUT", async () => {
    const result = await client.login(
      MOCK_SPECIAL_USERCODES.timeout,
      MOCK_PASSWORD,
    );
    expect(result).toEqual({ ok: false, reason: "TIMEOUT" });
  });

  it("4) usercode ที่ HIS ตอบไม่ตรงกับที่ส่งไป → USERCODE_MISMATCH", async () => {
    const result = await client.login(
      MOCK_SPECIAL_USERCODES.mismatch,
      MOCK_PASSWORD,
    );
    expect(result).toEqual({ ok: false, reason: "USERCODE_MISMATCH" });
  });

  it("HIS ตอบ 503 → UNAVAILABLE; บัญชีที่ไม่มี → REJECTED", async () => {
    expect(
      await client.login(MOCK_SPECIAL_USERCODES.down, MOCK_PASSWORD),
    ).toEqual({ ok: false, reason: "UNAVAILABLE" });
    expect(await client.login("nobody", MOCK_PASSWORD)).toEqual({
      ok: false,
      reason: "REJECTED",
    });
  });
});

describe("interpretHisResponse — แปลคำตอบตามสัญญา CT-HIS", () => {
  const ok = { authenticated: "true", usercode: "u1" };

  it('รับ authenticated เป็นสตริง "true" หรือ boolean true', () => {
    expect(interpretHisResponse("u1", { status: 200, body: ok }).ok).toBe(true);
    expect(
      interpretHisResponse("u1", {
        status: 200,
        body: { ...ok, authenticated: true },
      }).ok,
    ).toBe(true);
  });

  it.each([
    ["authenticated เป็นค่าอื่น", 200, { ...ok, authenticated: "yes" }, "REJECTED"],
    ["ไม่มี authenticated", 200, { usercode: "u1" }, "REJECTED"],
    ["HTTP 401", 401, ok, "REJECTED"],
    ["HTTP 500", 500, null, "UNAVAILABLE"],
    ["HTTP 302", 302, ok, "BAD_RESPONSE"],
    ["เนื้อหาไม่ใช่ object", 200, "not json", "BAD_RESPONSE"],
    ["usercode ต่างตัวพิมพ์", 200, { ...ok, usercode: "U1" }, "USERCODE_MISMATCH"],
  ])("%s → %s", (_label, status, body, reason) => {
    expect(interpretHisResponse("u1", { status, body })).toEqual({
      ok: false,
      reason,
    });
  });
});

describe("ช่องทาง HTTP จริง (ทดสอบกับ server จำลองในเครื่อง)", () => {
  let server: Server;
  let baseUrl: string;
  let lastRequestBody = "";

  beforeAll(async () => {
    server = createServer((request, response) => {
      let body = "";
      request.on("data", (chunk) => (body += chunk));
      request.on("end", () => {
        lastRequestBody = body;
        if (request.url === "/slow") {
          return; // ไม่ตอบเลย → client ต้องหมดเวลา
        }
        if (request.url === "/html") {
          response.writeHead(200, { "Content-Type": "text/html" });
          response.end("<html>maintenance</html>");
          return;
        }
        const { usercode } = JSON.parse(body) as { usercode: string };
        response.writeHead(200, { "Content-Type": "application/json" });
        response.end(JSON.stringify({ authenticated: "true", usercode }));
      });
    });
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  });

  it("ส่ง JSON { usercode, userpassword } และแปลผลได้", async () => {
    const client = createHisClient(
      createHttpTransport(`${baseUrl}/login`),
      2000,
    );
    const result = await client.login("it-reader", "secret");
    expect(result.ok).toBe(true);
    expect(JSON.parse(lastRequestBody)).toEqual({
      usercode: "it-reader",
      userpassword: "secret",
    });
  });

  it("HIS ไม่ตอบ → TIMEOUT", async () => {
    const client = createHisClient(
      createHttpTransport(`${baseUrl}/slow`),
      SHORT_TIMEOUT_MS,
    );
    expect(await client.login("it-reader", "secret")).toEqual({
      ok: false,
      reason: "TIMEOUT",
    });
  });

  it("HIS ตอบ HTML แทน JSON → BAD_RESPONSE", async () => {
    const client = createHisClient(
      createHttpTransport(`${baseUrl}/html`),
      2000,
    );
    expect(await client.login("it-reader", "secret")).toEqual({
      ok: false,
      reason: "BAD_RESPONSE",
    });
  });

  it("เชื่อมต่อไม่ได้ → UNAVAILABLE", async () => {
    // พอร์ต 1 บน localhost ไม่มีบริการ → ถูกปฏิเสธทันที
    const client = createHisClient(
      createHttpTransport("http://127.0.0.1:1/"),
      2000,
    );
    expect(await client.login("it-reader", "secret")).toEqual({
      ok: false,
      reason: "UNAVAILABLE",
    });
  });
});
