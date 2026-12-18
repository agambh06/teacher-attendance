import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { isRequestInHistory } from "../src/features/requests/utils";
import { readRequests } from "../src/lib/read-requests";
import { todayInJerusalem } from "../src/lib/request-validation";

describe("request history", () => {
  it("moves requests to history after the exit day ends in Jerusalem", () => {
    const beforeMidnight = todayInJerusalem(new Date("2026-12-20T21:59:59Z"));
    const afterMidnight = todayInJerusalem(new Date("2026-12-20T22:00:00Z"));
    expect(isRequestInHistory("2026-12-20", beforeMidnight)).toBe(false);
    expect(isRequestInHistory("2026-12-20", afterMidnight)).toBe(true);
    expect(isRequestInHistory("2026-12-22", afterMidnight)).toBe(false);
  });

  it("reads every page, including when the server caps each page", async () => {
    const range = vi
      .fn()
      .mockResolvedValueOnce({
        data: [{ id: "a" }, { id: "b" }],
        count: 3,
        error: null,
      })
      .mockResolvedValueOnce({ data: [{ id: "c" }], count: 3, error: null });
    const query = { order: vi.fn().mockReturnThis(), range };
    const client = { from: vi.fn().mockReturnValue({ select: () => query }) };
    await expect(
      readRequests(client as unknown as SupabaseClient),
    ).resolves.toEqual([{ id: "a" }, { id: "b" }, { id: "c" }]);
    expect(range).toHaveBeenNthCalledWith(2, 2, 501);
  });

  it("fails the read if a later page fails", async () => {
    const error = { code: "storage_error" };
    const range = vi
      .fn()
      .mockResolvedValueOnce({ data: [{ id: "a" }], count: 2, error: null })
      .mockResolvedValueOnce({ data: null, count: null, error });
    const query = { order: vi.fn().mockReturnThis(), range };
    const client = { from: vi.fn().mockReturnValue({ select: () => query }) };
    await expect(
      readRequests(client as unknown as SupabaseClient),
    ).rejects.toEqual(error);
  });
});
