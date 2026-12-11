import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { FinancingForm } from "@/components/financing/form";
import { getLeadPicker } from "@/lib/data/leads";
import { getOptions, getVehicleModels } from "@/lib/data/options";
import { getPublishedFinancingBankRates } from "@/lib/data/records";
import { getAuthContext } from "@/lib/auth";
import { todayISO } from "@/lib/dates";

export const metadata: Metadata = { title: "New financing application" };

export default async function NewFinancingPage({
  searchParams,
}: {
  searchParams: Promise<{ leadId?: string }>;
}) {
  const { leadId } = await searchParams;
  const [leads, options, models, bankRates, context] = await Promise.all([
    getLeadPicker(),
    getOptions(),
    getVehicleModels(),
    getPublishedFinancingBankRates(),
    getAuthContext(),
  ]);

  return (
    <div className="page-container max-w-3xl">
      <PageHeader
        eyebrow="Financing"
        title="New application"
        description="Capture application, borrower, and auto-computed financing details. Monthly amortization uses the configured published bank AOR rate for the selected term."
      />
      <FinancingForm
        leads={leads}
        options={options}
        models={models}
        defaultLeadId={leadId}
        today={todayISO()}
        mpName={context.profile?.full_name ?? ""}
        bankRates={bankRates}
      />
    </div>
  );
}
