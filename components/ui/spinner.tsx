import { cn } from "@/lib/utils";

const sizeClasses = {
  sm: "h-4 w-4 border-[2px]",
  md: "h-5 w-5 border-[2px]",
  lg: "h-7 w-7 border-[2.5px]",
} as const;

export function Spinner({
  className,
  size = "sm",
  label = "Loading",
}: {
  className?: string;
  size?: "sm" | "md" | "lg";
  label?: string;
}) {
  return (
    <span
      role="status"
      aria-label={label}
      className={cn("inline-flex shrink-0 items-center justify-center", className)}
    >
      <span
        aria-hidden="true"
        className={cn(
          "rounded-full border-current/25 border-t-current animate-spin motion-reduce:animate-none",
          sizeClasses[size],
        )}
        style={{ animationDuration: "900ms" }}
      />
      <span className="sr-only">{label}</span>
    </span>
  );
}
