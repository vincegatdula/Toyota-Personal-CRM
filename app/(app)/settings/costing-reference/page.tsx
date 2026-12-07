import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth";

export const metadata: Metadata = { title: "Costing Reference Data" };

export default async function CostingReferencePage() {
  const context = await getAuthContext();
  if (!context.isAdmin) redirect("/settings?tab=profile");
  redirect("/settings?tab=costing-data");
}
