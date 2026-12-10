import { NextResponse } from "next/server";
import { appStrings } from "@/features/requests/strings";
import {
  createManagerSessionToken,
  setManagerCookie,
  verifyManagerAccessCode,
} from "@/lib/manager-session";

export const runtime = "nodejs";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }

  if (!body || typeof body !== "object")
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  const value = body as Record<string, unknown>;
  const name = typeof value.name === "string" ? value.name : "";
  const code = typeof value.code === "string" ? value.code : "";
  const allowedManager = appStrings.managerNames.includes(
    name as (typeof appStrings.managerNames)[number],
  );

  if (!allowedManager || !verifyManagerAccessCode(code)) {
    return NextResponse.json({ error: "manager_denied" }, { status: 401 });
  }

  const token = createManagerSessionToken(name);
  if (!token)
    return NextResponse.json(
      { error: "configuration_missing" },
      { status: 503 },
    );

  const response = NextResponse.json({ manager: { name } });
  setManagerCookie(response, token);
  return response;
}
