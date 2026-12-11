export type ParsedName = { firstName: string; middleName: string; lastName: string; fullName: string };

export function parseProspectName(fullNameRaw: string | null | undefined): ParsedName {
  const fullName = String(fullNameRaw ?? "").trim().replace(/\s+/g, " ");
  if (!fullName) return { firstName: "", middleName: "", lastName: "", fullName: "" };
  const parts = fullName.split(" ").filter(Boolean);
  if (parts.length === 1) return { firstName: parts[0], middleName: "", lastName: "", fullName };
  if (parts.length === 2) return { firstName: parts[0], middleName: "", lastName: parts[1], fullName };

  // Heuristic for common PH format: LAST, FIRST MIDDLE (or LAST FIRST MIDDLE not distinguishable).
  // Preserve original full name; only suggest split.
  const last = parts[parts.length - 1];
  const first = parts[0];
  const middle = parts.slice(1, -1).join(" ");
  // For hyphenated/multi-word last names like "DELA CRUZ" we can't reliably detect without markers.
  // Keep a safe default: first token = first name, last token = last name, middle = rest.
  return { firstName: first, middleName: middle, lastName: last, fullName };
}
