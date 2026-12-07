"use client";

import { useActionState, useMemo, useState } from "react";

import { KeyRound, RefreshCw, Save, ShieldAlert, Trash2, UserMinus, UserPlus, UserRoundCheck } from "lucide-react";
import { adminCreateUser, adminDeleteMonthlyTarget, adminDeleteUser, adminGetUserDependencyCounts, adminGetUserMonthlyTargets, adminSaveTargetForUser, adminSetAccountStatus, adminSetUserPassword, adminTransferUserRecords, adminUpdateUser } from "@/app/actions/admin";
import { initialActionState, type ActionState } from "@/lib/actions-helpers";
import { MONTH_NAMES } from "@/lib/constants";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { AvatarImage } from "@/components/shared/avatar-image";
import type { Profile } from "@/types/database";

type AdminProfile = Profile & { avatar_signed_url?: string | null; account_status?: "active" | "deactivated" | null };

function ActionMessage({ state }: { state: { ok: boolean; error?: string; message?: string } }) {
  if (state.error) return <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-[12px] text-destructive">{state.error}</p>;
  if (state.ok && state.message) return <p className="rounded-lg border border-success/30 bg-success/10 px-3 py-2 text-[12px] text-success">{state.message}</p>;
  return null;
}

export function AdminUsersManager({
  profiles,
  initialYear,
  initialMonth,
  currentUserId,
}: {
  profiles: AdminProfile[];
  initialYear: number;
  initialMonth: number;
  currentUserId: string;
}) {
  const [createState, createAction, createPending] = useActionState(adminCreateUser, initialActionState);
  const [updateState, updateAction, updatePending] = useActionState(adminUpdateUser, initialActionState);
  const [passwordState, passwordAction, passwordPending] = useActionState(adminSetUserPassword, initialActionState);
  const [targetState, targetAction, targetPending] = useActionState(adminSaveTargetForUser, initialActionState);
  const [statusState, statusAction, statusPending] = useActionState(adminSetAccountStatus, initialActionState);
  const [transferState, transferAction, transferPending] = useActionState(adminTransferUserRecords, initialActionState);
  const [deleteState, deleteAction, deletePending] = useActionState(adminDeleteUser, initialActionState);
  const [countsState, countsAction, countsPending] = useActionState(adminGetUserDependencyCounts, initialActionState as ActionState & { counts?: Record<string, number> });
  const [targetsListState, targetsListAction, targetsListPending] = useActionState(adminGetUserMonthlyTargets, initialActionState as ActionState & { targets?: Array<{id:string;year:number;month:number;sales_target:number;financing_target:number;tfs_target:number}> });
  const [deleteTargetState, deleteTargetAction, deleteTargetPending] = useActionState(adminDeleteMonthlyTarget, initialActionState);
  const [selectedId, setSelectedId] = useState(profiles[0]?.id ?? "");
  const selected = useMemo(() => profiles.find((profile) => profile.id === selectedId) ?? profiles[0] ?? null, [profiles, selectedId]);
  const [confirmDelete, setConfirmDelete] = useState("");
  const [confirmDeleteFor, setConfirmDeleteFor] = useState<string>("");
  const effectiveConfirmDelete = confirmDeleteFor === selectedId ? confirmDelete : "";
  const [targetDeleteConfirm, setTargetDeleteConfirm] = useState<string>("");
  const [targetDeleteFor, setTargetDeleteFor] = useState<string>("");
  const counts = (countsState as ActionState & { counts?: Record<string, number> } | undefined)?.counts;
  const totalDeps = counts ? Object.values(counts).reduce((a, b) => a + (Number(b) || 0), 0) : null;
  const isSelectedOwner = selected?.role === "owner";
  const isSelf = selected?.id === currentUserId;
  const isDeactivated = selected?.account_status === "deactivated";

  return (
    <div className="space-y-3">
      <Card>
        <CardHeader>
          <CardTitle>Admin: create account</CardTitle>
          <CardDescription>
            Creates a secure account through the server-side Supabase Admin API. Public invite-only registration remains enabled.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={createAction} className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5"><Label htmlFor="new_full_name">Full name</Label><Input id="new_full_name" name="full_name" /></div>
            <div className="space-y-1.5"><Label htmlFor="new_email">Email</Label><Input id="new_email" name="email" type="email" required /></div>
            <div className="space-y-1.5"><Label htmlFor="new_password">Temporary password</Label><Input id="new_password" name="password" type="password" minLength={8} required /></div>
            <div className="space-y-1.5">
              <Label htmlFor="new_role">Role</Label>
              <Select id="new_role" name="role" defaultValue="user" className="h-9">
                <option value="user">User</option>
                <option value="admin">Administrator</option>
              </Select>
            </div>
            <div className="space-y-1.5"><Label htmlFor="new_phone">Mobile number</Label><Input id="new_phone" name="phone" /></div>
            <div className="space-y-1.5"><Label htmlFor="new_title">Title / position</Label><Input id="new_title" name="title" /></div>
            <div className="sm:col-span-2"><ActionMessage state={createState} /></div>
            <div className="sm:col-span-2 flex justify-end">
              <Button type="submit" size="sm" pending={createPending} pendingText="Creating…"><UserPlus />Create user</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="grid gap-3 lg:grid-cols-[280px_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Users</CardTitle>
            <CardDescription>Manage accounts, roles, profiles, and targets.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-1.5">
            {profiles.map((profile) => (
              <button
                key={profile.id}
                type="button"
                onClick={() => setSelectedId(profile.id)}
                className={`flex w-full items-center gap-2 rounded-lg border px-2.5 py-2 text-left ${selected?.id === profile.id ? "border-brand/40 bg-brand/5" : "border-border hover:bg-secondary/50"}`}
              >
                <AvatarImage name={profile.full_name || profile.email} avatarUrl={profile.avatar_signed_url} className="h-8 w-8 text-[10px]" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12px] font-medium">{profile.full_name || profile.email || profile.id}</span>
                  <span className="block truncate text-[10px] text-muted-foreground">{profile.email || "No email"}</span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <Badge tone={profile.role === "owner" || profile.role === "admin" ? "red" : "neutral"}>{profile.role}</Badge>
                  {profile.account_status === "deactivated" ? <Badge tone="amber">deactivated</Badge> : null}
                </span>
              </button>
            ))}
          </CardContent>
        </Card>

        <div className="space-y-3">
          {selected ? (
            <>
              <Card>
                <CardHeader>
                  <CardTitle>User profile & role</CardTitle>
                  <CardDescription>
                    Changes are applied server-side. The last administrator cannot be demoted.
                    {selected.id === currentUserId ? " You are editing your own account." : ""}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form action={updateAction} key={`user-${selected.id}`} className="grid gap-3 sm:grid-cols-2">
                    <input type="hidden" name="user_id" value={selected.id} />
                    <div className="space-y-1.5"><Label htmlFor="edit_full_name">Full name</Label><Input id="edit_full_name" name="full_name" defaultValue={selected.full_name ?? ""} /></div>
                    <div className="space-y-1.5"><Label htmlFor="edit_email">Email</Label><Input id="edit_email" name="email" type="email" defaultValue={selected.email ?? ""} required /></div>
                    <div className="space-y-1.5"><Label htmlFor="edit_phone">Mobile number</Label><Input id="edit_phone" name="phone" defaultValue={selected.phone ?? ""} /></div>
                    <div className="space-y-1.5"><Label htmlFor="edit_title">Title / position</Label><Input id="edit_title" name="title" defaultValue={selected.title ?? ""} /></div>
                    <div className="space-y-1.5">
                      <Label htmlFor="edit_role">Role</Label>
                      <Select id="edit_role" name="role" defaultValue={selected.role === "owner" ? "admin" : selected.role === "admin" ? "admin" : "user"} className="h-9">
                        <option value="user">User</option>
                        <option value="admin">Administrator</option>
                      </Select>
                    </div>
                    <div className="space-y-1.5"><Label htmlFor="edit_status">Status line</Label><Input id="edit_status" name="status" defaultValue={selected.status ?? ""} /></div>
                    <div className="sm:col-span-2"><ActionMessage state={updateState} /></div>
                    <div className="sm:col-span-2 flex justify-end">
                      <Button type="submit" size="sm" pending={updatePending} pendingText="Saving…"><Save />Save user</Button>
                    </div>
                  </form>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Set password</CardTitle>
                  <CardDescription>Admin-only password reset through the service-role API. Existing passwords are never exposed.</CardDescription>
                </CardHeader>
                <CardContent>
                  <form action={passwordAction} key={`pw-${selected.id}`} className="flex flex-wrap items-end gap-2">
                    <input type="hidden" name="user_id" value={selected.id} />
                    <div className="min-w-[240px] flex-1 space-y-1.5"><Label htmlFor="edit_password">New password</Label><Input id="edit_password" name="password" type="password" minLength={8} required disabled={isSelf || isSelectedOwner} /></div>
                    <Button type="submit" size="sm" variant="outline" pending={passwordPending} pendingText="Updating…" disabled={isSelf || isSelectedOwner}><KeyRound />Update password</Button>
                    <div className="w-full"><ActionMessage state={passwordState} /></div>
                    {isSelf ? <p className="text-[11px] text-muted-foreground">Use your own account settings to change your password.</p> : null}
                  </form>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Account status & record transfer</CardTitle>
                  <CardDescription>Deactivate to block access while preserving history. Transfer owned records before permanent deletion.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={isDeactivated ? "amber" : "green"}>{isDeactivated ? "Deactivated" : "Active"}</Badge>
                    {isSelectedOwner ? <Badge tone="red">Owner protected</Badge> : null}
                    {isSelf ? <Badge tone="neutral">Current account</Badge> : null}
                  </div>
                  <form action={statusAction} className="flex flex-wrap items-center gap-2">
                    <input type="hidden" name="user_id" value={selected.id} />
                    <input type="hidden" name="account_status" value={isDeactivated ? "active" : "deactivated"} />
                    <Button type="submit" size="sm" variant={isDeactivated ? "outline" : "destructive"} pending={statusPending} pendingText="Saving…" disabled={isSelectedOwner || isSelf}>
                      {isDeactivated ? <UserRoundCheck /> : <UserMinus />}
                      {isDeactivated ? "Reactivate account" : "Deactivate account"}
                    </Button>
                    <p className="text-[11px] text-muted-foreground">Deactivated users are signed out/blocked and cannot access CRM data.</p>
                    <div className="w-full"><ActionMessage state={statusState} /></div>
                  </form>

                  <form action={transferAction} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                    <input type="hidden" name="from_user_id" value={selected.id} />
                    <div className="space-y-1.5">
                      <Label htmlFor="transfer_to">Transfer owned records to</Label>
                      <Select id="transfer_to" name="to_user_id" defaultValue="" className="h-9" disabled={isSelectedOwner}>
                        <option value="">Select active user</option>
                        {profiles.filter((p) => p.id !== selected.id && p.account_status !== "deactivated" && p.role !== "owner").map((p) => (
                          <option key={p.id} value={p.id}>{p.full_name || p.email || p.id}</option>
                        ))}
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="transfer_note">Transfer note (optional)</Label>
                      <Input id="transfer_note" name="note" placeholder="Reason / handoff note" disabled={isSelectedOwner} />
                    </div>
                    <Button type="submit" size="sm" variant="outline" pending={transferPending} pendingText="Transferring…" disabled={isSelectedOwner}><RefreshCw />Transfer records</Button>
                    <p className="text-[11px] text-muted-foreground sm:col-span-3">Transfers leads and related CRM records. Historical monthly targets remain with the original owner; audit history is preserved.</p>
                    <div className="sm:col-span-3"><ActionMessage state={transferState} /></div>
                  </form>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2"><ShieldAlert className="h-4 w-4 text-destructive" />Delete account permanently</CardTitle>
                  <CardDescription>Permanent deletion is blocked when related records still exist. This protects customer history and audit references.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <form action={countsAction} className="flex flex-wrap items-center gap-2">
                    <input type="hidden" name="user_id" value={selected.id} />
                    <Button type="submit" size="sm" variant="outline" pending={countsPending} pendingText="Checking…"><RefreshCw />Check dependencies</Button>
                    {counts ? <span className="text-[11px] text-muted-foreground">Related records/references: <strong className="text-foreground">{totalDeps}</strong></span> : null}
                  {counts && Number(counts.monthly_targets ?? 0) > 0 ? <a href="#monthly-targets-admin" className="text-[11px] font-medium text-brand hover:underline">Manage targets</a> : null}
                  </form>
                  {counts ? (
                    <div className="grid gap-1 rounded-lg border border-border bg-muted/20 p-3 text-[11px] text-muted-foreground sm:grid-cols-2">
                      {Object.entries(counts).map(([k,v]) => <div key={k} className="flex items-center justify-between gap-2"><span>{k.replaceAll('_',' ')}</span><span className="font-medium text-foreground">{Number(v) || 0}</span></div>)}
                    </div>
                  ) : null}
                  <form action={deleteAction} className="space-y-2">
                    <input type="hidden" name="user_id" value={selected.id} />
                    <div className="space-y-1.5">
                      <Label htmlFor="confirm_delete_email">Type user email to confirm</Label>
                      <Input id="confirm_delete_email" name="confirm_email" value={effectiveConfirmDelete} onChange={(e) => { setConfirmDeleteFor(selected.id); setConfirmDelete(e.target.value); }} placeholder={selected.email ?? "user@example.com"} disabled={isSelectedOwner || isSelf} />
                    </div>
                    <p className="text-[11px] text-muted-foreground">If dependencies remain, transfer records or deactivate the account instead. Deleting an account does not delete customer records.</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button type="submit" size="sm" variant="destructive" pending={deletePending} pendingText="Deleting…" disabled={isSelectedOwner || isSelf || !selected.email || effectiveConfirmDelete.toLowerCase() !== (selected.email || "").toLowerCase()}>
                        <Trash2 />Delete account permanently
                      </Button>
                    </div>
                    <ActionMessage state={deleteState} />
                  </form>
                </CardContent>
              </Card>

              <Card id="monthly-targets-admin">
                <CardHeader>
                  <CardTitle>Individual monthly targets</CardTitle>
                  <CardDescription>View, add/edit, and delete monthly targets for the selected user. Deleting a target may affect historical target-vs-actual reports but does not delete sales/customer records.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <form action={targetAction} key={`target-${selected.id}`} className="grid gap-3 sm:grid-cols-3">
                    <input type="hidden" name="user_id" value={selected.id} />
                    <div className="space-y-1.5"><Label htmlFor="target_year">Year</Label><Input id="target_year" name="year" type="number" defaultValue={initialYear} min={2000} max={2100} /></div>
                    <div className="space-y-1.5">
                      <Label htmlFor="target_month">Month</Label>
                      <Select id="target_month" name="month" defaultValue={String(initialMonth)} className="h-9">
                        {MONTH_NAMES.map((label, index) => <option key={label} value={index + 1}>{label}</option>)}
                      </Select>
                    </div>
                    <div />
                    <div className="space-y-1.5"><Label htmlFor="admin_sales_target">Sales target</Label><Input id="admin_sales_target" name="sales_target" type="number" min={0} defaultValue={0} /></div>
                    <div className="space-y-1.5"><Label htmlFor="admin_financing_target">Financing target</Label><Input id="admin_financing_target" name="financing_target" type="number" min={0} defaultValue={0} /></div>
                    <div className="space-y-1.5"><Label htmlFor="admin_tfs_target">TFS target</Label><Input id="admin_tfs_target" name="tfs_target" type="number" min={0} defaultValue={0} /></div>
                    <div className="sm:col-span-3"><ActionMessage state={targetState} /></div>
                    <div className="sm:col-span-3 flex justify-end">
                      <Button type="submit" size="sm" pending={targetPending} pendingText="Saving…"><Save />Save user target</Button>
                    </div>
                  </form>

                  <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                    <form action={targetsListAction}>
                      <input type="hidden" name="user_id" value={selected.id} />
                      <Button type="submit" size="sm" variant="outline" pending={targetsListPending} pendingText="Loading…"><RefreshCw />Load targets</Button>
                    </form>
                    <span className="text-[11px] text-muted-foreground">After save/delete, click Load targets / Check dependencies to refresh counts.</span>
                  </div>
                  <ActionMessage state={targetsListState as ActionState} />
                  <ActionMessage state={deleteTargetState} />
                  {(targetsListState as ActionState & { targets?: Array<{id:string;year:number;month:number;sales_target:number;financing_target:number;tfs_target:number}> }).targets?.length ? (
                    <div className="overflow-x-auto rounded-lg border border-border">
                      <table className="w-full text-[12px]">
                        <thead className="bg-muted/40 text-left text-muted-foreground"><tr><th className="px-3 py-2 font-medium">Period</th><th className="px-3 py-2 font-medium">Sales</th><th className="px-3 py-2 font-medium">Financing</th><th className="px-3 py-2 font-medium">TFS</th><th className="px-3 py-2 font-medium">Action</th></tr></thead>
                        <tbody>
                          {((targetsListState as ActionState & { targets?: Array<{id:string;year:number;month:number;sales_target:number;financing_target:number;tfs_target:number}> }).targets ?? []).map((t) => (
                            <tr key={t.id} className="border-t border-border align-top">
                              <td className="px-3 py-2">{MONTH_NAMES[t.month-1]} {t.year}</td>
                              <td className="px-3 py-2">{t.sales_target}</td>
                              <td className="px-3 py-2">{t.financing_target}</td>
                              <td className="px-3 py-2">{t.tfs_target}</td>
                              <td className="px-3 py-2">
                                <form action={deleteTargetAction} className="space-y-2" onSubmit={(e) => {
                                  if (!window.confirm(`Delete monthly target for ${selected.full_name || selected.email || 'this user'} (${MONTH_NAMES[t.month-1]} ${t.year})? This may affect historical target-vs-actual reports but will not delete sales/customer records.`)) e.preventDefault();
                                }}>
                                  <input type="hidden" name="target_id" value={t.id} />
                                  <input type="hidden" name="user_id" value={selected.id} />
                                  <div className="flex flex-wrap items-center gap-2">
                                    <Input name="confirm" value={targetDeleteFor===t.id ? targetDeleteConfirm : ""} onChange={(e)=>{ setTargetDeleteFor(t.id); setTargetDeleteConfirm(e.target.value); }} placeholder="Type DELETE" className="h-8 w-28" />
                                    <Button type="submit" size="sm" variant="destructive" pending={deleteTargetPending} pendingText="Deleting…" disabled={targetDeleteFor!==t.id || targetDeleteConfirm !== 'DELETE'}>Delete</Button>
                                  </div>
                                </form>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="text-[11px] text-muted-foreground">No targets loaded yet. Click “Load targets”.</p>
                  )}
                </CardContent>
              </Card>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
