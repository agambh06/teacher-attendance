import type { Session } from "@supabase/supabase-js";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ApiError,
  cancelRequest,
  createRequest,
  decideRequest,
  fetchApprovedExits,
  fetchRequests,
} from "@/features/requests/services";
import type { RequestStatus } from "@/features/requests/strings";
import type { RequestDraft } from "@/features/requests/types";

export const attendanceQueryKeys = {
  requests: (userId: string, role: "teacher" | "manager") =>
    ["attendance", "requests", userId, role] as const,
  approvedExits: (userId: string) =>
    ["attendance", "approved-exits", userId] as const,
};

export function useAttendanceData(
  session: Session | null,
  identityName: string,
  isManager: boolean,
) {
  const queryClient = useQueryClient();
  const enabled = Boolean(session && identityName);
  const role = isManager ? "manager" : "teacher";

  const requestsQuery = useQuery({
    queryKey: attendanceQueryKeys.requests(session?.user.id ?? "", role),
    queryFn: ({ signal }) => {
      if (!session) throw new Error("Session is unavailable");
      return fetchRequests(session, isManager, signal);
    },
    enabled,
    retry: (failureCount, error) =>
      !(error instanceof ApiError && [401, 403].includes(error.status)) &&
      failureCount < 1,
    refetchInterval: isManager ? 7000 : false,
    refetchIntervalInBackground: false,
  });

  const approvedExitsQuery = useQuery({
    queryKey: attendanceQueryKeys.approvedExits(session?.user.id ?? ""),
    queryFn: ({ signal }) => {
      if (!session) throw new Error("Session is unavailable");
      return fetchApprovedExits(session, signal);
    },
    enabled,
    retry: (failureCount, error) =>
      !(error instanceof ApiError && [401, 403].includes(error.status)) &&
      failureCount < 1,
  });

  const createMutation = useMutation({
    mutationFn: (draft: RequestDraft) => {
      if (!session) throw new Error("Session is unavailable");
      return createRequest(session, draft);
    },
    onSuccess: async () => {
      if (session)
        await queryClient.invalidateQueries({
          queryKey: attendanceQueryKeys.requests(session.user.id, role),
        });
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) => {
      if (!session) throw new Error("Session is unavailable");
      return cancelRequest(session, id);
    },
    onSuccess: async () => {
      if (session)
        await queryClient.invalidateQueries({
          queryKey: attendanceQueryKeys.requests(session.user.id, role),
        });
    },
  });

  const decideMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: RequestStatus }) =>
      decideRequest(id, status),
    onSuccess: async () => {
      if (!session) return;
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: attendanceQueryKeys.requests(session.user.id, "manager"),
        }),
        queryClient.invalidateQueries({
          queryKey: attendanceQueryKeys.approvedExits(session.user.id),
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
  };
}
