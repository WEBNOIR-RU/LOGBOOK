import type { User } from "../types";

type NameParts = Pick<User, "givenName" | "surname" | "fullName" | "name">;

/**
 * Initials from given name + surname (ИФ), with fallbacks.
 */
export function getUserInitials(user: NameParts): string {
  const given = user.givenName?.trim() ?? "";
  const surname = user.surname?.trim() ?? "";
  if (given && surname) {
    return `${given[0]!}${surname[0]!}`.toUpperCase();
  }
  if (given) return given[0]!.toUpperCase();
  if (surname) return surname[0]!.toUpperCase();

  const fromFull = (user.fullName || user.name || "")
    .split(/[\s.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
  return fromFull || "?";
}
