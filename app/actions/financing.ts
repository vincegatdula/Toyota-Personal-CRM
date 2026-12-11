"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAuthContext } from "@/lib/auth";
import { financingSchema, formToObject } from "@/lib/validation";
import { actionError, n, type ActionState } from "@/lib/actions-helpers";
import type { FinancingApplication } from "@/types/database";
import { todayISO } from "@/lib/dates";
import { shouldAdvanceStatus } from "@/lib/lead-status";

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

    const values = {
      lead_id: parsed.lead_id,
      date_submitted: parsed.date_submitted ?? null,
      lead_source: parsed.lead_source ?? null,
      preferred_model: parsed.preferred_model ?? null,
      bank: parsed.bank ?? null,
      application_status: parsed.application_status,
      date_approval: parsed.date_approval ?? null,
      approved_dp: parsed.approved_dp ?? null,
      date_released: parsed.date_released ?? null,
      remarks: parsed.remarks ?? null,
    };

    if (parsed.update_master_preferred_model && parsed.preferred_model) {
      let leadUpdate = supabase.from("leads").update({ preferred_model: parsed.preferred_model }).eq("id", parsed.lead_id);
      if (!context.isAdmin) leadUpdate = leadUpdate.eq("owner_id", user.id);
      await leadUpdate;
    }

      if (id) {
        let beforeQuery = supabase
          .from("financing_applications")
          .select("application_status, lead_id")
          .eq("id", id);
        if (!context.isAdmin) beforeQuery = beforeQuery.eq("owner_id", user.id);
        const { data: before } = await beforeQuery.maybeSingle();
        let updateQuery = supabase
          .from("financing_applications")
          .update(values);
        if (!context.isAdmin) updateQuery = updateQuery.eq("owner_id", user.id);
        const { error } = await updateQuery.eq("id", id);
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
        // Financing application status is independent of prospect lifecycle status.;
        redirectTo = "/financing";
      } else {
        const { data, error } = await supabase
          .from("financing_applications")
          .insert({ ...values, owner_id: lead.owner_id })
          .select("id")
          .single();
        if (error || !data) throw new Error(error?.message || "Could not save application");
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
  // Financing application status is independent of prospect lifecycle status.;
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
