import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useAttendanceData } from "../src/features/requests/hooks/useAttendanceData";

type AttendanceData = ReturnType<typeof useAttendanceData>;

function Probe({
  identityName,
  managerName,
  onRender,
}: {
  identityName: string;
  managerName?: string;
  onRender: (data: AttendanceData) => void;
}) {
  onRender(useAttendanceData(null, identityName, managerName));
  return null;
}

function renderWithoutTeacherSession(
  identityName: string,
  managerName?: string,
) {
  const client = new QueryClient();
  let result: AttendanceData | undefined;
  renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client },
      createElement(Probe, {
        identityName,
        managerName,
        onRender: (data) => {
          result = data;
        },
      }),
    ),
  );
  if (!result) throw new Error("Attendance data hook did not render");
  return result;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("request access without an anonymous teacher session", () => {
  it("loads another teacher's pending request for an authenticated manager", async () => {
    const requests = [
      { id: "request-1", teacher: "מעיין רובינוב", status: "pending" },
    ];
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ requests }));
    vi.stubGlobal("fetch", fetchMock);

    const managerName = "ליאת בן חמו";
    const { requestsQuery, approvedExitsQuery } = renderWithoutTeacherSession(
      managerName,
      managerName,
    );

    expect(requestsQuery.isEnabled).toBe(true);
    expect(approvedExitsQuery.isEnabled).toBe(false);
    const result = await requestsQuery.refetch();
    expect(result.data).toEqual(requests);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/manager/requests",
      expect.any(Object),
    );
  });

  it("keeps a teacher's requests and approved schedule disabled", () => {
    const { requestsQuery, approvedExitsQuery } =
      renderWithoutTeacherSession("מעיין רובינוב");

    expect(requestsQuery.isEnabled).toBe(false);
    expect(approvedExitsQuery.isEnabled).toBe(false);
  });
});
