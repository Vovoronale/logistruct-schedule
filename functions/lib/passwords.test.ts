import { pbkdf2Sync } from "node:crypto";
import { describe, expect, it } from "vitest";
import { onRequestPost as login } from "../api/auth/login";
import { hashPassword, verifyPassword } from "./passwords";

describe("editor passwords", () => {
  it("verifies the right password and rejects a wrong one", async () => {
    const stored = await hashPassword("довгий-пароль-1");
    expect(stored).toMatch(/^pbkdf2\$100000\$/u);
    await expect(verifyPassword("довгий-пароль-1", stored)).resolves.toBe(true);
    await expect(verifyPassword("довгий-пароль-2", stored)).resolves.toBe(false);
  });

  it("accepts hashes made by the set-password script (Node crypto)", async () => {
    const salt = Buffer.from("0123456789abcdef");
    const hash = pbkdf2Sync("пароль Івана", salt, 100_000, 32, "sha256");
    const stored = `pbkdf2$100000$${salt.toString("base64url")}$${hash.toString("base64url")}`;
    await expect(verifyPassword("пароль Івана", stored)).resolves.toBe(true);
  });

  it("rejects malformed hashes", async () => {
    await expect(verifyPassword("x", "plain-text")).resolves.toBe(false);
    await expect(verifyPassword("x", "pbkdf2$999999999$AAAA$BBBB")).resolves.toBe(false);
  });
});

describe("login endpoint", () => {
  const call = async (body: unknown, editorHash: string | null) => {
    const env = {
      ADMIN_PASSWORD: "admin-secret-password",
      SESSION_SECRET: "a-session-secret-of-at-least-32-characters",
      DB: {
        prepare: () => ({
          bind: () => ({
            first: async () => (editorHash ? { password_hash: editorHash } : null),
          }),
        }),
      },
    } as unknown as Env;
    const request = new Request("https://example.test/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return login({ request, env } as unknown as Parameters<typeof login>[0]);
  };

  it("logs the administrator in with an empty login", async () => {
    const response = await call({ login: "", password: "admin-secret-password" }, null);
    expect(response.status).toBe(200);
  });

  it("refuses the administrator when no administrator password is configured", async () => {
    const request = new Request("https://example.test/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ login: "", password: "undefined" }),
    });
    const env = { SESSION_SECRET: "a-session-secret-of-at-least-32-characters" } as unknown as Env;
    const response = await login({ request, env } as unknown as Parameters<typeof login>[0]);
    expect(response.status).toBe(401);
  });

  it("logs an editor in with their own password only", async () => {
    const stored = await hashPassword("пароль-івана-1");
    expect((await call({ login: "ivan", password: "пароль-івана-1" }, stored)).status).toBe(200);
    expect((await call({ login: "ivan", password: "admin-secret-password" }, stored)).status).toBe(401);
    expect((await call({ login: "nobody", password: "пароль-івана-1" }, null)).status).toBe(401);
  });
});
