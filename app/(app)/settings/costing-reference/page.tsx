import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/shared/page-header";
import { getAuthContext } from "@/lib/auth";
import { ReferenceDataAdmin } from "@/components/costing/reference-data-admin";

export const metadata: Metadata = { title: "Costing Reference Data" };

export default async function CostingReferencePage() {
  const context = await getAuthContext();
  if (!context.isAdmin) redirect("/settings");
  return (
    <div className="page-container">
      <PageHeader eyebrow="Settings" title="Costing Reference Data" description="Admin-only workbook import, validation, and publishing for costing reference data." />
      <ReferenceDataAdmin />
    </div>
  );
}
