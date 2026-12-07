-- ============================================================================
-- 0008_account_status_and_user_admin_ops.sql
--
-- Additive admin/user lifecycle support:
-- - account_status for reversible deactivation (profile.status remains the
--   existing "status line"/availability text field used by the UI).
-- - transactional bulk record transfer for all CRM records owned by a user.
-- - audit-friendly helper for admin ownership transfer.
--
-- Does not delete customer data. Does not rewrite prior migrations.
-- ============================================================================

alter table public.profiles
  add column if not exists account_status text not null default 'active';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_account_status_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_account_status_check
      check (account_status in ('active', 'deactivated'));
  end if;
end $$;

alter table public.profiles
  add column if not exists deactivated_at timestamptz;

alter table public.profiles
  add column if not exists deactivated_by uuid references public.profiles (id) on delete set null;

create index if not exists profiles_account_status_idx on public.profiles (account_status);

-- Prevent deactivated users from continuing via RLS-backed data access.
-- Admins retain access through existing admin policies.
-- We keep this additive and narrow: only authenticated role policies are altered
-- by recreating owner/self policies to require active account.
create or replace function public.is_active_crm_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and coalesce(account_status, 'active') = 'active'
  );
$$;

revoke all on function public.is_active_crm_user() from public;
grant execute on function public.is_active_crm_user() to authenticated;

-- Update self profile policies: users can read own profile (needed to detect deactivation), but only active users can update.
drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles
  for select to authenticated
  using (id = auth.uid());

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = auth.uid() and public.is_active_crm_user())
  with check (id = auth.uid() and public.is_active_crm_user());

-- Keep insert policy as previously defined (signup/bootstrap paths); no delete policy.

-- Owner-record policies: require active account.
-- Leads
DROP POLICY IF EXISTS leads_owner_select ON public.leads;
CREATE POLICY leads_owner_select ON public.leads
  FOR SELECT TO authenticated USING (owner_id = auth.uid() AND public.is_active_crm_user());
DROP POLICY IF EXISTS leads_owner_insert ON public.leads;
CREATE POLICY leads_owner_insert ON public.leads
  FOR INSERT TO authenticated WITH CHECK (owner_id = auth.uid() AND public.is_active_crm_user());
DROP POLICY IF EXISTS leads_owner_update ON public.leads;
CREATE POLICY leads_owner_update ON public.leads
  FOR UPDATE TO authenticated USING (owner_id = auth.uid() AND public.is_active_crm_user()) WITH CHECK (owner_id = auth.uid() AND public.is_active_crm_user());

-- Activities
DROP POLICY IF EXISTS activities_owner_all ON public.lead_activities;
CREATE POLICY activities_owner_all ON public.lead_activities
  FOR ALL TO authenticated USING (owner_id = auth.uid() AND public.is_active_crm_user()) WITH CHECK (owner_id = auth.uid() AND public.is_active_crm_user());

-- Financing
DROP POLICY IF EXISTS financing_owner_all ON public.financing_applications;
CREATE POLICY financing_owner_all ON public.financing_applications
  FOR ALL TO authenticated USING (owner_id = auth.uid() AND public.is_active_crm_user()) WITH CHECK (owner_id = auth.uid() AND public.is_active_crm_user());

-- Reservations
DROP POLICY IF EXISTS reservations_owner_all ON public.reservations;
CREATE POLICY reservations_owner_all ON public.reservations
  FOR ALL TO authenticated USING (owner_id = auth.uid() AND public.is_active_crm_user()) WITH CHECK (owner_id = auth.uid() AND public.is_active_crm_user());

-- Releases
DROP POLICY IF EXISTS releases_owner_all ON public.vehicle_releases;
CREATE POLICY releases_owner_all ON public.vehicle_releases
  FOR ALL TO authenticated USING (owner_id = auth.uid() AND public.is_active_crm_user()) WITH CHECK (owner_id = auth.uid() AND public.is_active_crm_user());

-- Lost sales
DROP POLICY IF EXISTS lost_sales_owner_all ON public.lost_sales;
CREATE POLICY lost_sales_owner_all ON public.lost_sales
  FOR ALL TO authenticated USING (owner_id = auth.uid() AND public.is_active_crm_user()) WITH CHECK (owner_id = auth.uid() AND public.is_active_crm_user());

-- Monthly targets (self)
DROP POLICY IF EXISTS targets_read ON public.monthly_targets;
CREATE POLICY targets_read ON public.monthly_targets
  FOR SELECT TO authenticated USING ((owner_id = auth.uid() AND public.is_active_crm_user()) OR (owner_id is null AND public.is_active_crm_user()));
DROP POLICY IF EXISTS targets_write ON public.monthly_targets;
CREATE POLICY targets_write ON public.monthly_targets
  FOR ALL TO authenticated USING (owner_id = auth.uid() AND public.is_active_crm_user()) WITH CHECK (owner_id = auth.uid() AND public.is_active_crm_user());

-- App settings
DROP POLICY IF EXISTS settings_owner_all ON public.app_settings;
CREATE POLICY settings_owner_all ON public.app_settings
  FOR ALL TO authenticated USING (owner_id = auth.uid() AND public.is_active_crm_user()) WITH CHECK (owner_id = auth.uid() AND public.is_active_crm_user());

-- Audit logs read own (active)
DROP POLICY IF EXISTS audit_read_own ON public.audit_logs;
CREATE POLICY audit_read_own ON public.audit_logs
  FOR SELECT TO authenticated USING (owner_id = auth.uid() AND public.is_active_crm_user());

-- Import batches
DROP POLICY IF EXISTS import_owner_all ON public.import_batches;
CREATE POLICY import_owner_all ON public.import_batches
  FOR ALL TO authenticated USING (owner_id = auth.uid() AND public.is_active_crm_user()) WITH CHECK (owner_id = auth.uid() AND public.is_active_crm_user());

-- Dropdown options: require active user for own-row mutations/reads as before.
DROP POLICY IF EXISTS dropdown_read ON public.dropdown_options;
CREATE POLICY dropdown_read ON public.dropdown_options
  FOR SELECT TO authenticated
  USING (public.is_active_crm_user() AND (owner_id is null or owner_id = auth.uid() or public.is_crm_admin()));
DROP POLICY IF EXISTS dropdown_insert_own ON public.dropdown_options;
CREATE POLICY dropdown_insert_own ON public.dropdown_options
  FOR INSERT TO authenticated
  WITH CHECK (public.is_active_crm_user() AND owner_id = auth.uid() and is_system = false);
DROP POLICY IF EXISTS dropdown_update_own ON public.dropdown_options;
CREATE POLICY dropdown_update_own ON public.dropdown_options
  FOR UPDATE TO authenticated
  USING (public.is_active_crm_user() AND owner_id = auth.uid() and is_system = false)
  WITH CHECK (public.is_active_crm_user() AND owner_id = auth.uid() and is_system = false);
DROP POLICY IF EXISTS dropdown_delete_own ON public.dropdown_options;
CREATE POLICY dropdown_delete_own ON public.dropdown_options
  FOR DELETE TO authenticated
  USING (public.is_active_crm_user() AND owner_id = auth.uid() and is_system = false);

-- Vehicle models read still available to authenticated active users; admin write policy remains.
DROP POLICY IF EXISTS models_read ON public.vehicle_models;
CREATE POLICY models_read ON public.vehicle_models
  FOR SELECT TO authenticated USING (public.is_active_crm_user() or public.is_crm_admin());

-- Bulk transfer of all records owned by one user to another.
-- Preserves historical audit/created_by/attribution columns; only ownership/assignment is moved.
create or replace function public.admin_transfer_user_records(
  p_from_user_id uuid,
  p_to_user_id uuid,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_from record;
  v_to record;
  v_leads int := 0;
  v_activities int := 0;
  v_financing int := 0;
  v_reservations int := 0;
  v_releases int := 0;
  v_lost int := 0;
  v_settings int := 0;
  v_imports int := 0;
  v_targets int := 0;
begin
  if v_actor is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;
  if not public.is_crm_admin() then
    raise exception 'Only CRM administrators can transfer records.' using errcode = '42501';
  end if;
  if p_from_user_id is null or p_to_user_id is null then
    raise exception 'Source and target users are required.' using errcode = '22023';
  end if;
  if p_from_user_id = p_to_user_id then
    raise exception 'Source and target users must be different.' using errcode = '22023';
  end if;

  select id, role, full_name, email, coalesce(account_status,'active') as account_status
    into v_from from public.profiles where id = p_from_user_id for update;
  if v_from.id is null then
    raise exception 'Source user profile not found.' using errcode = 'P0002';
  end if;
  if v_from.role = 'owner' then
    raise exception 'Owner account records cannot be transferred by this operation.' using errcode = '42501';
  end if;

  select id, role, full_name, email, coalesce(account_status,'active') as account_status
    into v_to from public.profiles where id = p_to_user_id;
  if v_to.id is null then
    raise exception 'Target user profile not found.' using errcode = 'P0002';
  end if;
  if v_to.account_status <> 'active' then
    raise exception 'Target user must be active.' using errcode = '42501';
  end if;

  update public.leads set owner_id = p_to_user_id, updated_at = now() where owner_id = p_from_user_id;
  get diagnostics v_leads = row_count;
  update public.lead_activities set owner_id = p_to_user_id where owner_id = p_from_user_id;
  get diagnostics v_activities = row_count;
  update public.financing_applications set owner_id = p_to_user_id where owner_id = p_from_user_id;
  get diagnostics v_financing = row_count;
  update public.reservations set owner_id = p_to_user_id where owner_id = p_from_user_id;
  get diagnostics v_reservations = row_count;
  update public.vehicle_releases set owner_id = p_to_user_id where owner_id = p_from_user_id;
  get diagnostics v_releases = row_count;
  update public.lost_sales set owner_id = p_to_user_id where owner_id = p_from_user_id;
  get diagnostics v_lost = row_count;
  -- Historical monthly targets remain with original owner by default; do not transfer.
  -- App settings/import batches are operational records; transfer only when explicitly desired.
  update public.app_settings set owner_id = p_to_user_id where owner_id = p_from_user_id;
  get diagnostics v_settings = row_count;
  update public.import_batches set owner_id = p_to_user_id where owner_id = p_from_user_id;
  get diagnostics v_imports = row_count;
  select count(*) into v_targets from public.monthly_targets where owner_id = p_from_user_id;

  insert into public.audit_logs (owner_id, table_name, record_id, record_code, action, old_data, new_data, changed_by)
  values (
    p_to_user_id,
    'profiles',
    p_from_user_id::text,
    coalesce(v_from.email, v_from.full_name),
    'transfer_user_records',
    jsonb_build_object('from_user_id', p_from_user_id, 'from_email', v_from.email),
    jsonb_build_object(
      'to_user_id', p_to_user_id,
      'to_email', v_to.email,
      'note', nullif(trim(coalesce(p_note,'')), ''),
      'counts', jsonb_build_object(
        'leads', v_leads,
        'lead_activities', v_activities,
        'financing_applications', v_financing,
        'reservations', v_reservations,
        'vehicle_releases', v_releases,
        'lost_sales', v_lost,
        'app_settings', v_settings,
        'import_batches', v_imports,
        'monthly_targets_remaining', v_targets
      )
    ),
    v_actor
  );

  return jsonb_build_object(
    'ok', true,
    'from_user_id', p_from_user_id,
    'to_user_id', p_to_user_id,
    'counts', jsonb_build_object(
      'leads', v_leads,
      'lead_activities', v_activities,
      'financing_applications', v_financing,
      'reservations', v_reservations,
      'vehicle_releases', v_releases,
      'lost_sales', v_lost,
      'app_settings', v_settings,
      'import_batches', v_imports,
      'monthly_targets_remaining', v_targets
    )
  );
end;
$$;

revoke all on function public.admin_transfer_user_records(uuid, uuid, text) from public;
grant execute on function public.admin_transfer_user_records(uuid, uuid, text) to authenticated;

-- Summary counts for admin delete/deactivate decisions.
create or replace function public.admin_user_dependency_counts(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
begin
  if v_actor is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;
  if not public.is_crm_admin() then
    raise exception 'Only CRM administrators can view dependency counts.' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'leads', (select count(*) from public.leads where owner_id = p_user_id),
    'lead_activities', (select count(*) from public.lead_activities where owner_id = p_user_id),
    'financing_applications', (select count(*) from public.financing_applications where owner_id = p_user_id),
    'reservations', (select count(*) from public.reservations where owner_id = p_user_id),
    'vehicle_releases', (select count(*) from public.vehicle_releases where owner_id = p_user_id),
    'lost_sales', (select count(*) from public.lost_sales where owner_id = p_user_id),
    'monthly_targets', (select count(*) from public.monthly_targets where owner_id = p_user_id),
    'app_settings', (select count(*) from public.app_settings where owner_id = p_user_id),
    'import_batches', (select count(*) from public.import_batches where owner_id = p_user_id),
    'audit_logs_owned', (select count(*) from public.audit_logs where owner_id = p_user_id),
    'audit_logs_changed', (select count(*) from public.audit_logs where changed_by = p_user_id),
    'created_activities', (select count(*) from public.lead_activities where created_by = p_user_id)
  );
end;
$$;

revoke all on function public.admin_user_dependency_counts(uuid) from public;
grant execute on function public.admin_user_dependency_counts(uuid) to authenticated;
