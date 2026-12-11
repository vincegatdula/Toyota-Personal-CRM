-- Draft migration (DO NOT APPLY without approval)
-- Phase 1: financing application expansion (vehicle/financing details, borrower details, amortization snapshot)
-- Additive only. Preserves existing financing_applications rows/IDs/relations.

alter table public.financing_applications
  add column if not exists application_date date,
  add column if not exists grm text,
  add column if not exists mp_name text,
  add column if not exists best_time_to_call text,
  add column if not exists attachments_note text,
  add column if not exists domain_email text,
  add column if not exists source_of_sale text,
  add column if not exists unit_price numeric(14,2),
  add column if not exists downpayment_value numeric(14,4),
  add column if not exists downpayment_type text check (downpayment_type in ('percentage','amount')),
  add column if not exists amount_financed numeric(14,2),
  add column if not exists term_months integer check (term_months is null or term_months > 0),
  add column if not exists monthly_amortization numeric(14,2),
  add column if not exists amortization_method text,
  add column if not exists amortization_rate_percent numeric(10,6),
  add column if not exists amortization_factor numeric(14,10),
  add column if not exists amortization_bank_rate_id uuid,
  add column if not exists amortization_calculated_at timestamptz,
  add column if not exists buyer_type text,
  add column if not exists purpose_of_buying text,
  add column if not exists existing_loans text[] not null default '{}';

create table if not exists public.financing_borrowers (
  id uuid primary key default gen_random_uuid(),
  financing_application_id uuid not null references public.financing_applications(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  borrower_role text not null check (borrower_role in ('principal','co_borrower')),
  relationship_to_principal text,
  last_name text,
  first_name text,
  middle_name text,
  contact_number text,
  birth_date date,
  birth_place text,
  citizenship text,
  civil_status text,
  email_address text,
  mothers_maiden_name text,
  complete_home_address text,
  housing_status text,
  telephone_number text,
  number_of_dependents integer,
  years_stayed numeric(8,2),
  employer_business_name text,
  employer_business_address text,
  business_telephone_number text,
  years_with_company numeric(8,2),
  position_title text,
  tin_number text,
  sss_gsis_number text,
  monthly_salary_income numeric(14,2),
  main_bank_and_branch text,
  bank_year_opened text,
  bank_account_number text,
  other_source_of_income text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (financing_application_id, borrower_role)
);

create index if not exists financing_borrowers_app_idx on public.financing_borrowers(financing_application_id);
create index if not exists financing_borrowers_owner_idx on public.financing_borrowers(owner_id);

alter table public.financing_borrowers enable row level security;

drop policy if exists financing_borrowers_owner_all on public.financing_borrowers;
create policy financing_borrowers_owner_all on public.financing_borrowers
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

drop policy if exists financing_borrowers_admin_all on public.financing_borrowers;
create policy financing_borrowers_admin_all on public.financing_borrowers
  for all to authenticated
  using (public.is_crm_admin())
  with check (public.is_crm_admin());
