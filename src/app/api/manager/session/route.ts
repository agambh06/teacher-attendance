import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  managerCookieName,
  readManagerSessionToken,
} from "@/lib/manager-session";

export const runtime = "nodejs";

export async function GET() {
  const jar = await cookies();
  const manager = readManagerSessionToken(jar.get(managerCookieName)?.value);
  return NextResponse.json({ manager });
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(managerCookieName, "", {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return response;
}
