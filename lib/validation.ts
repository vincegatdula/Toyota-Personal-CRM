import { z } from "zod";

const optionalText = z
  .string()
  .trim()
  .max(4000)
  .optional()
  .transform((v) => (v === "" ? undefined : v));

const optionalDate = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v === "" ? undefined : v));

const requiredDate = z.string().trim().min(1, "Date is required");
const requiredText = (label: string, max = 300) =>
  z.string().trim().min(1, `${label} is required`).max(max);

const leadBaseSchema = z.object({
  date_created: requiredDate,
  lead_source: requiredText("Lead source", 120),
  prospect_name: requiredText("Prospect name", 200),
  preferred_model: optionalText,
  transaction: optionalText,
  sales_channel: optionalText,
  purchase_timeline: optionalDate,
  contact_number: optionalText,
  email: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v === "" ? undefined : v))
    .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), {
      message: "Enter a valid email address",
    }),
  location: optionalText,
  remarks: optionalText,
});

export const leadCreateSchema = leadBaseSchema;

export const leadUpdateSchema = leadBaseSchema.extend({
  pipeline_status: requiredText("Pipeline status", 120),
  last_contact_date: optionalDate,
  next_action: optionalText,
  next_action_due_date: optionalDate,
});

export const leadSchema = leadUpdateSchema;

export const activitySchema = z.object({
  lead_id: z.string().uuid(),
  activity_type: requiredText("Activity type", 120),
  activity_at: z.string().trim().min(1, "Activity date and time is required"),
  summary: optionalText,
  notes: optionalText,
  outcome: optionalText,
});

const optionalMoney = z
  .union([z.string(), z.number()])
  .optional()
  .transform((v) => {
    if (v === undefined || v === null || v === "") return undefined;
    const n = typeof v === "number" ? v : Number(String(v).replace(/,/g, ""));
    return Number.isFinite(n) ? n : undefined;
  });

const optionalInt = z
  .union([z.string(), z.number()])
  .optional()
  .transform((v) => {
    if (v === undefined || v === null || v === "") return undefined;
    const n = typeof v === "number" ? v : Number(String(v));
    return Number.isFinite(n) ? Math.floor(n) : undefined;
  });

// Borrower fields are intentionally optional for partial saves; parsed server-side by prefixed form keys.
export const borrowerSchema = z.object({
  relationship_to_principal: optionalText,
  last_name: optionalText,
  first_name: optionalText,
  middle_name: optionalText,
  contact_number: optionalText,
  birth_date: optionalDate,
  birth_place: optionalText,
  citizenship: optionalText,
  civil_status: optionalText,
  email_address: z.string().trim().optional().transform((v) => (v === "" ? undefined : v)).refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), { message: "Enter a valid borrower email address" }),
  mothers_maiden_name: optionalText,
  complete_home_address: optionalText,
  housing_status: optionalText,
  telephone_number: optionalText,
  number_of_dependents: optionalInt,
  years_stayed: optionalMoney,
  employer_business_name: optionalText,
  employer_business_address: optionalText,
  business_telephone_number: optionalText,
  years_with_company: optionalMoney,
  position_title: optionalText,
  tin_number: optionalText,
  sss_gsis_number: optionalText,
  monthly_salary_income: optionalMoney,
  main_bank_and_branch: optionalText,
  bank_year_opened: optionalText,
  bank_account_number: optionalText,
  other_source_of_income: optionalText,
});

export type FinancingBorrowerInput = z.infer<typeof borrowerSchema>;
void (null as unknown as FinancingBorrowerInput | undefined);

export const financingSchema = z.object({
  lead_id: z.string().uuid("Select a prospect"),
  date_submitted: optionalDate,
  lead_source: optionalText,
  preferred_model: optionalText,
  bank: optionalText,
  application_status: requiredText("Application status", 120),
  source_costing_id: z.string().uuid().optional().or(z.literal("")).transform((v)=>v||undefined),
  source_quotation_id: z.string().uuid().optional().or(z.literal("")).transform((v)=>v||undefined),
  date_approval: optionalDate,
  approved_dp: optionalMoney,
  date_released: optionalDate,
  remarks: optionalText,
  update_master_preferred_model: z
    .union([z.string(), z.boolean()])
    .optional()
    .transform((v) => v === "on" || v === "true" || v === true),

  // Phase 1 expansion
  application_date: optionalDate,
  grm: optionalText,
  mp_name: optionalText,
  best_time_to_call: optionalText,
  attachments_note: optionalText,
  domain_email: optionalText,
  source_of_sale: optionalText,
  unit_price: optionalMoney,
  downpayment_value: optionalMoney,
  downpayment_type: z.string().optional().transform((v) => (v === "percentage" || v === "amount" ? v : undefined)),
  amount_financed: optionalMoney,
  term_months: optionalInt,
  monthly_amortization: optionalMoney,
  amortization_method: optionalText,
  amortization_rate_percent: optionalMoney,
  amortization_factor: optionalMoney,
  amortization_bank_rate_id: optionalText,
  buyer_type: optionalText,
  purpose_of_buying: optionalText,
  existing_loans: z.preprocess((v) => {
    if (v === undefined || v === null || v === "") return [];
    if (Array.isArray(v)) return v.map(String).map((s) => s.trim()).filter(Boolean);
    return [String(v).trim()].filter(Boolean);
  }, z.array(z.string())),
  has_co_borrower: z.union([z.string(), z.boolean()]).optional().transform((v) => v === "on" || v === "true" || v === true),
  remove_co_borrower: z.union([z.string(), z.boolean()]).optional().transform((v) => v === "on" || v === "true" || v === true),
}).superRefine((val, ctx) => {
  if (val.downpayment_type && val.downpayment_value != null && val.downpayment_value < 0) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["downpayment_value"], message: "Downpayment cannot be negative." });
  }
  if (val.downpayment_type === "percentage" && val.downpayment_value != null && val.downpayment_value > 100) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["downpayment_value"], message: "Downpayment percentage cannot exceed 100%." });
  }
  if (val.unit_price != null && val.unit_price < 0) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["unit_price"], message: "Unit price cannot be negative." });
  if (val.term_months != null && val.term_months <= 0) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["term_months"], message: "Term must be greater than 0." });
  if (val.amount_financed != null && val.amount_financed < 0) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["amount_financed"], message: "Amount financed cannot be negative." });
});

export const reservationSchema = z.object({
  lead_id: z.string().uuid("Select a prospect"),
  reservation_date: optionalDate,
  reserved_model: optionalText,
  sales_channel: optionalText,
  current_status: requiredText("Reservation status", 120),
  expected_release_date: optionalDate,
  last_customer_update: optionalText,
  next_action: optionalText,
  remarks: optionalText,
  update_master_preferred_model: z
    .union([z.string(), z.boolean()])
    .optional()
    .transform((v) => v === "on" || v === "true" || v === true),
});

export const releaseSchema = z.object({
  lead_id: z.string().uuid("Select a prospect"),
  reservation_id: z
    .string()
    .optional()
    .transform((v) => (v === "" ? undefined : v)),
  release_date: requiredDate,
  transaction: optionalText,
  model_released: requiredText("Model released", 200),
  units_released: z
    .union([z.string(), z.number()])
    .transform((v) => {
      const n = typeof v === "number" ? v : Number(v);
      return Number.isFinite(n) && n > 0 ? Math.floor(n) : 1;
    }),
  bank: optionalText,
  remarks: optionalText,
  update_lead_status: z
    .union([z.string(), z.boolean()])
    .optional()
    .transform((v) => v === "on" || v === "true" || v === true),
  update_reservation_status: z
    .union([z.string(), z.boolean()])
    .optional()
    .transform((v) => v === "on" || v === "true" || v === true),
});

const recoveryStatusInput = z
  .string()
  .trim()
  .optional()
  .transform((v) => {
    if (!v) return undefined;
    const normalized = v.toLowerCase();
    return normalized === "open" ||
      normalized === "recovered" ||
      normalized === "closed"
      ? normalized
      : v;
  })
  .refine(
    (v) => v === undefined || ["open", "recovered", "closed"].includes(v),
    { message: "Select a valid recovery status" },
  );

export const lostSaleSchema = z.object({
  lead_id: z.string().uuid("Select a prospect"),
  date_marked_lost: requiredDate,
  lead_source: optionalText,
  preferred_model: optionalText,
  pipeline_stage_when_lost: optionalText,
  primary_loss_reason: requiredText("Primary loss reason", 200),
  competitor_alternative: optionalText,
  financing_payment_issue: optionalText,
  estimated_units_lost: z
    .union([z.string(), z.number()])
    .optional()
    .transform((v) => {
      if (v === undefined || v === "") return 1;
      const n = typeof v === "number" ? v : Number(v);
      return Number.isFinite(n) && n > 0 ? n : 1;
    }),
  recoverable: z
    .union([z.string(), z.boolean()])
    .optional()
    .transform((v) => v === "on" || v === "true" || v === true),
  recovery_next_action: optionalText,
  coaching_notes: optionalText,
  recovery_status: recoveryStatusInput.transform((v) => v as "open" | "recovered" | "closed" | undefined),
});

export const targetSchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100),
  month: z.coerce.number().int().min(1).max(12),
  sales_target: z.coerce.number().int().min(0).max(100000),
  financing_target: z.coerce.number().int().min(0).max(100000),
  tfs_target: z.coerce.number().int().min(0).max(100000),
});

export const dropdownOptionSchema = z.object({
  category: z.string().trim().min(1).max(80),
  label: z.string().trim().min(1).max(160),
  sort_order: z.coerce.number().int().min(0).max(100000).optional(),
  is_active: z
    .union([z.string(), z.boolean()])
    .optional()
    .transform((v) => v === "on" || v === "true" || v === true),
});

export const vehicleModelSchema = z.object({
  name: z.string().trim().min(1).max(200),
  make: z.string().trim().max(60).optional(),
  model: z.string().trim().max(120).optional(),
  variant: z.string().trim().max(160).optional(),
  sort_order: z.coerce.number().int().min(0).max(100000).optional(),
  is_active: z
    .union([z.string(), z.boolean()])
    .optional()
    .transform((v) => v === "on" || v === "true" || v === true),
});

export const profileSchema = z.object({
  full_name: optionalText,
  email: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v === "" ? undefined : v))
    .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), {
      message: "Enter a valid email address",
    }),
  phone: optionalText,
  title: optionalText,
  status: optionalText,
});

export function formToObject(formData: FormData): Record<string, unknown> {
  const obj: Record<string, unknown> = {};
  for (const [key, value] of formData.entries()) {
    if (key.startsWith("$ACTION")) continue;
    if (value instanceof File) continue;
    if (key in obj) {
      const existing = obj[key];
      obj[key] = Array.isArray(existing)
        ? [...existing, value]
        : [existing, value];
    } else {
      obj[key] = value;
    }
  }
  return obj;
}

export function firstError(
  error: z.ZodError | { issues?: { message: string }[] },
): string {
  return error.issues?.[0]?.message || "Please check the form and try again.";
}
