import type { Session } from "@supabase/supabase-js";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ApiError,
  cancelRequest,
  createRequest,
  decideRequest,
  deleteApprovedRequest,
  fetchApprovedExits,
  fetchManagerRequests,
  fetchRequests,
} from "@/features/requests/services";
import type { RequestStatus } from "@/features/requests/strings";
import type { RequestDraft } from "@/features/requests/types";

export const attendanceQueryKeys = {
  requests: (identity: string, role: "teacher" | "manager") =>
    ["attendance", "requests", identity, role] as const,
  approvedExits: (userId: string) =>
    ["attendance", "approved-exits", userId] as const,
};

export function useAttendanceData(
  session: Session | null,
  identityName: string,
  managerName?: string,
) {
  const queryClient = useQueryClient();
  const requestsKey = managerName
    ? attendanceQueryKeys.requests(managerName, "manager")
    : attendanceQueryKeys.requests(session?.user.id ?? "", "teacher");

  const requestsQuery = useQuery({
    queryKey: requestsKey,
    queryFn: ({ signal }) => {
      if (managerName) return fetchManagerRequests(signal);
      if (!session) throw new Error("Session is unavailable");
      return fetchRequests(session, signal);
    },
    enabled: Boolean(managerName || (session && identityName)),
    retry: (failureCount, error) =>
      !(error instanceof ApiError && [401, 403].includes(error.status)) &&
      failureCount < 1,
    refetchInterval: managerName ? 7000 : false,
    refetchIntervalInBackground: false,
  });

  const approvedExitsQuery = useQuery({
    queryKey: attendanceQueryKeys.approvedExits(session?.user.id ?? ""),
    queryFn: ({ signal }) => {
      if (!session) throw new Error("Session is unavailable");
      return fetchApprovedExits(session, signal);
    },
    enabled: Boolean(session && identityName),
    retry: (failureCount, error) =>
      !(error instanceof ApiError && [401, 403].includes(error.status)) &&
      failureCount < 1,
  });

  const createMutation = useMutation({
    mutationFn: (draft: RequestDraft) => {
      if (!session) throw new Error("Session is unavailable");
      return createRequest(session, draft);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: requestsKey }),
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) => {
      if (!session) throw new Error("Session is unavailable");
      return cancelRequest(session, id);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: requestsKey }),
  });

  const decideMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: RequestStatus }) =>
      decideRequest(id, status),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: requestsKey }),
        session &&
          queryClient.invalidateQueries({
            queryKey: attendanceQueryKeys.approvedExits(session.user.id),
          }),
      ]);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteApprovedRequest,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: requestsKey }),
        queryClient.invalidateQueries({
          queryKey: ["attendance", "approved-exits"],
        }),
      ]);
    },
  });

  return {
    requestsQuery,
    approvedExitsQuery,
    createMutation,
    cancelMutation,
    decideMutation,
    deleteMutation,
  };
}
