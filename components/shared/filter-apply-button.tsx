"use client";

import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";

export function FilterApplyButton({ label = "Apply" }: { label?: string }) {
  const { pending } = useFormStatus();
  return <Button type="submit" variant="outline" className="h-10" pending={pending} pendingText={`${label}…`}>{label}</Button>;
}
