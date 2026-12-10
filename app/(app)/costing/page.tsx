import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { getAuthContext } from "@/lib/auth";
import { getLeadPicker } from "@/lib/data/leads";
import { CostingCalculator } from "@/components/costing/costing-calculator";

export const metadata: Metadata = { title: "Costing Calculator" };

export default async function CostingPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const context = await getAuthContext();
  const leads = await getLeadPicker();
  const leadId = typeof params.leadId === "string" ? params.leadId : undefined;
  const costingId = typeof params.costingId === "string" ? params.costingId : undefined;
  return (
    <div className="page-container">
      <PageHeader eyebrow="Sales Tools" title="Costing Calculator" description="Internal manager-style costing. Auto-calculates discounts, cash-out, monthly amortization, and incentives from verified worksheet formulas." />
      <CostingCalculator leads={leads} defaultLeadId={leadId} defaultCostingId={costingId} mpName={context.profile?.full_name?.trim() || context.profile?.email || ""} mpEmail={context.profile?.email ?? ""} mpPhone={context.profile?.phone ?? ""} />
    </div>
  );
}
