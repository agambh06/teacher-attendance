import { appStrings, type RequestKind } from "@/features/requests/strings";
import type { RequestDraft } from "@/features/requests/types";

export function isIsoDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

export function todayInJerusalem(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jerusalem",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value]),
  );
  return `${values.year}-${values.month}-${values.day}`;
}

export function parseRequestDraft(input: unknown): RequestDraft | null {
  if (!input || typeof input !== "object") return null;
  const value = input as Record<string, unknown>;
  const teacher = typeof value.teacher === "string" ? value.teacher.trim() : "";
  const covered = typeof value.covered === "string" ? value.covered.trim() : "";
  const kind = value.kind;
  const coverDate = typeof value.coverDate === "string" ? value.coverDate : "";
  const coverTime = typeof value.coverTime === "string" ? value.coverTime : "";
  const exitDate = typeof value.exitDate === "string" ? value.exitDate : "";
  const note = typeof value.note === "string" ? value.note.trim() : "";

  if (teacher.length < 2 || teacher.length > 100) return null;
  if (
    typeof kind !== "string" ||
    !appStrings.kinds.includes(kind as RequestKind)
  )
    return null;
  if (kind !== "איחוד 2 כיתות" && (covered.length < 2 || covered.length > 100))
    return null;
  if (kind === "איחוד 2 כיתות" && covered.length > 100) return null;
  if (
    !isIsoDate(coverDate) ||
    !isIsoDate(exitDate) ||
    exitDate < todayInJerusalem()
  )
    return null;
  if (!(appStrings.lessons as readonly string[]).includes(coverTime))
    return null;
  if (note.length > 1000) return null;

  return {
    teacher,
    kind: kind as RequestKind,
    covered: covered || "",
    coverDate,
    coverTime,
    exitDate,
    note,
  };
}
