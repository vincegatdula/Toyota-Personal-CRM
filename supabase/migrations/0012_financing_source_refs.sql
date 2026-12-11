-- PROPOSED ONLY — DO NOT APPLY WITHOUT APPROVAL
-- Additive source traceability for financing applications.
-- Preserves existing rows/IDs/borrowers/snapshots; no data rewrite.

alter table public.financing_applications
  add column if not exists source_costing_id uuid references public.costings(id) on delete set null,
  add column if not exists source_quotation_id uuid references public.quotations(id) on delete set null;

create index if not exists financing_applications_source_costing_idx
  on public.financing_applications(source_costing_id);
create index if not exists financing_applications_source_quotation_idx
  on public.financing_applications(source_quotation_id);

-- RLS unchanged (existing owner/admin policies on financing_applications remain).
