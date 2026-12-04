"use client";

import * as React from "react";
import { useFormStatus } from "react-dom";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

export function SubmitButton({
  children,
  pendingText,
  pending,
  disabled,
  className,
  ...props
}: ButtonProps & { pendingText?: string; pending?: boolean }) {
  const { pending: formPending } = useFormStatus();
  const isPending = pending ?? formPending;
  return (
    <Button
      {...props}
      disabled={disabled || isPending}
      aria-busy={isPending || undefined}
      className={cn("relative", className)}
    >
      {isPending ? (
        <>
          <Spinner size="sm" label={pendingText || "Loading"} className="text-current" />
          <span>{pendingText || children}</span>
        </>
      ) : (
        children
      )}
    </Button>
  );
}
