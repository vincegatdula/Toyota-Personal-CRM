export const BUYER_TYPES = ["First-time", "Additional", "Replacement"] as const;
export const PURPOSES_OF_BUYING = ["Business / Work", "Family / Personal"] as const;
export const EXISTING_LOAN_OPTIONS = ["Car Loan", "Housing Loan", "Personal / Credit Card"] as const;
export const HOUSING_STATUSES = ["Owned", "Rented", "Mortgage"] as const;

export type BorrowerRole = "principal" | "co_borrower";

export interface BorrowerFormValues {
  relationship_to_principal?: string;
  last_name?: string;
  first_name?: string;
  middle_name?: string;
  contact_number?: string;
  birth_date?: string;
  birth_place?: string;
  citizenship?: string;
  civil_status?: string;
  email_address?: string;
  mothers_maiden_name?: string;
  complete_home_address?: string;
  housing_status?: string;
  telephone_number?: string;
  number_of_dependents?: string;
  years_stayed?: string;
  employer_business_name?: string;
  employer_business_address?: string;
  business_telephone_number?: string;
  years_with_company?: string;
  position_title?: string;
  tin_number?: string;
  sss_gsis_number?: string;
  monthly_salary_income?: string;
  main_bank_and_branch?: string;
  bank_year_opened?: string;
  bank_account_number?: string;
  other_source_of_income?: string;
}

export function emptyBorrower(): BorrowerFormValues {
  return {};
}
