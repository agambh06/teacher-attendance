import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { appStrings, type RequestStatus } from "@/features/requests/strings";
import {
  managerCookieName,
  readManagerSessionToken,
} from "@/lib/manager-session";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function storageDiagnostic(error: unknown) {
  if (
    error instanceof Error &&
    error.message === "Supabase server configuration is missing"
  ) {
    return "configuration_missing";
  }
  if (typeof error === "object" && error !== null && "code" in error) {
    return `database_${String(error.code)}`;
  }
  return "storage_error";
}

async function getManager() {
  const jar = await cookies();
  return readManagerSessionToken(jar.get(managerCookieName)?.value);
}

export async function GET() {
  const manager = await getManager();
  if (!manager)
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  try {
    const { data, error } = await createSupabaseAdminClient()
      .from("requests")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return NextResponse.json({ requests: data ?? [] });
  } catch (error) {
    console.error("manager_requests_get_failed", {
      name: error instanceof Error ? error.name : "UnknownError",
      message: error instanceof Error ? error.message : String(error),
      code:
        typeof error === "object" && error !== null && "code" in error
          ? String(error.code)
          : undefined,
    });
    return NextResponse.json(
      { error: "storage_unavailable", diagnostic: storageDiagnostic(error) },
      { status: 503 },
    );
  }
}

export async function PATCH(request: Request) {
  const manager = await getManager();
  if (!manager)
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }

  if (!body || typeof body !== "object")
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  const value = body as Record<string, unknown>;
  const id = typeof value.id === "string" ? value.id : "";
  const status = value.status;
  if (
    !id ||
    typeof status !== "string" ||
    !(["pending", "approved", "rejected"] as RequestStatus[]).includes(
      status as RequestStatus,
    )
  ) {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }

  const managerName = manager.name;
  if (
    !appStrings.managerNames.includes(
      managerName as (typeof appStrings.managerNames)[number],
    )
  ) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  try {
    const { data, error } = await createSupabaseAdminClient().rpc(
      "set_request_decision",
      {
        p_request_id: id,
        p_status: status,
        p_manager_name: managerName,
      },
    );
    if (error) throw error;
    return NextResponse.json({ request: data });
  } catch {
    return NextResponse.json({ error: "save_failed" }, { status: 503 });
  }
}

export async function DELETE(request: Request) {
  const manager = await getManager();
  if (!manager)
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }

  const id = body && typeof body === "object" && "id" in body ? body.id : null;
  if (
    typeof id !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  )
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });

  try {
    const { error } = await createSupabaseAdminClient().rpc(
      "set_request_decision",
      {
        p_request_id: id,
        p_status: "deleted",
        p_manager_name: manager.name,
      },
    );
    if (error?.code === "P0002")
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "delete_failed" }, { status: 503 });
  }
}
