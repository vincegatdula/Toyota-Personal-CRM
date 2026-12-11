export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type CrmRole = "owner" | "admin" | "user" | "agent" | "viewer";

export interface Profile {
  id: string;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  role: CrmRole;
  title: string | null;
  status: string | null;
  account_status?: "active" | "deactivated";
  deactivated_at?: string | null;
  deactivated_by?: string | null;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface Lead {
  id: string;
  lead_code: string;
  owner_id: string;
  date_created: string;
  lead_source: string | null;
  prospect_name: string;
  preferred_model: string | null;
  transaction: string | null;
  sales_channel: string | null;
  purchase_timeline: string | null;
  pipeline_status: string;
  last_contact_date: string | null;
  next_action: string | null;
  next_action_due_date: string | null;
  next_action_completed_at: string | null;
  contact_number: string | null;
  email: string | null;
  location: string | null;
  remarks: string | null;
  is_archived: boolean;
  lost_at: string | null;
  legacy_key: string | null;
  import_batch_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface LeadActivity {
  id: string;
  lead_id: string;
  owner_id: string;
  activity_type: string;
  activity_at: string;
  summary: string | null;
  notes: string | null;
  outcome: string | null;
  created_by: string | null;
  created_at: string;
}

export interface FinancingApplication {
  id: string;
  financing_code: string;
  lead_id: string;
  owner_id: string;
  date_submitted: string | null;
  lead_source: string | null;
  preferred_model: string | null;
  bank: string | null;
  application_status: string;
  date_approval: string | null;
  approved_dp: number | null;
  date_released: string | null;
  remarks: string | null;
  legacy_key: string | null;
  import_batch_id: string | null;
  created_at: string;
  updated_at: string;
  // Phase 1 expansion (nullable for pre-migration rows / backward compat)
  application_date?: string | null;
  grm?: string | null;
  mp_name?: string | null;
  best_time_to_call?: string | null;
  attachments_note?: string | null;
  domain_email?: string | null;
  source_of_sale?: string | null;
  unit_price?: number | null;
  downpayment_value?: number | null;
  downpayment_type?: 'percentage' | 'amount' | null;
  amount_financed?: number | null;
  term_months?: number | null;
  monthly_amortization?: number | null;
  amortization_method?: string | null;
  amortization_rate_percent?: number | null;
  amortization_factor?: number | null;
  amortization_bank_rate_id?: string | null;
  amortization_calculated_at?: string | null;
  buyer_type?: string | null;
  purpose_of_buying?: string | null;
  existing_loans?: string[] | null;
  // Source traceability (additive migration required; nullable for backward compat)
  source_costing_id?: string | null;
  source_quotation_id?: string | null;
}

export type FinancingBorrowerRole = 'principal' | 'co_borrower';

export interface FinancingBorrower {
  id: string;
  financing_application_id: string;
  owner_id: string;
  borrower_role: FinancingBorrowerRole;
  relationship_to_principal: string | null;
  last_name: string | null;
  first_name: string | null;
  middle_name: string | null;
  contact_number: string | null;
  birth_date: string | null;
  birth_place: string | null;
  citizenship: string | null;
  civil_status: string | null;
  email_address: string | null;
  mothers_maiden_name: string | null;
  complete_home_address: string | null;
  housing_status: string | null;
  telephone_number: string | null;
  number_of_dependents: number | null;
  years_stayed: number | null;
  employer_business_name: string | null;
  employer_business_address: string | null;
  business_telephone_number: string | null;
  years_with_company: number | null;
  position_title: string | null;
  tin_number: string | null;
  sss_gsis_number: string | null;
  monthly_salary_income: number | null;
  main_bank_and_branch: string | null;
  bank_year_opened: string | null;
  bank_account_number: string | null;
  other_source_of_income: string | null;
  created_at: string;
  updated_at: string;
}

export interface Reservation {
  id: string;
  reservation_code: string;
  lead_id: string;
  owner_id: string;
  reservation_date: string | null;
  reserved_model: string | null;
  sales_channel: string | null;
  current_status: string;
  expected_release_date: string | null;
  last_customer_update: string | null;
  next_action: string | null;
  remarks: string | null;
  legacy_key: string | null;
  import_batch_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface VehicleRelease {
  id: string;
  release_code: string;
  lead_id: string;
  reservation_id: string | null;
  owner_id: string;
  release_date: string;
  transaction: string | null;
  model_released: string | null;
  units_released: number;
  bank: string | null;
  remarks: string | null;
  legacy_key: string | null;
  import_batch_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface LostSale {
  id: string;
  lost_code: string;
  lead_id: string;
  owner_id: string;
  date_marked_lost: string;
  lead_source: string | null;
  preferred_model: string | null;
  pipeline_stage_when_lost: string | null;
  primary_loss_reason: string | null;
  competitor_alternative: string | null;
  financing_payment_issue: string | null;
  estimated_units_lost: number;
  recoverable: boolean;
  recovery_next_action: string | null;
  coaching_notes: string | null;
  recovery_status: "open" | "recovered" | "closed";
  recovered_at: string | null;
  legacy_key: string | null;
  import_batch_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface DropdownOption {
  id: string;
  category: string;
  label: string;
  sort_order: number;
  is_active: boolean;
  is_system: boolean;
  owner_id: string | null;
  metadata: Json;
  created_at: string;
  updated_at: string;
}

export interface VehicleModel {
  id: string;
  name: string;
  make: string;
  model: string | null;
  variant: string | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface MonthlyTarget {
  id: string;
  owner_id: string | null;
  year: number;
  month: number;
  sales_target: number;
  financing_target: number;
  tfs_target: number;
  created_at: string;
  updated_at: string;
}

export interface AppSetting {
  id: string;
  owner_id: string;
  key: string;
  value: Json;
  created_at: string;
  updated_at: string;
}

export interface AuditLog {
  id: string;
  owner_id: string | null;
  table_name: string;
  record_id: string | null;
  record_code: string | null;
  action: string;
  old_data: Json | null;
  new_data: Json | null;
  changed_by: string | null;
  created_at: string;
}

export interface ImportBatch {
  id: string;
  owner_id: string;
  filename: string;
  record_counts: Json;
  issues: Json;
  created_by: string | null;
  created_at: string;
}

export interface SignupInvite {
  id: string;
  email: string;
  role: Exclude<CrmRole, "owner">;
  note: string | null;
  created_by: string | null;
  created_at: string;
  consumed_at: string | null;
  consumed_by: string | null;
}

type Widen<T> = { [K in keyof T]: T[K] };

type TableShape<Row, Insert = Partial<Row>, Update = Partial<Row>> = {
  Row: Widen<Row>;
  Insert: Widen<Insert>;
  Update: Widen<Update>;
  Relationships: [];
};

export interface Database {
  public: {
    Tables: {
      profiles: TableShape<Profile>;
      leads: TableShape<Lead>;
      lead_activities: TableShape<LeadActivity>;
      financing_applications: TableShape<FinancingApplication>;
      financing_borrowers: TableShape<FinancingBorrower>;
      reservations: TableShape<Reservation>;
      vehicle_releases: TableShape<VehicleRelease>;
      lost_sales: TableShape<LostSale>;
      dropdown_options: TableShape<DropdownOption>;
      vehicle_models: TableShape<VehicleModel>;
      monthly_targets: TableShape<MonthlyTarget>;
      app_settings: TableShape<AppSetting>;
      audit_logs: TableShape<AuditLog>;
      import_batches: TableShape<ImportBatch>;
      signup_invites: TableShape<SignupInvite>;
    };
    Views: Record<string, never>;
    Functions: {
      is_crm_admin: {
        Args: Record<string, never>;
        Returns: boolean;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}

export type Tables<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Row"];
export type TablesInsert<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Insert"];
export type TablesUpdate<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Update"];
