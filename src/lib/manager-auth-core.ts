import { createHmac, timingSafeEqual } from "node:crypto";
import { appStrings } from "@/features/requests/strings";

export const managerCookieName = "stay_manager_session";
export const managerSessionSeconds = 60 * 60 * 12;

type ManagerSession = { name: string; expiresAt: number };

function getSigningSecret() {
  const secret = process.env.MANAGER_SESSION_SECRET;
  return secret && secret.length >= 32 ? secret : null;
}

export function verifyManagerAccessCode(code: string) {
  const expected = process.env.MANAGER_ACCESS_CODE;
  if (!expected || expected.length < 12) return false;

  const suppliedBuffer = Buffer.from(code, "utf8");
  const expectedBuffer = Buffer.from(expected, "utf8");
  if (suppliedBuffer.length !== expectedBuffer.length) return false;
  return timingSafeEqual(suppliedBuffer, expectedBuffer);
}

function sign(value: string, secret: string) {
  return createHmac("sha256", secret).update(value).digest("base64url");
}

export function createManagerSessionToken(name: string, now = Date.now()) {
  const secret = getSigningSecret();
  if (
    !secret ||
    !appStrings.managerNames.includes(
      name as (typeof appStrings.managerNames)[number],
    )
  ) {
    return null;
  }

  const payload: ManagerSession = {
    name,
    expiresAt: now + managerSessionSeconds * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${encoded}.${sign(encoded, secret)}`;
}

export function readManagerSessionToken(
  token: string | undefined,
  now = Date.now(),
) {
  const secret = getSigningSecret();
  if (!secret || !token) return null;

  const [encoded, signature, extra] = token.split(".");
  if (!encoded || !signature || extra) return null;

  const expected = Buffer.from(sign(encoded, secret));
  const supplied = Buffer.from(signature);
  if (
    expected.length !== supplied.length ||
    !timingSafeEqual(expected, supplied)
  )
    return null;

  try {
    const payload = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    ) as ManagerSession;
    const allowed = appStrings.managerNames.includes(
      payload.name as (typeof appStrings.managerNames)[number],
    );
    if (
      !allowed ||
      !Number.isFinite(payload.expiresAt) ||
      payload.expiresAt <= now
    )
      return null;
    return { name: payload.name };
  } catch {
    return null;
  }
}
