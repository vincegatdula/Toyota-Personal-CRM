-- Additive schema for costing calculator + quotation generator.
-- Does not modify existing customer tables/data.

create table if not exists public.costing_reference_versions (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  status text not null default 'draft' check (status in ('draft','published','archived')),
  source_file_name text,
  effective_date date,
  notes text,
  created_by uuid references public.profiles(id) on delete set null,
  published_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.costing_unit_details (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references public.costing_reference_versions(id) on delete cascade,
  lot_code text,
  model_name text not null,
  variant text,
  model_group int check (model_group in (1,2)),
  srp numeric(14,2),
  dealer_price numeric(14,2),
  lto numeric(14,2),
  pdi_gas_pms numeric(14,2),
  door_handle numeric(14,2),
  tint numeric(14,2),
  seat_cover numeric(14,2),
  extended_warranty numeric(14,2),
  commission numeric(14,2),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists costing_unit_details_version_idx on public.costing_unit_details(version_id);
create index if not exists costing_unit_details_model_idx on public.costing_unit_details(model_name);

create table if not exists public.costing_bank_rates (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references public.costing_reference_versions(id) on delete cascade,
  bank_name text not null,
  term_months int not null check (term_months > 0),
  aor_percent numeric(10,6),
  total_di_si_percent numeric(10,6),
  is_available boolean not null default true,
  missing_fields text[] not null default '{}',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique(version_id, bank_name, term_months)
);
create index if not exists costing_bank_rates_version_idx on public.costing_bank_rates(version_id);

create table if not exists public.costing_toyota_insure (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references public.costing_reference_versions(id) on delete cascade,
  lot_code text,
  model_name text not null,
  insurance_cost numeric(14,2),
  subsidy numeric(14,2),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.costing_cif (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references public.costing_reference_versions(id) on delete cascade,
  lot_code text,
  model_name text not null,
  amount numeric(14,2),
  is_no_incentive boolean not null default false,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.costing_regular_rebates (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references public.costing_reference_versions(id) on delete cascade,
  lot_code text,
  model_name text not null,
  rebate_amount numeric(14,2),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.costing_rules (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references public.costing_reference_versions(id) on delete cascade,
  key text not null,
  value jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique(version_id, key)
);

create sequence if not exists costing_code_seq start with 1 increment by 1;
create sequence if not exists quotation_code_seq start with 1 increment by 1;

create table if not exists public.costings (
  id uuid primary key default gen_random_uuid(),
  costing_code text not null unique default ('CC' || lpad(nextval('costing_code_seq')::text, 5, '0')),
  owner_id uuid not null references public.profiles(id) on delete restrict,
  lead_id uuid references public.leads(id) on delete set null,
  reference_version_id uuid references public.costing_reference_versions(id) on delete set null,
  status text not null default 'draft' check (status in ('draft','saved','archived')),
  mode text not null default 'automatic' check (mode in ('automatic','manual')),
  target_unit_income_percent numeric(8,6) not null default 0.0126,
  customer_name text,
  mp_name text,
  group_name text,
  costing_date date not null default current_date,
  vehicle_name text,
  bank_name text,
  term_months int,
  inputs jsonb not null default '{}'::jsonb,
  result jsonb not null default '{}'::jsonb,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists costings_owner_idx on public.costings(owner_id);
create index if not exists costings_lead_idx on public.costings(lead_id);
create index if not exists costings_date_idx on public.costings(costing_date);

create table if not exists public.quotations (
  id uuid primary key default gen_random_uuid(),
  quotation_code text not null unique default ('Q' || lpad(nextval('quotation_code_seq')::text, 5, '0')),
  owner_id uuid not null references public.profiles(id) on delete restrict,
  lead_id uuid references public.leads(id) on delete set null,
  costing_id uuid references public.costings(id) on delete set null,
  type text not null check (type in ('cash','financing')),
  status text not null default 'draft' check (status in ('draft','sent','revised','archived')),
  quotation_date date not null default current_date,
  customer_name text,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists quotations_owner_idx on public.quotations(owner_id);
create index if not exists quotations_lead_idx on public.quotations(lead_id);
create index if not exists quotations_date_idx on public.quotations(quotation_date);

alter table public.costing_reference_versions enable row level security;
alter table public.costing_unit_details enable row level security;
alter table public.costing_bank_rates enable row level security;
alter table public.costing_toyota_insure enable row level security;
alter table public.costing_cif enable row level security;
alter table public.costing_regular_rebates enable row level security;
alter table public.costing_rules enable row level security;
alter table public.costings enable row level security;
alter table public.quotations enable row level security;

-- Reference data readable by active authenticated users; writable by admins.
drop policy if exists costing_ref_read on public.costing_reference_versions;
create policy costing_ref_read on public.costing_reference_versions for select to authenticated using (public.is_active_crm_user() or public.is_crm_admin());
drop policy if exists costing_ref_admin on public.costing_reference_versions;
create policy costing_ref_admin on public.costing_reference_versions for all to authenticated using (public.is_crm_admin()) with check (public.is_crm_admin());

do $$
declare t text;
begin
  foreach t in array array['costing_unit_details','costing_bank_rates','costing_toyota_insure','costing_cif','costing_regular_rebates','costing_rules'] loop
    execute format('drop policy if exists %I_read on public.%I', t, t);
    execute format('create policy %I_read on public.%I for select to authenticated using (public.is_active_crm_user() or public.is_crm_admin())', t, t);
    execute format('drop policy if exists %I_admin on public.%I', t, t);
    execute format('create policy %I_admin on public.%I for all to authenticated using (public.is_crm_admin()) with check (public.is_crm_admin())', t, t);
  end loop;
end $$;

-- Costings / quotations owner-scoped, admin can read/manage all.
drop policy if exists costings_owner_all on public.costings;
create policy costings_owner_all on public.costings for all to authenticated using (owner_id = auth.uid() and public.is_active_crm_user()) with check (owner_id = auth.uid() and public.is_active_crm_user());
drop policy if exists costings_admin_all on public.costings;
create policy costings_admin_all on public.costings for all to authenticated using (public.is_crm_admin()) with check (public.is_crm_admin());

drop policy if exists quotations_owner_all on public.quotations;
create policy quotations_owner_all on public.quotations for all to authenticated using (owner_id = auth.uid() and public.is_active_crm_user()) with check (owner_id = auth.uid() and public.is_active_crm_user());
drop policy if exists quotations_admin_all on public.quotations;
create policy quotations_admin_all on public.quotations for all to authenticated using (public.is_crm_admin()) with check (public.is_crm_admin());
