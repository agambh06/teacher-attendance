import type { RequestKind, RequestStatus } from "@/features/requests/strings";

export type RequestRecord = {
  id: string;
  owner_id: string;
  teacher: string;
  kind: RequestKind;
  covered: string | null;
  cover_date: string;
  cover_time: string;
  exit_date: string;
  note: string;
  status: RequestStatus;
  manager_name: string | null;
  decided_at: string | null;
  created_at: string;
};

export type ApprovedExit = {
  request_id: string;
  teacher: string;
  exit_date: string;
};

export type RequestDraft = {
  teacher: string;
  kind: RequestKind;
  covered: string;
  coverDate: string;
  coverTime: string;
  exitDate: string;
  note: string;
};
