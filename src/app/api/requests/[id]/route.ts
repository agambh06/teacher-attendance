import { NextResponse } from "next/server";
import { createUserScopedSupabaseClient } from "@/lib/supabase-client";

export const runtime = "nodejs";

function bearerToken(request: Request) {
  const header = request.headers.get("authorization");
  return header?.startsWith("Bearer ") ? header.slice(7) : null;
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const token = bearerToken(request);
  if (!token)
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const client = createUserScopedSupabaseClient(token);
  const { data: userData, error: authError } = await client.auth.getUser(token);
  if (authError || !userData.user)
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const { data, error } = await client
    .from("requests")
    .delete()
    .eq("id", id)
    .eq("owner_id", userData.user.id)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();

  if (error)
    return NextResponse.json({ error: "save_failed" }, { status: 503 });
  if (!data) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
