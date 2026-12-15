import { appStrings } from "@/features/requests/strings";

export function resolveManagerName(name: string) {
  const canonicalName =
    name === "ליאת בן-חמו" || name === "ליאת בן־חמו" ? "ליאת בן חמו" : name;
  return appStrings.managerNames.find(
    (managerName) => managerName === canonicalName,
  );
}
