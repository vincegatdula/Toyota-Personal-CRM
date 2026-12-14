/* eslint-disable @typescript-eslint/no-explicit-any */
"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAuthContext } from "@/lib/auth";
import { financingSchema, formToObject } from "@/lib/validation";
import { actionError, n, type ActionState } from "@/lib/actions-helpers";
import type { FinancingApplication } from "@/types/database";
import { todayISO } from "@/lib/dates";
import { shouldAdvanceStatus } from "@/lib/lead-status";
import { isMissingFinancingExpansionSchemaError } from "@/lib/financing/schema-compat";
import { calculateAmountFinanced, calculateDownpaymentAmount, calculateMonthlyAmortization } from "@/lib/financing/amortization";

function revalidateFinancing(leadId?: string) {
  revalidatePath("/financing");
  revalidatePath("/dashboard");
  revalidatePath("/reports");
  revalidatePath("/prospects");
  revalidatePath("/pipeline");
  if (leadId) revalidatePath(`/prospects/${leadId}`);
}

function leadStatusForFinancing(status: string) {
  if (status === "Approved") return "Approved";
  if (status === "Released") return "Vehicle Released";
  if (["Application submitted", "Pending documents", "Pending unit", "For assessment"].includes(status)) {
    return "Application Submitted";
  }
  return null;
}

async function syncLeadForFinancing(
  supabase: Awaited<ReturnType<typeof requireAuthContext>>["supabase"],
  userId: string,
  leadId: string,
  ownerId: string,
  financingStatus: string,
  isAdmin: boolean,
) {
  const nextStatus = leadStatusForFinancing(financingStatus);
  if (!nextStatus) return;
  let leadQuery = supabase
    .from("leads")
    .select("pipeline_status")
    .eq("id", leadId);
  if (!isAdmin) leadQuery = leadQuery.eq("owner_id", userId);
  const { data: lead } = await leadQuery.maybeSingle();
  if (!lead || !shouldAdvanceStatus(lead.pipeline_status, nextStatus)) return;
  let updateQuery = supabase
    .from("leads")
    .update({
      pipeline_status: nextStatus,
      lost_at: null,
    })
    .eq("id", leadId);
  if (!isAdmin) updateQuery = updateQuery.eq("owner_id", userId);
  const { error } = await updateQuery;
  if (error) throw new Error(error.message);
  await supabase.from("lead_activities").insert({
    lead_id: leadId,
    owner_id: ownerId,
    activity_type: "Status change",
    activity_at: new Date().toISOString(),
    summary: `Status changed from ${lead.pipeline_status} to ${nextStatus}`,
    created_by: userId,
  });
}

function hasBorrowerData(b: Record<string, unknown> | undefined | null) {
  if (!b) return false;
  const ignored = new Set(["relationship_to_principal", "financing_application_id", "owner_id", "borrower_role", "updated_at", "created_at"]);
  return Object.entries(b).some(([k, v]) => {
    if (ignored.has(k)) return false;
    return v !== undefined && v !== null && String(v).trim() !== "";
  });
}

async function getPublishedBankRates(supabase: Awaited<ReturnType<typeof requireAuthContext>>["supabase"]) {
  // Reuse published costing bank rates (source of AOR). Read-only.
  type AnyQ = { eq: (...a: unknown[]) => AnyQ; order: (...a: unknown[]) => AnyQ; limit: (...a: unknown[]) => AnyQ; maybeSingle: () => Promise<{ data: { id?: string } | null }>; then?: unknown } & Promise<{ data: unknown[] | null }>;
  const db = supabase as unknown as { from: (table: string) => { select: (cols: string) => AnyQ } };
  const versionRes = await db
    .from("costing_reference_versions")
    .select("id")
    .eq("status", "published")
    .order("published_at", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const versionId = (versionRes.data as { id?: string } | null)?.id;
  if (!versionId) return [] as Array<Record<string, unknown>>;
  const ratesRes = await db
    .from("costing_bank_rates")
    .select("id,bank_name,term_months,aor_percent,is_available")
    .eq("version_id", versionId);
  return ((ratesRes.data ?? []) as Array<Record<string, unknown>>);
}

export async function saveFinancing(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const context = await requireAuthContext();
  const { supabase, user } = context;
  let redirectTo: string | null = null;
  try {
    const parsed = financingSchema.parse(formToObject(formData));
    const id = n(formData.get("id"));
    let leadQuery = supabase
      .from("leads")
      .select("id, owner_id")
      .eq("id", parsed.lead_id);
    if (!context.isAdmin) leadQuery = leadQuery.eq("owner_id", user.id);
    const { data: lead } = await leadQuery.maybeSingle();
    if (!lead) throw new Error("That prospect does not exist in your account.");

    // Canonical source value is Prospect.lead_source. Financing form label is "Source of Sale".
    // Keep legacy financing_applications.source_of_sale in sync for backward compatibility.
    const canonicalSource = parsed.lead_source ?? parsed.source_of_sale ?? null;
    const leadUpdates: { lead_source?: string | null } = {};
    // Financing model selection must NOT modify master prospect preferred_model.
    // Update prospect lead_source when the financing form submits the field (including intentional clear).
    const rawForm = formToObject(formData);
    const leadSourceWasSubmitted = Object.prototype.hasOwnProperty.call(rawForm, "lead_source");
    if (leadSourceWasSubmitted) leadUpdates.lead_source = canonicalSource;
    if (Object.keys(leadUpdates).length > 0) {
      let leadUpdate = supabase.from("leads").update(leadUpdates).eq("id", parsed.lead_id);
      if (!context.isAdmin) leadUpdate = leadUpdate.eq("owner_id", user.id);
      const { error: leadUpdateError } = await leadUpdate;
      if (leadUpdateError) throw new Error(leadUpdateError.message);
    }

    const downpaymentAmount = calculateDownpaymentAmount(parsed.unit_price, parsed.downpayment_type ?? null, parsed.downpayment_value);
    const computedAmountFinanced = calculateAmountFinanced(parsed.unit_price, downpaymentAmount);
    const amountFinanced = parsed.amount_financed ?? computedAmountFinanced ?? null;
    const bankRates = await getPublishedBankRates(supabase);
    const amort = calculateMonthlyAmortization({
      unitPrice: parsed.unit_price ?? null,
      downpaymentType: parsed.downpayment_type ?? null,
      downpaymentValue: parsed.downpayment_value ?? null,
      amountFinancedOverride: amountFinanced,
      termMonths: parsed.term_months ?? null,
      bankName: parsed.bank ?? null,
      bankRates,
    });

    // If no applicable rate exists, do not fabricate monthly amortization. Allow save with null amortization.
    const wantsAmortCalc = Boolean(parsed.bank && parsed.term_months && amountFinanced != null);
    void wantsAmortCalc;

    const legacyValues = {
      lead_id: parsed.lead_id,
      date_submitted: parsed.date_submitted ?? null,
      lead_source: canonicalSource,
      preferred_model: parsed.preferred_model ?? null,
      bank: parsed.bank ?? null,
      application_status: parsed.application_status,
      date_approval: parsed.date_approval ?? null,
      approved_dp: parsed.approved_dp ?? null,
      date_released: parsed.date_released ?? null,
      remarks: parsed.remarks ?? null,
    };

    const expandedValues: any = {
      ...legacyValues,
      application_date: parsed.application_date ?? parsed.date_submitted ?? null,
      grm: parsed.grm ?? null,
      mp_name: parsed.mp_name ?? null,
      best_time_to_call: parsed.best_time_to_call ?? null,
      attachments_note: parsed.attachments_note ?? null,
      domain_email: parsed.domain_email ?? null,
      source_of_sale: canonicalSource,
      unit_price: parsed.unit_price ?? null,
      downpayment_value: parsed.downpayment_value ?? null,
      downpayment_type: (parsed.downpayment_type ?? null) as "percentage" | "amount" | null,
      amount_financed: amountFinanced,
      term_months: parsed.term_months ?? null,
      monthly_amortization: wantsAmortCalc ? amort.monthlyAmortization : (parsed.monthly_amortization ?? null),
      amortization_method: wantsAmortCalc ? amort.method : (parsed.amortization_method ?? null),
      amortization_rate_percent: wantsAmortCalc ? amort.aorPercent : (parsed.amortization_rate_percent ?? null),
      amortization_factor: null as number | null,
      amortization_bank_rate_id: wantsAmortCalc ? amort.matchedRateId : (parsed.amortization_bank_rate_id ?? null),
      amortization_calculated_at: wantsAmortCalc ? (amort.monthlyAmortization != null ? new Date().toISOString() : null) : null,
      buyer_type: parsed.buyer_type ?? null,
      purpose_of_buying: parsed.purpose_of_buying ?? null,
      existing_loans: parsed.existing_loans ?? [],
      // Persist only when schema supports (additive migration 0012). Fallback strips on missing column.
      ...(parsed.source_costing_id ? { source_costing_id: parsed.source_costing_id } : {}),
      ...(parsed.source_quotation_id ? { source_quotation_id: parsed.source_quotation_id } : {}),
    };

    const raw = formToObject(formData);
    const pick = (prefix: string, key: string) => {
      const v = raw[`${prefix}_${key}`];
      if (v === undefined || v === null) return null;
      const s = String(v).trim();
      return s === "" ? null : s;
    };
    const pickNum = (prefix: string, key: string) => {
      const v = pick(prefix, key);
      if (v == null) return null;
      const num = Number(String(v).replace(/,/g, ""));
      return Number.isFinite(num) ? num : null;
    };
    const pickInt = (prefix: string, key: string) => {
      const v = pickNum(prefix, key);
      return v == null ? null : Math.floor(v);
    };
    const borrowerPayload = (role: "principal" | "co_borrower") => ({
      financing_application_id: "",
      owner_id: lead.owner_id,
      borrower_role: role,
      relationship_to_principal: role === "co_borrower" ? pick(role, "relationship_to_principal") : null,
      last_name: pick(role, "last_name"),
      first_name: pick(role, "first_name"),
      middle_name: pick(role, "middle_name"),
      contact_number: pick(role, "contact_number"),
      birth_date: pick(role, "birth_date"),
      birth_place: pick(role, "birth_place"),
      citizenship: pick(role, "citizenship"),
      civil_status: pick(role, "civil_status"),
      email_address: pick(role, "email_address"),
      mothers_maiden_name: pick(role, "mothers_maiden_name"),
      complete_home_address: pick(role, "complete_home_address"),
      housing_status: pick(role, "housing_status"),
      telephone_number: pick(role, "telephone_number"),
      number_of_dependents: pickInt(role, "number_of_dependents"),
      years_stayed: pickNum(role, "years_stayed"),
      employer_business_name: pick(role, "employer_business_name"),
      employer_business_address: pick(role, "employer_business_address"),
      business_telephone_number: pick(role, "business_telephone_number"),
      years_with_company: pickNum(role, "years_with_company"),
      position_title: pick(role, "position_title"),
      tin_number: pick(role, "tin_number"),
      sss_gsis_number: pick(role, "sss_gsis_number"),
      monthly_salary_income: pickNum(role, "monthly_salary_income"),
      main_bank_and_branch: pick(role, "main_bank_and_branch"),
      bank_year_opened: pick(role, "bank_year_opened"),
      bank_account_number: pick(role, "bank_account_number"),
      other_source_of_income: pick(role, "other_source_of_income"),
      updated_at: new Date().toISOString(),
    });

    const principalRaw = borrowerPayload("principal") as unknown as Record<string, unknown>;
    const coBorrowerRaw = borrowerPayload("co_borrower") as unknown as Record<string, unknown>;
    const coBorrowerFieldsSubmitted = Object.keys(raw).some((k) => k.startsWith("co_borrower_"));
    const principalData = hasBorrowerData(principalRaw) ? principalRaw : null;
    // Save co-borrower when explicitly enabled or when co-borrower fields were submitted with data.
    // Never save/delete ambiguously when removal is explicitly requested.
    const coBorrowerData = !parsed.remove_co_borrower && (parsed.has_co_borrower || coBorrowerFieldsSubmitted) && hasBorrowerData(coBorrowerRaw)
      ? coBorrowerRaw
      : null;
    const wantsCoBorrowerRemove = Boolean(id && parsed.remove_co_borrower && !parsed.has_co_borrower);

    async function upsertBorrowers(financingApplicationId: string) {
      // Only touch borrowers when migration/schema is present and there is data/change.
      if (principalData) {
        const borrowersDb = supabase as unknown as { from: (t: string) => { upsert: (v: Record<string, unknown>, o: { onConflict: string }) => Promise<{ error: { message?: string } | null }> } };
        const { error } = await borrowersDb.from("financing_borrowers").upsert(
          { ...principalData, financing_application_id: financingApplicationId },
          { onConflict: "financing_application_id,borrower_role" },
        );
        if (error) throw new Error(error.message);
      }
      if (coBorrowerData) {
        const borrowersDb = supabase as unknown as { from: (t: string) => { upsert: (v: Record<string, unknown>, o: { onConflict: string }) => Promise<{ error: { message?: string } | null }> } };
        const { error } = await borrowersDb.from("financing_borrowers").upsert(
          { ...coBorrowerData, financing_application_id: financingApplicationId },
          { onConflict: "financing_application_id,borrower_role" },
        );
        if (error) throw new Error(error.message);
      }
      if (wantsCoBorrowerRemove) {
        const delDb = supabase as unknown as { from: (t: string) => { delete: () => { eq: (c: string, v: string) => { eq: (c: string, v: string) => { eq: (c: string, v: string) => Promise<{ error: { message?: string } | null }> } } } } };
        const base = delDb.from("financing_borrowers").delete().eq("financing_application_id", financingApplicationId).eq("borrower_role", "co_borrower");
        const delRes = context.isAdmin
          ? await (base as unknown as Promise<{ error: { message?: string } | null }>)
          : await base.eq("owner_id", user.id);
        if (delRes.error) throw new Error(delRes.error.message);
      }
    }

      async function stripUnknownSourceCols(values: Record<string, unknown>) {
        const v = { ...values };
        // source reference columns require proposed migration 0012; keep save working pre-migration.
        delete (v as any).source_costing_id;
        delete (v as any).source_quotation_id;
        return v;
      }

      if (id) {
        let beforeQuery = supabase
          .from("financing_applications")
          .select("application_status, lead_id")
          .eq("id", id);
        if (!context.isAdmin) beforeQuery = beforeQuery.eq("owner_id", user.id);
        const { data: before } = await beforeQuery.maybeSingle();

        let updateQuery = supabase.from("financing_applications").update(expandedValues as any);
        if (!context.isAdmin) updateQuery = updateQuery.eq("owner_id", user.id);
        let { error } = await updateQuery.eq("id", id);
        if (error && /source_(costing|quotation)_id/.test(error.message || "")) {
          const fallback = await stripUnknownSourceCols(expandedValues);
          let retry = supabase.from("financing_applications").update(fallback as any);
          if (!context.isAdmin) retry = retry.eq("owner_id", user.id);
          const r2 = await retry.eq("id", id);
          error = r2.error;
        }
        if (error && isMissingFinancingExpansionSchemaError(error.message)) {
          // Backward compat for environments where Phase 1 migration is not applied yet.
          const requiresExpansionSchema = Boolean(
            principalData || coBorrowerData || wantsCoBorrowerRemove ||
            parsed.grm || parsed.mp_name || parsed.best_time_to_call || parsed.attachments_note || parsed.domain_email || parsed.source_of_sale ||
            parsed.application_date ||
            parsed.unit_price != null || parsed.downpayment_value != null || parsed.downpayment_type || amountFinanced != null || parsed.term_months != null ||
            amort.monthlyAmortization != null || parsed.buyer_type || parsed.purpose_of_buying || (parsed.existing_loans?.length ?? 0) > 0
          );
          if (requiresExpansionSchema) {
            throw new Error("Financing form expansion requires database migration 0011_financing_borrower_details.sql to be applied before saving borrower/amortization/expanded fields. Existing core financing fields were not partially saved.");
          }
          let legacyUpdate = supabase.from("financing_applications").update(legacyValues as any);
          if (!context.isAdmin) legacyUpdate = legacyUpdate.eq("owner_id", user.id);
          const legacy = await legacyUpdate.eq("id", id);
          error = legacy.error;
        }
        if (error) throw new Error(error.message);

        if (before && before.application_status !== parsed.application_status) {
          await supabase.from("lead_activities").insert({
            lead_id: parsed.lead_id,
            owner_id: lead.owner_id,
            activity_type: "Financing update",
            activity_at: new Date().toISOString(),
            summary: `Financing status changed from ${before.application_status} to ${parsed.application_status}`,
            created_by: user.id,
          });
        }
        // Financing application status is independent of prospect lifecycle status.
        try {
          await upsertBorrowers(id);
        } catch (e) {
          if (isMissingFinancingExpansionSchemaError(e instanceof Error ? e.message : String(e))) {
            if (principalData || coBorrowerData || wantsCoBorrowerRemove) {
              throw new Error("Application was saved, but borrower details require migration 0011_financing_borrower_details.sql. Please apply migration before saving borrower details.");
            }
          } else {
            const msg = e instanceof Error ? e.message : String(e);
            throw new Error(`Application was saved, but borrower/co-borrower details could not be saved: ${msg}. Please review the borrower fields and save again.`);
          }
        }
        redirectTo = "/financing";
      } else {
        let insertResult = await supabase
          .from("financing_applications")
          .insert({ ...expandedValues, owner_id: lead.owner_id } as any)
          .select("id")
          .single();
        if (insertResult.error && /source_(costing|quotation)_id/.test(insertResult.error.message || "")) {
          const fallback = await stripUnknownSourceCols(expandedValues);
          insertResult = await supabase
            .from("financing_applications")
            .insert({ ...fallback, owner_id: lead.owner_id } as any)
            .select("id")
            .single();
        }
        if (insertResult.error && isMissingFinancingExpansionSchemaError(insertResult.error.message)) {
          const hasExpansionData = Boolean(
            principalData || coBorrowerData ||
            parsed.grm || parsed.mp_name || parsed.best_time_to_call || parsed.attachments_note || parsed.domain_email || parsed.source_of_sale ||
            parsed.unit_price != null || parsed.downpayment_value != null || parsed.downpayment_type || parsed.amount_financed != null || parsed.term_months != null ||
            amort.monthlyAmortization != null || parsed.buyer_type || parsed.purpose_of_buying || (parsed.existing_loans?.length ?? 0) > 0
          );
          if (hasExpansionData) {
            throw new Error("Financing form expansion requires database migration 0011_financing_borrower_details.sql to be applied before saving borrower/amortization/expanded fields. No partial record was saved.");
          }
          insertResult = await supabase
            .from("financing_applications")
            .insert({ ...legacyValues, owner_id: lead.owner_id } as any)
            .select("id")
            .single();
        }
        const { data, error } = insertResult;
        if (error || !data) throw new Error(error?.message || "Could not save application");
        try {
          await upsertBorrowers(data.id);
        } catch (e) {
          if (isMissingFinancingExpansionSchemaError(e instanceof Error ? e.message : String(e))) {
            if (principalData || coBorrowerData) {
              throw new Error(`Application ${data.id} was created, but borrower details require migration 0011_financing_borrower_details.sql. Please apply migration before saving borrower details.`);
            }
          } else {
            const msg = e instanceof Error ? e.message : String(e);
            throw new Error(`Application was created, but borrower/co-borrower details could not be saved: ${msg}. Please reopen the application and save borrower details again.`);
          }
        }
        await supabase.from("lead_activities").insert({
          lead_id: parsed.lead_id,
          owner_id: lead.owner_id,
          activity_type: "Financing update",
          activity_at: new Date().toISOString(),
          summary: `Financing application created (${parsed.application_status})`,
          created_by: user.id,
        });
        await syncLeadForFinancing(
          supabase,
          user.id,
          parsed.lead_id,
          lead.owner_id,
          parsed.application_status,
          context.isAdmin,
        );
        redirectTo = "/financing";
      }
    revalidateFinancing(parsed.lead_id);
  } catch (error) {
    return actionError(error);
  }
  if (redirectTo) redirect(redirectTo);
  return { ok: true };
}

export async function updateFinancingStatus(formData: FormData) {
  const context = await requireAuthContext();
  const { supabase, user } = context;
  const id = n(formData.get("id"));
  const status = n(formData.get("status"));
  if (!id || !status) return;
  let beforeQuery = supabase
    .from("financing_applications")
    .select("application_status, lead_id, owner_id")
    .eq("id", id);
  if (!context.isAdmin) beforeQuery = beforeQuery.eq("owner_id", user.id);
  const { data: before } = await beforeQuery.maybeSingle();
  if (!before || before.application_status === status) return;

  const patch: Partial<FinancingApplication> = { application_status: status };
  if (status === "Released") patch.date_released = todayISO();
  let updateQuery = supabase
    .from("financing_applications")
    .update(patch);
  if (!context.isAdmin) updateQuery = updateQuery.eq("owner_id", user.id);
  await updateQuery.eq("id", id);
  await supabase.from("lead_activities").insert({
    lead_id: before.lead_id,
    owner_id: before.owner_id,
    activity_type: "Financing update",
    activity_at: new Date().toISOString(),
    summary: `Financing status changed from ${before.application_status} to ${status}`,
    created_by: user.id,
  });
  // Financing application status is independent of prospect lifecycle status.
  revalidateFinancing(before.lead_id);
}

export async function deleteFinancing(formData: FormData) {
  const context = await requireAuthContext();
  const { supabase, user } = context;
  const id = n(formData.get("id"));
  if (!id) return;
  let deleteQuery = supabase
    .from("financing_applications")
    .delete()
    .eq("id", id);

  if (!context.isAdmin) {
    deleteQuery = deleteQuery.eq("owner_id", user.id);
  }

  const { data, error } = await deleteQuery
    .select("id, lead_id")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Financing application not found or you do not have access.");
  revalidateFinancing(data.lead_id);
  redirect("/financing");
}
