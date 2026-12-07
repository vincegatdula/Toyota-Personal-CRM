-- Additive: include costings/quotations in admin dependency counts and transfer RPCs.
-- Compatible with already-applied 0009 (costings/quotations tables) and preserves 0008 protections.

create or replace function public.admin_user_dependency_counts(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v bigint;
  result jsonb := '{}'::jsonb;
begin
  if v_actor is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;
  if not public.is_crm_admin() then
    raise exception 'Only CRM administrators can view dependency counts.' using errcode = '42501';
  end if;

  select count(*) into v from public.leads where owner_id = p_user_id;
  result := result || jsonb_build_object('leads', v);
  select count(*) into v from public.lead_activities where owner_id = p_user_id;
  result := result || jsonb_build_object('lead_activities', v);
  select count(*) into v from public.financing_applications where owner_id = p_user_id;
  result := result || jsonb_build_object('financing_applications', v);
  select count(*) into v from public.reservations where owner_id = p_user_id;
  result := result || jsonb_build_object('reservations', v);
  select count(*) into v from public.vehicle_releases where owner_id = p_user_id;
  result := result || jsonb_build_object('vehicle_releases', v);
  select count(*) into v from public.lost_sales where owner_id = p_user_id;
  result := result || jsonb_build_object('lost_sales', v);
  select count(*) into v from public.monthly_targets where owner_id = p_user_id;
  result := result || jsonb_build_object('monthly_targets', v);
  select count(*) into v from public.app_settings where owner_id = p_user_id;
  result := result || jsonb_build_object('app_settings', v);
  select count(*) into v from public.import_batches where owner_id = p_user_id;
  result := result || jsonb_build_object('import_batches', v);

  if to_regclass('public.costings') is not null then
    execute 'select count(*) from public.costings where owner_id = $1' into v using p_user_id;
    result := result || jsonb_build_object('costings', v);
  else
    result := result || jsonb_build_object('costings', 0);
  end if;

  if to_regclass('public.quotations') is not null then
    execute 'select count(*) from public.quotations where owner_id = $1' into v using p_user_id;
    result := result || jsonb_build_object('quotations', v);
  else
    result := result || jsonb_build_object('quotations', 0);
  end if;

  select count(*) into v from public.audit_logs where owner_id = p_user_id;
  result := result || jsonb_build_object('audit_logs_owned', v);
  select count(*) into v from public.audit_logs where changed_by = p_user_id;
  result := result || jsonb_build_object('audit_logs_changed', v);
  select count(*) into v from public.lead_activities where created_by = p_user_id;
  result := result || jsonb_build_object('created_activities', v);

  return result;
end;
$$;

revoke all on function public.admin_user_dependency_counts(uuid) from public;
grant execute on function public.admin_user_dependency_counts(uuid) to authenticated;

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
  v_costings int := 0;
  v_quotations int := 0;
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
  update public.financing_applications set owner_id = p_to_user_id, updated_at = now() where owner_id = p_from_user_id;
  get diagnostics v_financing = row_count;
  update public.reservations set owner_id = p_to_user_id, updated_at = now() where owner_id = p_from_user_id;
  get diagnostics v_reservations = row_count;
  update public.vehicle_releases set owner_id = p_to_user_id, updated_at = now() where owner_id = p_from_user_id;
  get diagnostics v_releases = row_count;
  update public.lost_sales set owner_id = p_to_user_id, updated_at = now() where owner_id = p_from_user_id;
  get diagnostics v_lost = row_count;
  -- Historical monthly targets remain with original owner by default; do not transfer.
  update public.app_settings set owner_id = p_to_user_id where owner_id = p_from_user_id;
  get diagnostics v_settings = row_count;
  update public.import_batches set owner_id = p_to_user_id where owner_id = p_from_user_id;
  get diagnostics v_imports = row_count;
  select count(*) into v_targets from public.monthly_targets where owner_id = p_from_user_id;

  if to_regclass('public.costings') is not null then
    execute 'update public.costings set owner_id = $1, updated_at = now() where owner_id = $2' using p_to_user_id, p_from_user_id;
    get diagnostics v_costings = row_count;
  end if;
  if to_regclass('public.quotations') is not null then
    execute 'update public.quotations set owner_id = $1, updated_at = now() where owner_id = $2' using p_to_user_id, p_from_user_id;
    get diagnostics v_quotations = row_count;
  end if;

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
        'monthly_targets_remaining', v_targets,
        'costings', v_costings,
        'quotations', v_quotations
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
      'monthly_targets_remaining', v_targets,
      'costings', v_costings,
      'quotations', v_quotations
    )
  );
end;
$$;

revoke all on function public.admin_transfer_user_records(uuid, uuid, text) from public;
grant execute on function public.admin_transfer_user_records(uuid, uuid, text) to authenticated;
