"use client";

import * as React from "react";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { Spinner } from "@/components/ui/spinner";

type Props = React.ComponentProps<typeof Link> & {
  activeClassName?: string;
  inactiveClassName?: string;
  exact?: boolean;
  showSpinner?: boolean;
  spinnerClassName?: string;
};

export function NavLink({
  href,
  className,
  activeClassName,
  inactiveClassName,
  exact,
  showSpinner = true,
  spinnerClassName,
  children,
  onClick,
  ...props
}: Props) {
  const pathname = usePathname();
  const { pending } = useLinkStatus();
  const hrefPath = typeof href === "string" ? href.split("?")[0] : String(href.pathname ?? "");
  const active = exact ? pathname === hrefPath : pathname === hrefPath || pathname.startsWith(`${hrefPath}/`);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      aria-busy={pending || undefined}
      className={cn(className, active ? activeClassName : inactiveClassName)}
      onClick={onClick}
      {...props}
    >
      {children}
      {showSpinner && pending && !active ? (
        <Spinner size="sm" label="Loading page" className={cn("ml-auto text-current", spinnerClassName)} />
      ) : null}
    </Link>
  );
}
