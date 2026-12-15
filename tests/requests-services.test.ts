import type { Session } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { attendanceQueryKeys } from "../src/features/requests/hooks/useAttendanceData";
import {
  type ApiError,
  cancelRequest,
  createManagerSession,
  createRequest,
  decideRequest,
  deleteApprovedRequest,
  fetchApprovedExits,
  fetchManagerRequests,
  fetchRequests,
} from "../src/features/requests/services";

const session = {
  access_token: "test-token",
  user: { id: "teacher-1" },
} as Session;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("request feature services", () => {
  it("sends approved request deletion to the manager endpoint", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ ok: true }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(deleteApprovedRequest("request-1")).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/manager/requests",
      expect.objectContaining({
        method: "DELETE",
        body: JSON.stringify({ id: "request-1" }),
      }),
    );
  });

  it("uses the manager endpoint for manager-scoped request reads", async () => {
    const requests = [{ id: "request-1" }];
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ requests }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(fetchManagerRequests()).resolves.toEqual(requests);
    expect(fetchMock).toHaveBeenCalledWith("/api/manager/requests", {
      cache: "no-store",
      signal: undefined,
    });
  });

  it("uses the user's authorized API for approved exits", async () => {
    const approvedExits = [{ request_id: "request-1" }];
    const fetchMock = vi
      .fn()
      .mockResolvedValue(Response.json({ approvedExits }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(fetchApprovedExits(session)).resolves.toEqual(approvedExits);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/approved",
      expect.objectContaining({
        headers: { Authorization: "Bearer test-token" },
      }),
    );
  });

  it("sends request mutations through the typed request service", async () => {
    const request = { id: "request-1" };
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ request }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      createRequest(session, {
        teacher: "חן אביטל",
        kind: "מילוי מקום עח שהות",
        covered: "יניב אושר",
        coverDate: "2027-01-01",
        coverTime: "שיעור 1",
        exitDate: "2027-01-02",
        note: "",
      }),
    ).resolves.toEqual(request);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/requests");
    expect(fetchMock.mock.calls[0]?.[1]).toEqual(
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("maps an unrecognized manager name to the manager-specific error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(Response.json({}, { status: 401 })),
    );

    await expect(createManagerSession("שם לא מורשה")).rejects.toThrow(
      "השם לא זוהה. בדקי את האיות ונסי שוב.",
    );
  });

  it("sends cancellations to the request-specific endpoint", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ ok: true }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(cancelRequest(session, "request-1")).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/requests/request-1",
      expect.objectContaining({ method: "DELETE" }),
    );
  });

  it("sends manager decisions through the manager API", async () => {
    const request = { id: "request-1", status: "approved" };
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ request }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(decideRequest("request-1", "approved")).resolves.toEqual(
      request,
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/manager/requests",
      expect.objectContaining({ method: "PATCH" }),
    );
  });

  it("preserves auth failure status and isolates query keys by user and role", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(Response.json({}, { status: 403 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(fetchRequests(session)).rejects.toMatchObject({
      status: 403,
    } satisfies Partial<ApiError>);

    expect(attendanceQueryKeys.requests("teacher-1", "teacher")).not.toEqual(
      attendanceQueryKeys.requests("teacher-1", "manager"),
    );
    expect(attendanceQueryKeys.approvedExits("teacher-1")).not.toEqual(
      attendanceQueryKeys.approvedExits("teacher-2"),
    );
  });
});
