import "server-only";

import type { NextResponse } from "next/server";
import {
  createManagerSessionToken,
  managerCookieName,
  managerSessionSeconds,
  readManagerSessionToken,
} from "@/lib/manager-auth-core";

export {
  createManagerSessionToken,
  managerCookieName,
  readManagerSessionToken,
};

export function setManagerCookie(response: NextResponse, token: string) {
  response.cookies.set(managerCookieName, token, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: managerSessionSeconds,
  });
}
