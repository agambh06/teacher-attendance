import { beforeEach, describe, expect, it, vi } from "vitest";

const { cookies, createSupabaseAdminClient, readManagerSessionToken } =
  vi.hoisted(() => ({
    cookies: vi.fn(),
    createSupabaseAdminClient: vi.fn(),
    readManagerSessionToken: vi.fn(),
  }));

vi.mock("next/headers", () => ({ cookies }));
vi.mock("@/lib/manager-session", () => ({
  managerCookieName: "stay_manager_session",
  readManagerSessionToken,
}));
vi.mock("@/lib/supabase-admin", () => ({ createSupabaseAdminClient }));

import { GET } from "../src/app/api/manager/requests/route";

describe("manager requests API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    cookies.mockResolvedValue({
      get: () => ({ value: "signed-manager-session" }),
    });
    readManagerSessionToken.mockReturnValue({ name: "ליאת בן חמו" });
  });

  it("returns all requests for a valid manager session", async () => {
    const requests = [{ id: "request-1", status: "pending" }];
    const order = vi.fn().mockResolvedValue({ data: requests, error: null });
    const select = vi.fn().mockReturnValue({ order });
    const from = vi.fn().mockReturnValue({ select });
    createSupabaseAdminClient.mockReturnValue({ from });

    const response = await GET();

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ requests });
    expect(from).toHaveBeenCalledWith("requests");
    expect(select).toHaveBeenCalledWith("*");
    expect(order).toHaveBeenCalledWith("created_at", { ascending: false });
  });

  it("rejects requests without a valid manager session", async () => {
    readManagerSessionToken.mockReturnValue(null);

    const response = await GET();

    expect(response.status).toBe(401);
    expect(createSupabaseAdminClient).not.toHaveBeenCalled();
  });

  it("returns a storage error when the manager request query fails", async () => {
    const order = vi.fn().mockResolvedValue({
      data: null,
      error: { code: "PGRST205", message: "table unavailable" },
    });
    const select = vi.fn().mockReturnValue({ order });
    const from = vi.fn().mockReturnValue({ select });
    createSupabaseAdminClient.mockReturnValue({ from });
    vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await GET();

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({
      error: "storage_unavailable",
      diagnostic: "database_PGRST205",
    });
    expect(console.error).toHaveBeenCalledWith(
      "manager_requests_get_failed",
      expect.objectContaining({ code: "PGRST205" }),
    );
  });

  it("identifies missing server configuration without exposing secret values", async () => {
    createSupabaseAdminClient.mockImplementation(() => {
      throw new Error("Supabase server configuration is missing");
    });
    vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await GET();

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({
      error: "storage_unavailable",
      diagnostic: "configuration_missing",
    });
  });
});
