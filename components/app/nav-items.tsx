"use client";

import { usePathname } from "next/navigation";
import {
  BarChart3,
  Calculator,
  CalendarClock,
  Car,
  FileText,
  KanbanSquare,
  Landmark,
  LayoutDashboard,
  Settings,
  Shield,
  TrendingDown,
  Users,
  type LucideIcon,
} from "lucide-react";
import { NAV_ITEMS, SALES_TOOLS_NAV_ITEMS } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { isSettingsNavActive, isUserManagementNavActive } from "@/lib/settings-tabs";
import { NavLink } from "@/components/shared/nav-link";

const ICONS: Record<string, LucideIcon> = {
  LayoutDashboard,
  Users,
  KanbanSquare,
  Landmark,
  CalendarClock,
  Car,
  TrendingDown,
  BarChart3,
  Settings,
  Shield,
  Calculator,
  FileText,
};

export function NavItems({
  onNavigate,
  className,
  isAdmin,
}: {
  onNavigate?: () => void;
  className?: string;
  isAdmin?: boolean;
}) {
  const pathname = usePathname();

  const items = isAdmin
    ? [
        ...NAV_ITEMS.slice(0, -1),
        { href: "/user-management", label: "User management", icon: "Shield" as const },
        { href: "/settings", label: "Settings", icon: "Settings" as const },
      ]
    : [...NAV_ITEMS];

  const renderItem = (item: { href: string; label: string; icon: string }) => {
    const Icon = ICONS[item.icon] ?? LayoutDashboard;
    const active =
      item.href === "/user-management"
        ? isUserManagementNavActive(pathname)
        : item.href === "/settings"
          ? isSettingsNavActive(pathname)
          : pathname === item.href || pathname.startsWith(`${item.href}/`);
    return (
      <NavLink
        key={`${item.href}-${item.label}`}
        href={item.href}
        onClick={onNavigate}
        className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors"
        activeClassName="bg-secondary text-foreground"
        inactiveClassName="text-muted-foreground hover:bg-secondary/70 hover:text-foreground"
      >
        <Icon className={cn("h-4 w-4 shrink-0", active ? "text-brand" : "text-muted-foreground")} />
        <span className="truncate">{item.label}</span>
      </NavLink>
    );
  };

  return (
    <nav className={cn("flex flex-col gap-0.5", className)}>
      {items.slice(0, -1).map(renderItem)}
      <div className="px-2.5 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground/80">Sales Tools</div>
      {SALES_TOOLS_NAV_ITEMS.map((item) => renderItem(item))}
      <div className="mt-2 border-t border-border pt-2" />
      {items.slice(-1).map(renderItem)}
    </nav>
  );
}
