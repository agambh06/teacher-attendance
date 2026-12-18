export function formatDate(
  value: string,
  includeWeekday = false,
  includeYear = false,
) {
  const date = new Date(`${value}T00:00:00.000Z`);
  return new Intl.DateTimeFormat("he-IL", {
    ...(includeWeekday ? { weekday: "long" as const } : {}),
    day: "numeric",
    month: "long",
    ...(includeYear ? { year: "numeric" as const } : {}),
    timeZone: "UTC",
  }).format(date);
}

export function groupByExitDate<T extends { exit_date: string }>(rows: T[]) {
  const days = new Map<string, T[]>();
  for (const row of rows) {
    const entries = days.get(row.exit_date) ?? [];
    entries.push(row);
    days.set(row.exit_date, entries);
  }
  return [...days.entries()].sort(([left], [right]) =>
    left.localeCompare(right),
  );
}

export function isRequestInHistory(exitDate: string, today: string) {
  return exitDate < today;
}
