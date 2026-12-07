"use server";

import { revalidatePath } from "next/cache";
import { requireCrmAdminContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { actionError, n, type ActionState } from "@/lib/actions-helpers";
import { createAvatarSignedUrl, isAvatarStoragePath } from "@/lib/avatar";
import { adminSetUserRole, normalizeManagedRole } from "@/lib/admin-users";

function revalidateAdmin() {
  revalidatePath("/settings");
  revalidatePath("/", "layout");
  revalidatePath("/dashboard");
  revalidatePath("/reports");
  revalidatePath("/prospects");
  revalidatePath("/financing");
  revalidatePath("/reservations");
  revalidatePath("/releases");
  revalidatePath("/lost-sales");
  revalidatePath("/pipeline");
  revalidatePath("/user-management");
}

function redactEmail(email: string) {
  const [local = "", domain = ""] = email.split("@");
  if (!domain) return "***";
  const head = local.slice(0, 2);
  return `${head}${local.length > 2 ? "***" : ""}@${domain}`;
}

function isInviteOnlyTriggerError(message: string | undefined) {
  return Boolean(message && /registration is invite-only|sqlstate 42501|42501/i.test(message));
}

async function assertNotLastAdminDemotion(targetUserId: string, nextRole: "admin" | "user") {
  if (nextRole === "admin") return;
  const { supabase } = await requireCrmAdminContext();
  const { data: target } = await supabase
    .from("profiles")
    .select("id, role")
    .eq("id", targetUserId)
    .maybeSingle();
  if (!target || (target.role !== "owner" && target.role !== "admin")) return;
  const { count } = await supabase
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .in("role", ["owner", "admin"])
    .neq("id", targetUserId);
  if ((count ?? 0) === 0) {
    throw new Error("Cannot demote the last CRM administrator.");
  }
}

export async function adminCreateUser(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const context = await requireCrmAdminContext();
  let createdInviteId: string | null = null;
  const admin = createAdminClient();
  try {
    const email = n(formData.get("email"))?.toLowerCase();
    const password = n(formData.get("password"));
    const fullName = n(formData.get("full_name"));
    const role = normalizeManagedRole(n(formData.get("role")));
    const phone = n(formData.get("phone"));
    const title = n(formData.get("title"));
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error("Enter a valid email address.");
    }
    if (!password || password.length < 8) {
      throw new Error("Use a password with at least 8 characters.");
    }

    // Compatibility path for invite-only signup trigger:
    // Some Supabase Auth/Admin environments may not expose supplied app_metadata
    // to the BEFORE INSERT trigger on auth.users as raw_app_meta_data. The
    // trigger already supports trusted pending signup_invites, so create or
    // reuse a pending invite for this exact email before createUser(). The
    // trigger consumes it transactionally during auth user creation.
    const { data: existingInvite, error: existingInviteError } = await admin
      .from("signup_invites")
      .select("id, role")
      .ilike("email", email)
      .is("consumed_at", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (existingInviteError) throw new Error(existingInviteError.message);

    if (existingInvite?.id) {
      const { error: updateInviteError } = await admin
        .from("signup_invites")
        .update({
          role,
          note: "Admin-managed account provisioning",
          created_by: context.user.id,
        })
        .eq("id", existingInvite.id)
        .is("consumed_at", null);
      if (updateInviteError) throw new Error(updateInviteError.message);
    } else {
      const { data: invite, error: inviteError } = await admin
        .from("signup_invites")
        .insert({
          email,
          role,
          note: "Admin-managed account provisioning",
          created_by: context.user.id,
        })
        .select("id")
        .single();
      if (inviteError) throw new Error(inviteError.message);
      createdInviteId = invite?.id ?? null;
    }

    // Trusted admin-controlled provisioning. Keep app_metadata in payload for
    // environments where it is available to trigger/auth metadata.
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName || null },
      app_metadata: { crm_role: role },
    });
    if (error) {
      console.error("adminCreateUser: auth.admin.createUser failed", {
        email: redactEmail(email),
        role,
        hasAppMetadata: true,
        status: "status" in error ? error.status : undefined,
        code: "code" in error ? error.code : undefined,
        inviteOnly: isInviteOnlyTriggerError(error.message),
      });
      throw new Error(error.message);
    }
    const userId = data.user?.id;
    if (!userId) throw new Error("Account was not created.");

    try {
      // Use service-role for profile reconciliation to avoid RLS/policy drift
      // across environments and to prevent orphaned auth users on profile failure.
      const { error: profileError } = await admin.from("profiles").upsert({
        id: userId,
        full_name: fullName || null,
        email,
        phone: phone || null,
        title: title || null,
        role,
      });
      if (profileError) throw new Error(profileError.message);
      // Keep trusted auth metadata aligned with the managed CRM role.
      await adminSetUserRole(userId, role);
    } catch (profileError) {
      await admin.auth.admin.deleteUser(userId).catch(() => undefined);
      throw profileError;
    }

    revalidateAdmin();
    return { ok: true, message: "User account created." };
  } catch (error) {
    if (createdInviteId) {
      try {
        await admin
          .from("signup_invites")
          .delete()
          .eq("id", createdInviteId)
          .is("consumed_at", null);
      } catch {
        // best-effort cleanup only
      }
    }
    if (error instanceof Error && isInviteOnlyTriggerError(error.message)) {
      console.error("adminCreateUser: invite-only trigger rejected request", {
        hint: "verify 0006 trigger/app_metadata visibility; pending invite fallback attempted",
      });
    }
    return actionError(error);
  }
}

export async function adminUpdateUser(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const context = await requireCrmAdminContext();
  try {
    const userId = n(formData.get("user_id"));
    if (!userId) throw new Error("User is required.");
    const fullName = n(formData.get("full_name"));
    const email = n(formData.get("email"))?.toLowerCase();
    const phone = n(formData.get("phone"));
    const title = n(formData.get("title"));
    const status = n(formData.get("status"));
    const role = normalizeManagedRole(n(formData.get("role")));
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error("Enter a valid email address.");
    }

    const admin = createAdminClient();
    const { data: target } = await admin.from("profiles").select("id, role, account_status").eq("id", userId).maybeSingle();
    if (!target) throw new Error("User not found.");
    if (target.role === "owner") {
      throw new Error("The owner account cannot be edited through this action.");
    }
    if (userId === context.user.id && role !== "admin") {
      throw new Error("You cannot demote your own account.");
    }

    await assertNotLastAdminDemotion(userId, role);

    const { error: authError } = await admin.auth.admin.updateUserById(userId, {
      email,
      email_confirm: true,
      user_metadata: { full_name: fullName || null },
      app_metadata: { crm_role: role },
    });
    if (authError) throw new Error(authError.message);

    const { error } = await admin
      .from("profiles")
      .update({
        full_name: fullName || null,
        email,
        phone: phone || null,
        title: title || null,
        status: status || null,
        role,
      })
      .eq("id", userId);
    if (error) throw new Error(error.message);

    revalidateAdmin();
    return { ok: true, message: "User updated." };
  } catch (error) {
    return actionError(error);
  }
}

export async function adminSetUserPassword(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const context = await requireCrmAdminContext();
  try {
    const userId = n(formData.get("user_id"));
    const password = n(formData.get("password"));
    if (!userId) throw new Error("User is required.");
    if (userId === context.user.id) throw new Error("Use your own account settings to change your password.");
    if (!password || password.length < 8) {
      throw new Error("Use a password with at least 8 characters.");
    }
    const admin = createAdminClient();
    const { data: target } = await admin.from("profiles").select("id, role").eq("id", userId).maybeSingle();
    if (!target) throw new Error("User not found.");
    if (target.role === "owner") throw new Error("Owner password cannot be changed here.");
    const { error } = await admin.auth.admin.updateUserById(userId, { password });
    if (error) throw new Error(error.message);
    return { ok: true, message: "Password updated." };
  } catch (error) {
    return actionError(error);
  }
}

export async function adminSaveTargetForUser(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireCrmAdminContext();
  try {
    const userId = n(formData.get("user_id"));
    const year = Number(formData.get("year"));
    const month = Number(formData.get("month"));
    const salesTarget = Math.max(0, Math.floor(Number(formData.get("sales_target") ?? 0)));
    const financingTarget = Math.max(0, Math.floor(Number(formData.get("financing_target") ?? 0)));
    const tfsTarget = Math.max(0, Math.floor(Number(formData.get("tfs_target") ?? 0)));
    if (!userId) throw new Error("User is required.");
    if (!Number.isFinite(year) || year < 2000 || year > 2100 || !Number.isFinite(month) || month < 1 || month > 12) {
      throw new Error("Invalid target period.");
    }

    const admin = createAdminClient();
    const { data: targetUser } = await admin
      .from("profiles")
      .select("id")
      .eq("id", userId)
      .maybeSingle();
    if (!targetUser?.id) throw new Error("User not found.");

    const { data: existing } = await admin
      .from("monthly_targets")
      .select("id")
      .eq("owner_id", userId)
      .eq("year", year)
      .eq("month", month)
      .maybeSingle();

    const values = { sales_target: salesTarget, financing_target: financingTarget, tfs_target: tfsTarget };
    if (existing?.id) {
      const { error } = await admin.from("monthly_targets").update(values).eq("id", existing.id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await admin.from("monthly_targets").insert({ owner_id: userId, year, month, ...values });
      if (error) throw new Error(error.message);
    }
    revalidateAdmin();
    return { ok: true, message: "User target saved." };
  } catch (error) {
    return actionError(error);
  }
}

export async function adminDeleteMonthlyTarget(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const context = await requireCrmAdminContext();
  try {
    const targetId = n(formData.get("target_id"));
    const userId = n(formData.get("user_id"));
    const confirm = n(formData.get("confirm"));
    if (!targetId) throw new Error("Target is required.");
    if (confirm !== "DELETE") throw new Error("Type DELETE to confirm target deletion.");
    const admin = createAdminClient();
    const { data: target } = await admin.from("monthly_targets").select("id, owner_id, year, month").eq("id", targetId).maybeSingle();
    if (!target) throw new Error("Target not found.");
    if (userId && target.owner_id !== userId) throw new Error("Target does not belong to the selected user.");
    const { error } = await admin.from("monthly_targets").delete().eq("id", targetId);
    if (error) throw new Error(error.message);
    try {
      await admin.from("audit_logs").insert({
        owner_id: context.user.id,
        table_name: "monthly_targets",
        record_id: targetId,
        record_code: `${target.year}-${String(target.month).padStart(2,"0")}`,
        action: "delete_monthly_target",
        old_data: target,
        new_data: { deleted: true },
        changed_by: context.user.id,
      });
    } catch { /* best effort */ }
    revalidateAdmin();
    return { ok: true, message: "Monthly target deleted." };
  } catch (error) {
    return actionError(error);
  }
}

export async function adminGetUserMonthlyTargets(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState & { targets?: Array<{id:string;year:number;month:number;sales_target:number;financing_target:number;tfs_target:number}> }> {
  await requireCrmAdminContext();
  try {
    const userId = n(formData.get("user_id"));
    if (!userId) throw new Error("User is required.");
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("monthly_targets")
      .select("id, year, month, sales_target, financing_target, tfs_target")
      .eq("owner_id", userId)
      .order("year", { ascending: false })
      .order("month", { ascending: false })
      .limit(60);
    if (error) throw new Error(error.message);
    return { ok: true, targets: (data ?? []) as Array<{id:string;year:number;month:number;sales_target:number;financing_target:number;tfs_target:number}> };
  } catch (error) {
    return actionError(error);
  }
}

export async function getAdminProfilesWithAvatars() {
  await requireCrmAdminContext();
  const { supabase } = await requireCrmAdminContext();
  const { data, error } = await supabase.from("profiles").select("*").order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  const profiles = data ?? [];
  return Promise.all(
    profiles.map(async (profile) => ({
      ...profile,
      avatar_signed_url: isAvatarStoragePath(profile.avatar_url)
        ? await createAvatarSignedUrl(profile.avatar_url, profile.id)
        : profile.avatar_url,
    })),
  );
}

export async function adminReassignLead(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const { supabase } = await requireCrmAdminContext();
  try {
    const leadId = n(formData.get("lead_id"));
    const newOwnerId = n(formData.get("new_owner_id"));
    const note = n(formData.get("note"));
    if (!leadId) throw new Error("Lead is required.");
    if (!newOwnerId) throw new Error("Select a user to assign this lead to.");

    const { data, error } = await (supabase as unknown as { rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }> }).rpc("admin_reassign_lead", {
      p_lead_id: leadId,
      p_new_owner_id: newOwnerId,
      p_note: note,
    });
    if (error) throw new Error(error.message);

    revalidateAdmin();
    revalidatePath(`/prospects/${leadId}`);
    const changed = Boolean(data && typeof data === "object" && "changed" in data && (data as { changed?: boolean }).changed);
    return {
      ok: true,
      message: changed ? "Lead reassigned successfully." : "Lead is already assigned to that user.",
    };
  } catch (error) {
    return actionError(error);
  }
}

async function getDependencyCounts(userId: string) {
  const admin = createAdminClient();
  const { data, error } = await (admin as unknown as { rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: Record<string, number> | null; error: { message: string } | null }> }).rpc(
    "admin_user_dependency_counts",
    { p_user_id: userId },
  );
  if (!error) return (data ?? {}) as Record<string, number>;
  // Fallback when migration 0008 not yet applied: direct counts via service role.
  const tables = [
    ["leads", "owner_id"],
    ["lead_activities", "owner_id"],
    ["financing_applications", "owner_id"],
    ["reservations", "owner_id"],
    ["vehicle_releases", "owner_id"],
    ["lost_sales", "owner_id"],
    ["monthly_targets", "owner_id"],
    ["app_settings", "owner_id"],
    ["import_batches", "owner_id"],
    ["audit_logs", "owner_id"],
    ["costings", "owner_id"],
    ["quotations", "owner_id"],
  ] as const;
  const counts: Record<string, number> = {};
  for (const [table, col] of tables) {
    const res = await admin.from(table).select("id", { count: "exact", head: true }).eq(col, userId);
    counts[table] = res.count ?? 0;
  }
  const changed = await admin.from("audit_logs").select("id", { count: "exact", head: true }).eq("changed_by", userId);
  counts.audit_logs_changed = changed.count ?? 0;
  const createdActs = await admin.from("lead_activities").select("id", { count: "exact", head: true }).eq("created_by", userId);
  counts.created_activities = createdActs.count ?? 0;
  return counts;
}

function hasBlockingDependencies(counts: Record<string, number>) {
  const blockingKeys = [
    "leads","lead_activities","financing_applications","reservations","vehicle_releases","lost_sales",
    "monthly_targets","app_settings","import_batches","audit_logs_owned","audit_logs","audit_logs_changed","created_activities","costings","quotations",
  ];
  return blockingKeys.some((k) => (counts[k] ?? 0) > 0);
}

export async function adminGetUserDependencyCounts(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState & { counts?: Record<string, number> }> {
  await requireCrmAdminContext();
  try {
    const userId = n(formData.get("user_id"));
    if (!userId) throw new Error("User is required.");
    const counts = await getDependencyCounts(userId);
    return { ok: true, counts };
  } catch (error) {
    return actionError(error);
  }
}

export async function adminSetAccountStatus(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const context = await requireCrmAdminContext();
  try {
    const userId = n(formData.get("user_id"));
    const next = n(formData.get("account_status"));
    if (!userId) throw new Error("User is required.");
    if (next !== "active" && next !== "deactivated") throw new Error("Invalid account status.");
    if (userId === context.user.id) throw new Error("You cannot deactivate your own account.");
    const admin = createAdminClient();
    const { data: target } = await admin.from("profiles").select("id, role, email").eq("id", userId).maybeSingle();
    if (!target) throw new Error("User not found.");
    if (target.role === "owner") throw new Error("The owner account cannot be deactivated.");

    // Prevent admin lockout by deactivating last active admin.
    if (next === "deactivated" && (target.role === "admin")) {
      const { count } = await admin
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .in("role", ["owner", "admin"])
        .neq("id", userId)
        .or("account_status.eq.active,account_status.is.null");
      if ((count ?? 0) === 0) throw new Error("Cannot deactivate the last active administrator.");
    }

    const { error: profileError } = await admin
      .from("profiles")
      .update({
        account_status: next,
        deactivated_at: next === "deactivated" ? new Date().toISOString() : null,
        deactivated_by: next === "deactivated" ? context.user.id : null,
      })
      .eq("id", userId);
    if (profileError) throw new Error(profileError.message);

    // Best-effort auth-level enforcement.
    const banDuration = next === "deactivated" ? "876000h" : "none";
    await admin.auth.admin.updateUserById(userId, { ban_duration: banDuration }).catch(() => undefined);

    try {
      await admin.from("audit_logs").insert({
        owner_id: context.user.id,
        table_name: "profiles",
        record_id: userId,
        record_code: target.email,
        action: next === "deactivated" ? "deactivate_user" : "reactivate_user",
        old_data: { account_status: next === "deactivated" ? "active" : "deactivated" },
        new_data: { account_status: next },
        changed_by: context.user.id,
      });
    } catch { /* audit table may not be available in all envs */ }

    revalidateAdmin();
    return { ok: true, message: next === "deactivated" ? "User deactivated." : "User reactivated." };
  } catch (error) {
    return actionError(error);
  }
}

export async function adminTransferUserRecords(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const context = await requireCrmAdminContext();
  try {
    const fromUserId = n(formData.get("from_user_id"));
    const toUserId = n(formData.get("to_user_id"));
    const note = n(formData.get("note"));
    if (!fromUserId || !toUserId) throw new Error("Source and target users are required.");
    if (fromUserId === toUserId) throw new Error("Choose a different target user.");
    const admin = createAdminClient();
    const { data: source } = await admin.from("profiles").select("id, role").eq("id", fromUserId).maybeSingle();
    if (!source) throw new Error("Source user not found.");
    if (source.role === "owner") throw new Error("Owner records cannot be transferred by this action.");

    const { error: transferRpcError } = await (admin as unknown as { rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: Record<string, number> | null; error: { message: string } | null }> }).rpc(
      "admin_transfer_user_records",
      { p_from_user_id: fromUserId, p_to_user_id: toUserId, p_note: note },
    );
    if (transferRpcError) {
      // Fallback when RPC missing: transfer core CRM tables only.
      const tables = ["leads","lead_activities","financing_applications","reservations","vehicle_releases","lost_sales","app_settings","import_batches","costings","quotations"] as const;
      for (const table of tables) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const res = await (admin as unknown as { from: (t: string) => any }).from(table).update({ owner_id: toUserId }).eq("owner_id", fromUserId);
        if (res.error) {
          if ((res.error.message || "").toLowerCase().includes("does not exist")) continue;
          throw new Error(`Transfer failed on ${table}: ${res.error.message}`);
        }
      }
      try {
        await admin.from("audit_logs").insert({
          owner_id: context.user.id,
          table_name: "profiles",
          record_id: fromUserId,
          action: "transfer_user_records_fallback",
          old_data: { from_user_id: fromUserId },
          new_data: { to_user_id: toUserId, note },
          changed_by: context.user.id,
        });
      } catch { /* ignore */ }
      revalidateAdmin();
      return { ok: true, message: "Owned records transferred. Review monthly targets/audit dependencies before deletion." };
    }

    // Best-effort for new tables when RPC predates migration update.
    for (const table of ["costings", "quotations"] as const) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      try { await (admin as unknown as { from: (t: string) => any }).from(table).update({ owner_id: toUserId }).eq("owner_id", fromUserId); } catch { /* ignore */ }
    }
    revalidateAdmin();
    return { ok: true, message: "Owned records transferred successfully." };
  } catch (error) {
    return actionError(error);
  }
}

export async function adminDeleteUser(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const context = await requireCrmAdminContext();
  try {
    const userId = n(formData.get("user_id"));
    const confirmEmail = n(formData.get("confirm_email"))?.toLowerCase();
    if (!userId) throw new Error("User is required.");
    if (userId === context.user.id) throw new Error("You cannot delete your own account.");
    const admin = createAdminClient();
    const { data: target } = await admin.from("profiles").select("id, role, email, full_name").eq("id", userId).maybeSingle();
    if (!target) throw new Error("User not found.");
    if (target.role === "owner") throw new Error("The owner account cannot be deleted.");
    if (!target.email) throw new Error("Target account email is missing; deletion blocked.");
    if (!confirmEmail || confirmEmail !== target.email.toLowerCase()) {
      throw new Error("Type the target user's email address exactly to confirm deletion.");
    }

    // Protect last active admin.
    if (target.role === "admin") {
      const { count } = await admin
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .in("role", ["owner", "admin"])
        .neq("id", userId)
        .or("account_status.eq.active,account_status.is.null");
      if ((count ?? 0) === 0) throw new Error("Cannot delete the last active administrator.");
    }

    const counts = await getDependencyCounts(userId);
    if (hasBlockingDependencies(counts)) {
      const total = Object.values(counts).reduce((a, b) => a + (Number(b) || 0), 0);
      throw new Error(
        `Cannot permanently delete this account because ${total} related record/reference(s) still exist. Transfer owned records and resolve dependencies, or deactivate the account to preserve history.`,
      );
    }

    // Record audit before removal where possible (may be blocked if no self-owned row desired; best effort).
    try {
      await admin.from("audit_logs").insert({
        owner_id: context.user.id,
        table_name: "profiles",
        record_id: userId,
        record_code: target.email,
        action: "delete_user",
        old_data: { email: target.email, full_name: target.full_name, role: target.role },
        new_data: { deleted: true },
        changed_by: context.user.id,
      });
    } catch { /* best effort */ }

    // Remove profile row first if no blocking refs; then auth user.
    await admin.from("profiles").delete().eq("id", userId);
    const { error } = await admin.auth.admin.deleteUser(userId);
    if (error) throw new Error(error.message);

    revalidateAdmin();
    return { ok: true, message: "User account permanently deleted." };
  } catch (error) {
    return actionError(error);
  }
}
