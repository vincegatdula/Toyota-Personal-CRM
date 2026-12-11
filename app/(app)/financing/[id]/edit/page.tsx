import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { FinancingForm } from "@/components/financing/form";
import { DeleteForm } from "@/components/shared/delete-form";
import { deleteFinancing } from "@/app/actions/financing";
import { getFinancing, getFinancingBorrowers, getPublishedFinancingBankRates } from "@/lib/data/records";
import { getLeadPicker } from "@/lib/data/leads";
import { getOptions, getVehicleModels } from "@/lib/data/options";
import { getAuthContext } from "@/lib/auth";
import { todayISO } from "@/lib/dates";

export const metadata: Metadata = { title: "Edit financing application" };

export default async function EditFinancingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [record, leads, options, models, borrowers, bankRates, context] = await Promise.all([
    getFinancing(id),
    getLeadPicker(),
    getOptions(),
    getVehicleModels(),
    getFinancingBorrowers(id),
    getPublishedFinancingBankRates(),
    getAuthContext(),
  ]);
  if (!record) notFound();

  return (
    <div className="page-container max-w-3xl">
      <PageHeader
        eyebrow={record.financing_code}
        title="Edit financing application"
        description="Status changes are also written to the prospect's activity timeline. Borrower/amortization details require migration 0011 before saving new fields."
        actions={
          <DeleteForm
            action={deleteFinancing}
            id={record.id}
            label="Delete"
            message={`Delete financing application ${record.financing_code}? This will not delete the prospect or other related records.`}
          />
        }
      />
      <FinancingForm
        record={record}
        leads={leads}
        options={options}
        models={models}
        today={todayISO()}
        mpName={(record as { mp_name?: string | null }).mp_name ?? context.profile?.full_name ?? ""}
        borrowers={borrowers as never[]}
        bankRates={bankRates}
      />
    </div>
  );
}
