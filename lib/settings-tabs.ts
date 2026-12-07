export const SETTINGS_TAB_VALUES = ["profile", "lists", "models", "targets", "data", "costing-data"] as const;

export type SettingsTab = (typeof SETTINGS_TAB_VALUES)[number];

export function resolveSettingsTab(tab: string | null | undefined, isAdmin = false): SettingsTab {
  if (tab === "costing-reference") return isAdmin ? "costing-data" : "profile";
  if (tab && (SETTINGS_TAB_VALUES as readonly string[]).includes(tab)) {
    const resolved = tab as SettingsTab;
    if (resolved === "costing-data" && !isAdmin) return "profile";
    return resolved;
  }
  return "profile";
}

export function isUserManagementNavActive(pathname: string) {
  return pathname === "/user-management" || pathname.startsWith("/user-management/");
}

export function isSettingsNavActive(pathname: string) {
  return pathname === "/settings" || pathname.startsWith("/settings/");
}
