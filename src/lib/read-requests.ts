import type { SupabaseClient } from "@supabase/supabase-js";
import type { RequestRecord } from "@/features/requests/types";

export async function readRequests(client: SupabaseClient) {
  const requests: RequestRecord[] = [];
  const pageSize = 500;

  while (true) {
    const { data, count, error } = await client
      .from("requests")
      .select("*", { count: "exact" })
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(requests.length, requests.length + pageSize - 1);
    if (error) throw error;
    if (!data?.length) break;
    requests.push(...(data as RequestRecord[]));
    if (count !== null && requests.length >= count) break;
  }

  return requests;
}
