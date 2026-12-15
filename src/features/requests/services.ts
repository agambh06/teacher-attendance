import type { Session } from "@supabase/supabase-js";
import { appStrings, type RequestStatus } from "@/features/requests/strings";
import type {
  ApprovedExit,
  RequestDraft,
  RequestRecord,
} from "@/features/requests/types";

type RequestsResponse = { requests: RequestRecord[] };
type ApprovedResponse = { approvedExits: ApprovedExit[] };
type RequestResponse = { request: RequestRecord };
type ManagerResponse = { manager: { name: string } };

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

function responseError(status: number) {
  if (status === 401 || status === 403) return appStrings.messages.unauthorized;
  return appStrings.messages.connectionError;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, cache: "no-store" });
  if (!response.ok)
    throw new ApiError(responseError(response.status), response.status);
  return (await response.json()) as T;
}

function userHeaders(session: Session) {
  return { Authorization: `Bearer ${session.access_token}` };
}

export async function fetchRequests(session: Session, signal?: AbortSignal) {
  const body = await requestJson<RequestsResponse>("/api/requests", {
    headers: userHeaders(session),
    signal,
  });
  return body.requests;
}

export async function fetchManagerRequests(signal?: AbortSignal) {
  const body = await requestJson<RequestsResponse>("/api/manager/requests", {
    signal,
  });
  return body.requests;
}

export async function fetchApprovedExits(
  session: Session,
  signal?: AbortSignal,
) {
  const body = await requestJson<ApprovedResponse>("/api/approved", {
    headers: userHeaders(session),
    signal,
  });
  return body.approvedExits ?? [];
}

export async function createRequest(session: Session, draft: RequestDraft) {
  const body = await requestJson<RequestResponse>("/api/requests", {
    method: "POST",
    headers: { ...userHeaders(session), "Content-Type": "application/json" },
    body: JSON.stringify(draft),
  });
  return body.request;
}

export async function cancelRequest(session: Session, id: string) {
  await requestJson<{ ok: boolean }>(`/api/requests/${id}`, {
    method: "DELETE",
    headers: userHeaders(session),
  });
}

export async function decideRequest(id: string, status: RequestStatus) {
  const body = await requestJson<RequestResponse>("/api/manager/requests", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, status }),
  });
  return body.request;
}

export async function deleteApprovedRequest(id: string) {
  await requestJson<{ ok: boolean }>("/api/manager/requests", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id }),
  });
}

export async function clearManagerSession() {
  await fetch("/api/manager/session", { method: "DELETE" });
}

export async function createManagerSession(name: string) {
  try {
    return await requestJson<ManagerResponse>("/api/manager/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      throw new Error(appStrings.messages.managerDenied);
    }
    throw error;
  }
}
