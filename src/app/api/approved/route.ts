import { NextResponse } from "next/server";
import { todayInJerusalem } from "@/lib/request-validation";
import { createUserScopedSupabaseClient } from "@/lib/supabase-client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function bearerToken(request: Request) {
  const header = request.headers.get("authorization");
  return header?.startsWith("Bearer ") ? header.slice(7) : null;
}

export async function GET(request: Request) {
  const token = bearerToken(request);
  if (!token)
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const client = createUserScopedSupabaseClient(token);
  const { data: userData, error: authError } = await client.auth.getUser(token);
  if (authError || !userData.user)
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { data, error } = await client
    .from("approved_exits")
    .select("request_id,teacher,exit_date")
    .gte("exit_date", todayInJerusalem())
    .order("exit_date", { ascending: true })
    .order("teacher", { ascending: true });
  if (error)
    return NextResponse.json({ error: "storage_unavailable" }, { status: 503 });
  return NextResponse.json({ approvedExits: data ?? [] });
}
