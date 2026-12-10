import { NextResponse } from "next/server";
import {
  managerCookieName,
  readManagerSessionToken,
} from "@/lib/manager-session";
import { parseRequestDraft } from "@/lib/request-validation";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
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

  const cookieValue = request.headers
    .get("cookie")
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${managerCookieName}=`))
    ?.slice(managerCookieName.length + 1);
  const manager = readManagerSessionToken(cookieValue);

  if (manager) {
    try {
      const { data, error } = await createSupabaseAdminClient()
        .from("requests")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return NextResponse.json({ requests: data ?? [] });
    } catch {
      return NextResponse.json(
        { error: "storage_unavailable" },
        { status: 503 },
      );
    }
  }

  const { data, error } = await client
    .from("requests")
    .select("*")
    .order("created_at", { ascending: false });
  if (error)
    return NextResponse.json({ error: "storage_unavailable" }, { status: 503 });
  return NextResponse.json({ requests: data ?? [] });
}

export async function POST(request: Request) {
  const token = bearerToken(request);
  if (!token)
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const client = createUserScopedSupabaseClient(token);
  const { data: userData, error: authError } = await client.auth.getUser(token);
  if (authError || !userData.user)
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }

  const draft = parseRequestDraft(body);
  if (!draft)
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });

  const { data, error } = await client
    .from("requests")
    .insert({
      owner_id: userData.user.id,
      teacher: draft.teacher,
      kind: draft.kind,
      covered: draft.covered || null,
      cover_date: draft.coverDate,
      cover_time: draft.coverTime,
      exit_date: draft.exitDate,
      note: draft.note,
    })
    .select("*")
    .single();

  if (error)
    return NextResponse.json({ error: "save_failed" }, { status: 503 });
  return NextResponse.json({ request: data }, { status: 201 });
}
