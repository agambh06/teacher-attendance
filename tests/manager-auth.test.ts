import { afterEach, describe, expect, it, vi } from "vitest";
import { POST as login } from "../src/app/api/manager/login/route";
import {
  createManagerSessionToken,
  managerCookieName,
  readManagerSessionToken,
} from "../src/lib/manager-auth-core";

vi.mock("server-only", () => ({}));

const originalSecret = process.env.MANAGER_SESSION_SECRET;

afterEach(() => {
  if (originalSecret === undefined) delete process.env.MANAGER_SESSION_SECRET;
  else process.env.MANAGER_SESSION_SECRET = originalSecret;
});

describe("manager access", () => {
  it.each(["ליאת בן-חמו", "ליאת בן־חמו"])(
    "opens a session in Liat's canonical name for %s",
    async (name) => {
      process.env.MANAGER_SESSION_SECRET = "a".repeat(48);
      const response = await login(
        new Request("http://localhost/api/manager/login", {
          method: "POST",
          body: JSON.stringify({ name }),
        }),
      );
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        manager: { name: "ליאת בן חמו" },
      });
      expect(
        readManagerSessionToken(response.cookies.get(managerCookieName)?.value),
      ).toEqual({
        name: "ליאת בן חמו",
      });
    },
  );

  it.each(["מעיין רובינוב", "ליאת בן-חמוד"])(
    "denies manager login for %s",
    async (name) => {
      const response = await login(
        new Request("http://localhost/api/manager/login", {
          method: "POST",
          body: JSON.stringify({ name }),
        }),
      );
      expect(response.status).toBe(401);
      expect(response.cookies.get(managerCookieName)).toBeUndefined();
    },
  );

  it("signs sessions only for the two manager names and rejects edits and expiration", () => {
    process.env.MANAGER_SESSION_SECRET = "a".repeat(48);
    const token = createManagerSessionToken("ליאת בן חמו", 1_800_000_000_000);
    expect(token).not.toBeNull();
    expect(readManagerSessionToken(token ?? "", 1_800_000_000_001)).toEqual({
      name: "ליאת בן חמו",
    });
    expect(readManagerSessionToken(`${token}x`, 1_800_000_000_001)).toBeNull();
    expect(readManagerSessionToken(token ?? "", 2_000_000_000_000)).toBeNull();
    expect(
      createManagerSessionToken("מורה אחרת", 1_800_000_000_000),
    ).toBeNull();
    expect(
      createManagerSessionToken("רעות צדקני", 1_800_000_000_000),
    ).not.toBeNull();
  });
});
