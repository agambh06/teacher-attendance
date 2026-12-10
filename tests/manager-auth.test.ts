import { afterEach, describe, expect, it } from "vitest";
import {
  createManagerSessionToken,
  readManagerSessionToken,
} from "../src/lib/manager-auth-core";

const originalSecret = process.env.MANAGER_SESSION_SECRET;

afterEach(() => {
  if (originalSecret === undefined) delete process.env.MANAGER_SESSION_SECRET;
  else process.env.MANAGER_SESSION_SECRET = originalSecret;
});

describe("manager access", () => {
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
