import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { getAuthContext } from "@/lib/auth";
import { getLeadPicker } from "@/lib/data/leads";
import { QuotationGenerator } from "@/components/quotations/quotation-generator";

export const metadata: Metadata = { title: "Quotations" };

export default async function QuotationsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const context = await getAuthContext();
  const leads = await getLeadPicker();
  const leadId = typeof params.leadId === "string" ? params.leadId : undefined;
  const costingId = typeof params.costingId === "string" ? params.costingId : undefined;
  const quotationId = typeof params.quotationId === "string" ? params.quotationId : undefined;
  return (
    <div className="page-container">
      <PageHeader eyebrow="Sales Tools" title="Quotation Generator" description="Generate cash or financing quotations from approved templates. Preview, save, download DOCX, and print/save as PDF in browser." />
      <QuotationGenerator leads={leads} defaultLeadId={leadId} defaultCostingId={costingId} defaultQuotationId={quotationId} mpName={context.profile?.full_name?.trim() || context.profile?.email || ""} mpEmail={context.profile?.email ?? ""} mpPhone={context.profile?.phone ?? ""} />
    </div>
  );
}
