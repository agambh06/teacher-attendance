import { afterEach, describe, expect, it } from "vitest";
import {
  createManagerSessionToken,
  readManagerSessionToken,
  verifyManagerAccessCode,
} from "../src/lib/manager-auth-core";

const originalCode = process.env.MANAGER_ACCESS_CODE;
const originalSecret = process.env.MANAGER_SESSION_SECRET;

afterEach(() => {
  if (originalCode === undefined) delete process.env.MANAGER_ACCESS_CODE;
  else process.env.MANAGER_ACCESS_CODE = originalCode;
  if (originalSecret === undefined) delete process.env.MANAGER_SESSION_SECRET;
  else process.env.MANAGER_SESSION_SECRET = originalSecret;
});

describe("manager access", () => {
  it("checks the manager code without accepting a missing or short configuration", () => {
    process.env.MANAGER_ACCESS_CODE = "Y3h-8pLq-7Nr-2WmB";
    expect(verifyManagerAccessCode("Y3h-8pLq-7Nr-2WmB")).toBe(true);
    expect(verifyManagerAccessCode("Y3h-8pLq-7Nr-2WmX")).toBe(false);
    process.env.MANAGER_ACCESS_CODE = "short";
    expect(verifyManagerAccessCode("short")).toBe(false);
  });

  it("signs manager sessions, rejects edits and expiration, and allowlists names", () => {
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
  });
});
