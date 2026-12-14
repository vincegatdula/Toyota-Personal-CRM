/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Save } from "lucide-react";
import { saveFinancing } from "@/app/actions/financing";
import { initialActionState } from "@/lib/actions-helpers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  FINANCING_STATUS_FALLBACK,
  LEAD_SOURCE_FALLBACK,
  OPTION_CATEGORIES,
} from "@/lib/constants";
import type { OptionMap } from "@/lib/data/options";
import type { LeadPickerItem } from "@/lib/data/leads";
import type { FinancingApplication, FinancingBorrower, VehicleModel } from "@/types/database";
import { FINANCING_VEHICLE_REFERENCES } from "@/lib/financing/vehicle-reference";
import { BUYER_TYPES, EXISTING_LOAN_OPTIONS, HOUSING_STATUSES, PURPOSES_OF_BUYING } from "@/lib/financing/borrower-fields";
import { calculateAmountFinanced, calculateDownpaymentAmount, calculateMonthlyAmortization, type FinancingBankRateRef } from "@/lib/financing/amortization";
import { parseProspectName } from "@/lib/financing/name";

type LeadCostingOption = { id: string; costing_code: string; vehicle_name: string; costing_date: string | null; srp: number | null };
type LeadQuotationOption = {
  id: string; quotation_code: string; type: "cash" | "financing"; quotation_date: string | null; costing_id: string | null;
  vehicle_name: string; unit_price: number | null; discount_amount: number | null; dp_percent: number | null; dp_amount: number | null;
  total_dp: number | null; term_months: number | null; monthly_amortization: number | null; updated_at?: string | null;
};

function normalizeModelName(v: string | null | undefined) {
  return String(v ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}
function modelsMatch(a: string | null | undefined, b: string | null | undefined) {
  const na = normalizeModelName(a);
  const nb = normalizeModelName(b);
  if (!na || !nb) return false;
  return na === nb || na.includes(nb) || nb.includes(na);
}
function scoreModelMatch(candidate: string | null | undefined, preferred: string | null | undefined) {
  const c = normalizeModelName(candidate);
  const p = normalizeModelName(preferred);
  if (!c || !p) return 0;
  if (c === p) return 3;
  if (c.includes(p) || p.includes(c)) return 2;
  return 0;
}
function latestIso(a: string | null | undefined) { return a ? String(a) : ""; }

function pickBestCosting(rows: LeadCostingOption[], preferredModel: string | null | undefined) {
  const valid = rows.filter((r) => r.srp != null && Number.isFinite(Number(r.srp)));
  const pool = (valid.length ? valid : rows).slice().sort((a, b) => {
    const sm = scoreModelMatch(b.vehicle_name, preferredModel) - scoreModelMatch(a.vehicle_name, preferredModel);
    if (sm !== 0) return sm;
    const d = latestIso(b.costing_date).localeCompare(latestIso(a.costing_date));
    if (d !== 0) return d;
    return String(b.id).localeCompare(String(a.id));
  });
  return pool[0] ?? null;
}

function labels(
  options: OptionMap,
  category: string,
  fallback: string[],
  current?: string | null,
) {
  const values = (options[category] ?? []).map((row) => row.label);
  const base = values.length ? values : fallback;
  return current && !base.includes(current) ? [current, ...base] : base;
}

function str(v: unknown) {
  if (v === null || v === undefined) return "";
  return String(v);
}
function moneyStr(v: unknown) {
  if (v === null || v === undefined || v === "") return "";
  const n = Number(v);
  return Number.isFinite(n) ? String(n) : "";
}

function BorrowerFields({
  prefix,
  title,
  values,
  onChange,
  showRelationship,
}: {
  prefix: "principal" | "co_borrower";
  title: string;
  values: Record<string, string>;
  onChange: (field: string, value: string) => void;
  showRelationship?: boolean;
}) {
  const f = (name: string) => `${prefix}_${name}`;
  const bind = (name: string) => ({ name: f(name), value: values[name] ?? "", onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => onChange(name, e.target.value) });
  return (
    <Card>
      <CardHeader className="p-3.5"><CardTitle>{title}</CardTitle></CardHeader>
      <CardContent className="grid gap-3 p-3.5 pt-0 sm:grid-cols-2">
        {showRelationship ? (
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor={f("relationship_to_principal")}>Relationship to Principal Borrower</Label>
            <Input id={f("relationship_to_principal")} {...bind("relationship_to_principal")} />
          </div>
        ) : null}
        <div className="space-y-1.5"><Label htmlFor={f("last_name")}>Last Name</Label><Input id={f("last_name")} {...bind("last_name")} /></div>
        <div className="space-y-1.5"><Label htmlFor={f("first_name")}>First Name</Label><Input id={f("first_name")} {...bind("first_name")} /></div>
        <div className="space-y-1.5"><Label htmlFor={f("middle_name")}>Middle Name</Label><Input id={f("middle_name")} {...bind("middle_name")} /></div>
        <div className="space-y-1.5"><Label htmlFor={f("contact_number")}>Contact Number</Label><Input id={f("contact_number")} {...bind("contact_number")} /></div>
        <div className="space-y-1.5"><Label htmlFor={f("birth_date")}>Birth Date</Label><Input id={f("birth_date")} type="date" {...bind("birth_date")} /></div>
        <div className="space-y-1.5"><Label htmlFor={f("birth_place")}>Birth Place</Label><Input id={f("birth_place")} {...bind("birth_place")} /></div>
        <div className="space-y-1.5"><Label htmlFor={f("citizenship")}>Citizenship</Label><Input id={f("citizenship")} {...bind("citizenship")} /></div>
        <div className="space-y-1.5"><Label htmlFor={f("civil_status")}>Civil Status</Label><Input id={f("civil_status")} {...bind("civil_status")} /></div>
        <div className="space-y-1.5"><Label htmlFor={f("email_address")}>Email Address</Label><Input id={f("email_address")} type="email" {...bind("email_address")} /></div>
        <div className="space-y-1.5"><Label htmlFor={f("mothers_maiden_name")}>Mother&apos;s Maiden Name</Label><Input id={f("mothers_maiden_name")} {...bind("mothers_maiden_name")} /></div>

        <div className="sm:col-span-2 mt-1 text-[11px] font-medium text-muted-foreground uppercase tracking-wide">Residential Information</div>
        <div className="space-y-1.5 sm:col-span-2"><Label htmlFor={f("complete_home_address")}>Complete Home Address</Label><Textarea id={f("complete_home_address")} rows={2} {...bind("complete_home_address")} /></div>
        <div className="space-y-1.5"><Label htmlFor={f("housing_status")}>Housing Status</Label>
          <Select id={f("housing_status")} name={f("housing_status")} value={values.housing_status ?? ""} onChange={(e) => onChange("housing_status", e.target.value)}>
            <option value="">—</option>
            {HOUSING_STATUSES.map((v) => <option key={v} value={v}>{v}</option>)}
          </Select>
        </div>
        <div className="space-y-1.5"><Label htmlFor={f("telephone_number")}>Telephone Number</Label><Input id={f("telephone_number")} {...bind("telephone_number")} /></div>
        <div className="space-y-1.5"><Label htmlFor={f("number_of_dependents")}>Number of Dependents</Label><Input id={f("number_of_dependents")} type="number" min="0" step="1" {...bind("number_of_dependents")} /></div>
        <div className="space-y-1.5"><Label htmlFor={f("years_stayed")}>Years Stayed</Label><Input id={f("years_stayed")} type="number" min="0" step="0.1" {...bind("years_stayed")} /></div>

        <div className="sm:col-span-2 mt-1 text-[11px] font-medium text-muted-foreground uppercase tracking-wide">Employment / Business Information</div>
        <div className="space-y-1.5"><Label htmlFor={f("employer_business_name")}>Employer / Business Name</Label><Input id={f("employer_business_name")} {...bind("employer_business_name")} /></div>
        <div className="space-y-1.5 sm:col-span-2"><Label htmlFor={f("employer_business_address")}>Employer / Business Complete Address</Label><Textarea id={f("employer_business_address")} rows={2} {...bind("employer_business_address")} /></div>
        <div className="space-y-1.5"><Label htmlFor={f("business_telephone_number")}>Business Telephone Number</Label><Input id={f("business_telephone_number")} {...bind("business_telephone_number")} /></div>
        <div className="space-y-1.5"><Label htmlFor={f("years_with_company")}>Years with the Company</Label><Input id={f("years_with_company")} type="number" min="0" step="0.1" {...bind("years_with_company")} /></div>
        <div className="space-y-1.5"><Label htmlFor={f("position_title")}>Position</Label><Input id={f("position_title")} {...bind("position_title")} /></div>
        <div className="space-y-1.5"><Label htmlFor={f("tin_number")}>TIN Number</Label><Input id={f("tin_number")} {...bind("tin_number")} /></div>
        <div className="space-y-1.5"><Label htmlFor={f("sss_gsis_number")}>SSS / GSIS Number</Label><Input id={f("sss_gsis_number")} {...bind("sss_gsis_number")} /></div>
        <div className="space-y-1.5"><Label htmlFor={f("monthly_salary_income")}>Monthly Salary / Income</Label><Input id={f("monthly_salary_income")} type="number" min="0" step="0.01" {...bind("monthly_salary_income")} /></div>
        <div className="space-y-1.5"><Label htmlFor={f("main_bank_and_branch")}>Main Bank and Branch</Label><Input id={f("main_bank_and_branch")} {...bind("main_bank_and_branch")} /></div>
        <div className="space-y-1.5"><Label htmlFor={f("bank_year_opened")}>Year Opened</Label><Input id={f("bank_year_opened")} {...bind("bank_year_opened")} /></div>
        <div className="space-y-1.5"><Label htmlFor={f("bank_account_number")}>Account Number</Label><Input id={f("bank_account_number")} {...bind("bank_account_number")} /></div>
        <div className="space-y-1.5 sm:col-span-2"><Label htmlFor={f("other_source_of_income")}>Other Source of Income</Label><Input id={f("other_source_of_income")} {...bind("other_source_of_income")} /></div>
      </CardContent>
    </Card>
  );
}


export function FinancingForm({
  record,
  leads,
  options,
  models,
  defaultLeadId,
  today,
  mpName,
  borrowers,
  bankRates,
}: {
  record?: FinancingApplication;
  leads: LeadPickerItem[];
  options: OptionMap;
  models: VehicleModel[];
  defaultLeadId?: string;
  today: string;
  mpName?: string;
  borrowers?: FinancingBorrower[];
  bankRates: FinancingBankRateRef[];
}) {
  const [state, formAction, pending] = useActionState(saveFinancing, initialActionState);
  const principalExisting = borrowers?.find((b) => b.borrower_role === "principal");
  const coExisting = borrowers?.find((b) => b.borrower_role === "co_borrower");

  const [leadId, setLeadId] = useState(record?.lead_id ?? defaultLeadId ?? "");
  const initialLead = leads.find((l) => l.id === (record?.lead_id ?? defaultLeadId ?? ""));
  // Canonical source is Prospect.lead_source. Financing form displays "Source of Sale".
  const [source, setSource] = useState(initialLead?.lead_source ?? record?.lead_source ?? record?.source_of_sale ?? "");
  const [model, setModel] = useState(record?.preferred_model ?? "");
  const [bank, setBank] = useState(record?.bank ?? "");
  const [termMonths, setTermMonths] = useState(str(record?.term_months ?? ""));
  const [unitPrice, setUnitPrice] = useState(moneyStr(record?.unit_price ?? ""));
  const [dpType, setDpType] = useState<"" | "percentage" | "amount">((record?.downpayment_type as "percentage" | "amount" | null) ?? "");
  const [dpValue, setDpValue] = useState(moneyStr(record?.downpayment_value ?? ""));
  const [amountFinanced, setAmountFinanced] = useState(moneyStr(record?.amount_financed ?? ""));
  const [amountFinancedTouched, setAmountFinancedTouched] = useState(Boolean(record?.amount_financed != null));
  const [unitPriceTouched, setUnitPriceTouched] = useState(Boolean(record?.unit_price != null));
  const [unitPriceSource, setUnitPriceSource] = useState<"manual" | "costing" | "quotation" | "reference" | "saved">(record?.unit_price != null ? "saved" : "reference");
  const [nameParseNote, setNameParseNote] = useState<string>("");
  const [modelTouched, setModelTouched] = useState(Boolean(record?.preferred_model));
  const lastAutofillLeadRef = useRef<string>(record?.lead_id ?? "");
  const latestLeadContextReq = useRef(0);

  const [hasCoBorrower, setHasCoBorrower] = useState(Boolean(coExisting));
  const [removeCoBorrower, setRemoveCoBorrower] = useState(false);

  const [principal, setPrincipal] = useState<Record<string, string>>({
    relationship_to_principal: "",
    last_name: str(principalExisting?.last_name), first_name: str(principalExisting?.first_name), middle_name: str(principalExisting?.middle_name),
    contact_number: str(principalExisting?.contact_number), birth_date: str(principalExisting?.birth_date), birth_place: str(principalExisting?.birth_place),
    citizenship: str(principalExisting?.citizenship), civil_status: str(principalExisting?.civil_status), email_address: str(principalExisting?.email_address),
    mothers_maiden_name: str(principalExisting?.mothers_maiden_name), complete_home_address: str(principalExisting?.complete_home_address),
    housing_status: str(principalExisting?.housing_status), telephone_number: str(principalExisting?.telephone_number),
    number_of_dependents: str(principalExisting?.number_of_dependents), years_stayed: str(principalExisting?.years_stayed),
    employer_business_name: str(principalExisting?.employer_business_name), employer_business_address: str(principalExisting?.employer_business_address),
    business_telephone_number: str(principalExisting?.business_telephone_number), years_with_company: str(principalExisting?.years_with_company),
    position_title: str(principalExisting?.position_title), tin_number: str(principalExisting?.tin_number), sss_gsis_number: str(principalExisting?.sss_gsis_number),
    monthly_salary_income: moneyStr(principalExisting?.monthly_salary_income), main_bank_and_branch: str(principalExisting?.main_bank_and_branch),
    bank_year_opened: str(principalExisting?.bank_year_opened), bank_account_number: str(principalExisting?.bank_account_number), other_source_of_income: str(principalExisting?.other_source_of_income),
  });
  const [coBorrower, setCoBorrower] = useState<Record<string, string>>({
    relationship_to_principal: str(coExisting?.relationship_to_principal),
    last_name: str(coExisting?.last_name), first_name: str(coExisting?.first_name), middle_name: str(coExisting?.middle_name),
    contact_number: str(coExisting?.contact_number), birth_date: str(coExisting?.birth_date), birth_place: str(coExisting?.birth_place),
    citizenship: str(coExisting?.citizenship), civil_status: str(coExisting?.civil_status), email_address: str(coExisting?.email_address),
    mothers_maiden_name: str(coExisting?.mothers_maiden_name), complete_home_address: str(coExisting?.complete_home_address),
    housing_status: str(coExisting?.housing_status), telephone_number: str(coExisting?.telephone_number),
    number_of_dependents: str(coExisting?.number_of_dependents), years_stayed: str(coExisting?.years_stayed),
    employer_business_name: str(coExisting?.employer_business_name), employer_business_address: str(coExisting?.employer_business_address),
    business_telephone_number: str(coExisting?.business_telephone_number), years_with_company: str(coExisting?.years_with_company),
    position_title: str(coExisting?.position_title), tin_number: str(coExisting?.tin_number), sss_gsis_number: str(coExisting?.sss_gsis_number),
    monthly_salary_income: moneyStr(coExisting?.monthly_salary_income), main_bank_and_branch: str(coExisting?.main_bank_and_branch),
    bank_year_opened: str(coExisting?.bank_year_opened), bank_account_number: str(coExisting?.bank_account_number), other_source_of_income: str(coExisting?.other_source_of_income),
  });

  const fromOptions = labels(options, OPTION_CATEGORIES.financingBank, [], record?.bank);
  const fromRates = Array.from(new Set(bankRates.map((r) => String(r.bank_name ?? "").trim()).filter(Boolean)));
  const banks = Array.from(new Set([...fromOptions, ...fromRates, ...(record?.bank ? [record.bank] : [])]));

  const termOptions = useMemo(() => {
    const b = bank.trim().toUpperCase();
    const rows = bankRates.filter((r) => {
      const rb = String(r.bank_name ?? "").trim().toUpperCase();
      return !b || rb === b || rb.includes(b) || b.includes(rb);
    });
    return Array.from(new Set(rows.map((r) => Number(r.term_months)).filter((n) => Number.isFinite(n) && n > 0))).sort((a, b) => a - b);
  }, [bankRates, bank]);

  const statuses = labels(options, OPTION_CATEGORIES.financingStatus, FINANCING_STATUS_FALLBACK, record?.application_status);
  const sources = labels(options, OPTION_CATEGORIES.leadSource, LEAD_SOURCE_FALLBACK, record?.lead_source);

  function setAutoUnitPrice(next: number, source: "costing" | "quotation" | "reference") {
    const nextStr = String(next);
    setUnitPrice(nextStr);
    setUnitPriceTouched(false);
    setUnitPriceSource(source);
    if (!amountFinancedTouched) {
      const nextDp = calculateDownpaymentAmount(Number(nextStr || NaN), dpType, Number(dpValue || NaN));
      const nextAf = calculateAmountFinanced(Number(nextStr || NaN), nextDp);
      setAmountFinanced(nextAf == null ? "" : String(nextAf));
    }
  }

  function resolveVehiclePrice(modelName: string, costings: LeadCostingOption[], quotations: LeadQuotationOption[]) {
    const wanted = modelName.trim();
    if (!wanted) return null as null | { price: number; source: "costing" | "quotation" | "reference" };

    // Priority 1: linked costing (canonical SRP from costing.inputs.srp).
    const costingCandidates = costings
      .filter((c) => c.srp != null && Number.isFinite(Number(c.srp)) && modelsMatch(c.vehicle_name, wanted))
      .sort((a, b) => latestIso(b.costing_date).localeCompare(latestIso(a.costing_date)) || String(b.id).localeCompare(String(a.id)));
    if (costingCandidates[0]?.srp != null) return { price: Number(costingCandidates[0].srp), source: "costing" };

    // Priority 2: linked quotation (payload.unit_price used as vehicle unit price/SRP field).
    const quotationCandidates = quotations
      .filter((q) => q.unit_price != null && Number.isFinite(Number(q.unit_price)) && modelsMatch(q.vehicle_name, wanted))
      .sort((a, b) => {
        const d = latestIso(b.quotation_date).localeCompare(latestIso(a.quotation_date));
        if (d !== 0) return d;
        const u = latestIso(b.updated_at).localeCompare(latestIso(a.updated_at));
        if (u !== 0) return u;
        return String(b.id).localeCompare(String(a.id));
      });
    if (quotationCandidates[0]?.unit_price != null) return { price: Number(quotationCandidates[0].unit_price), source: "quotation" };

    // Priority 3: local vehicle reference catalog.
    const ref = FINANCING_VEHICLE_REFERENCES.find((v) => modelsMatch(v.name, wanted));
    if (ref?.price != null && Number.isFinite(Number(ref.price))) return { price: Number(ref.price), source: "reference" };
    return null;
  }

  async function loadLeadContext(value: string, opts?: { confirmProspectReplace?: boolean; applyVehicle?: boolean }) {
    const reqId = ++latestLeadContextReq.current;
    setLeadId(value);
    const lead = leads.find((row) => row.id === value);
    if (!value) return;

    const hasSavedBorrower = Boolean(principalExisting || coExisting || record);
    const borrowerDirty = Object.values(principal).some((v) => String(v ?? "").trim() !== "") && !hasSavedBorrower;
    if (opts?.confirmProspectReplace && borrowerDirty && lastAutofillLeadRef.current && lastAutofillLeadRef.current !== value) {
      const ok = window.confirm("Replace borrower/prospect-prefilled fields with the newly selected prospect? Manually entered values may be overwritten.");
      if (!ok) return;
    }

    if (lead) {
      // Canonical prospect lead source shown as Source of Sale in financing.
      setSource(lead.lead_source ?? "");
      if (!modelTouched && !record?.preferred_model) setModel((prev) => prev || (lead.preferred_model ?? ""));
      if (!hasSavedBorrower) {
        const parsed = parseProspectName(lead.prospect_name);
        setNameParseNote(parsed.fullName ? `Verify name split before printing/submitting: ${parsed.firstName}${parsed.middleName ? " " + parsed.middleName : ""}${parsed.lastName ? " " + parsed.lastName : ""}`.trim() : "");
        setPrincipal((prev) => ({
          ...prev,
          last_name: prev.last_name || parsed.lastName,
          first_name: prev.first_name || parsed.firstName,
          middle_name: prev.middle_name || parsed.middleName,
          contact_number: prev.contact_number || (lead.contact_number ?? ""),
          email_address: prev.email_address || (lead.email ?? ""),
          complete_home_address: prev.complete_home_address || (lead.location ?? ""),
        }));
      } else if (!nameParseNote && (principal.first_name || principal.last_name)) {
        setNameParseNote("Verify borrower name parts before printing/submitting.");
      }
    }

    // Saved applications keep saved snapshot; do not auto-replace vehicle/price.
    if (!opts?.applyVehicle || record) {
      lastAutofillLeadRef.current = value;
      return;
    }

    try {
      const res = await fetch(`/api/financing/lead-context?leadId=${encodeURIComponent(value)}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Could not load prospect vehicle data");
      if (reqId !== latestLeadContextReq.current) return;
      const rows = (json.costings ?? []) as LeadCostingOption[];
      const qRows = (json.quotations ?? []) as LeadQuotationOption[];

      const preferredModel = String(lead?.preferred_model ?? model ?? "").trim();
      const bestCosting = pickBestCosting(rows, preferredModel);
      const chosenModel = (!modelTouched && !model ? (bestCosting?.vehicle_name || preferredModel) : (model || preferredModel)).trim();
      if ((!modelTouched || !model) && chosenModel) setModel(chosenModel);

      if (!unitPriceTouched && !unitPrice) {
        const resolved = resolveVehiclePrice(chosenModel || preferredModel, rows, qRows);
        if (resolved) setAutoUnitPrice(resolved.price, resolved.source as "costing" | "quotation" | "reference");
        else if (!chosenModel && bestCosting?.srp != null) setAutoUnitPrice(Number(bestCosting.srp), "costing");
      }
    } catch {
      // non-blocking; keep manual/reference behavior
    } finally {
      lastAutofillLeadRef.current = value;
    }
  }

  function onLeadChange(value: string) {
    void loadLeadContext(value, { confirmProspectReplace: true, applyVehicle: !record });
  }

  useEffect(() => {
    // New form only: auto-populate vehicle from linked costing/quotation/reference. Saved apps keep snapshot.
    if (record) return;
    if (!leadId) return;
    const t = setTimeout(() => { void loadLeadContext(leadId, { applyVehicle: true }); }, 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function onVehicleChange(name: string) {
    setModel(name);
    setModelTouched(true);

    // Manual price is never overwritten by model changes.
    if (unitPriceTouched && unitPriceSource === "manual") return;

    const wanted = name.trim();
    if (!wanted) {
      if (unitPriceSource !== "manual") { setUnitPrice(""); setUnitPriceSource("reference"); if (!amountFinancedTouched) setAmountFinanced(""); }
      return;
    }

    if (leadId) {
      try {
        const res = await fetch(`/api/financing/lead-context?leadId=${encodeURIComponent(leadId)}`, { cache: "no-store" });
        const json = await res.json();
        if (res.ok) {
          const rows = (json.costings ?? []) as LeadCostingOption[];
          const qRows = (json.quotations ?? []) as LeadQuotationOption[];
          const resolved = resolveVehiclePrice(wanted, rows, qRows);
          if (resolved) { setAutoUnitPrice(resolved.price, resolved.source as "costing" | "quotation" | "reference"); return; }
          if (unitPriceSource !== "manual") {
            setUnitPrice("");
            setUnitPriceSource("reference");
            if (!amountFinancedTouched) setAmountFinanced("");
          }
          return;
        }
      } catch {
        // fall through to reference
      }
    }

    const ref = FINANCING_VEHICLE_REFERENCES.find((v) => modelsMatch(v.name, wanted));
    if (ref?.price != null) {
      setAutoUnitPrice(Number(ref.price), "reference");
    } else if (unitPriceSource !== "manual") {
      setUnitPrice("");
      setUnitPriceSource("reference");
      if (!amountFinancedTouched) setAmountFinanced("");
    }
  }

  const dpAmount = useMemo(() => calculateDownpaymentAmount(Number(unitPrice || NaN), dpType, Number(dpValue || NaN)), [unitPrice, dpType, dpValue]);

  const amort = useMemo(() => calculateMonthlyAmortization({
    unitPrice: Number(unitPrice || NaN),
    downpaymentType: dpType,
    downpaymentValue: Number(dpValue || NaN),
    amountFinancedOverride: amountFinanced === "" ? null : Number(amountFinanced),
    termMonths: termMonths === "" ? null : Number(termMonths),
    bankName: bank,
    bankRates,
  }), [unitPrice, dpType, dpValue, amountFinanced, termMonths, bank, bankRates]);

  const existingLoans = new Set((record?.existing_loans ?? []) as string[]);

  function onToggleCoBorrower(next: boolean) {
    if (!next && coExisting) {
      const ok = window.confirm("Remove saved Co-borrower / Co-maker details from this financing application? This will delete the co-borrower record when you save.");
      if (!ok) return;
      setRemoveCoBorrower(true);
    } else {
      setRemoveCoBorrower(false);
    }
    setHasCoBorrower(next);
  }

  return (
    <form action={formAction} className="space-y-3">
      {record ? <input type="hidden" name="id" value={record.id} /> : null}
      {removeCoBorrower ? <input type="hidden" name="remove_co_borrower" value="true" /> : null}

      {state.error ? (
        <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-[12px] text-destructive">{state.error}</p>
      ) : null}
      <Card>
        <CardHeader className="p-3.5"><CardTitle>Application Details</CardTitle></CardHeader>
        <CardContent className="grid gap-3 p-3.5 pt-0 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="lead_id">Prospect *</Label>
            <Select id="lead_id" name="lead_id" required value={leadId} onChange={(event) => onLeadChange(event.target.value)}>
              <option value="">Select a prospect</option>
              {leads.map((lead) => (<option key={lead.id} value={lead.id}>{lead.lead_code} — {lead.prospect_name}</option>))}
            </Select>
            <p className="text-[11px] text-muted-foreground">Prospect details auto-fill blank/untouched borrower fields on selection. Existing saved/manual values are not overwritten.</p>
            {nameParseNote ? <p className="text-[11px] text-amber-700 dark:text-amber-300">{nameParseNote}</p> : null}
          </div>
          <div className="space-y-1.5"><Label htmlFor="application_date">Application date</Label><Input id="application_date" name="application_date" type="date" defaultValue={record?.application_date ?? record?.date_submitted ?? today} /></div>
          <div className="space-y-1.5"><Label htmlFor="date_submitted">Date submitted</Label><Input id="date_submitted" name="date_submitted" type="date" defaultValue={record?.date_submitted ?? today} /></div>
          <div className="space-y-1.5"><Label htmlFor="grm">GRM</Label><Input id="grm" name="grm" defaultValue={record?.grm ?? ""} /></div>
          <div className="space-y-1.5"><Label htmlFor="mp_name">MP (Marketing Professional)</Label><Input id="mp_name" name="mp_name" defaultValue={record?.mp_name ?? mpName ?? ""} /></div>
          <div className="space-y-1.5"><Label htmlFor="best_time_to_call">Best time to call</Label><Input id="best_time_to_call" name="best_time_to_call" defaultValue={record?.best_time_to_call ?? ""} /></div>
          <div className="space-y-1.5"><Label htmlFor="attachments_note">Attachments (checklist / notes)</Label><Input id="attachments_note" name="attachments_note" defaultValue={record?.attachments_note ?? ""} placeholder="e.g. Valid ID, COE, Payslip" /></div>
          <div className="space-y-1.5"><Label htmlFor="domain_email">Remarks / Domain Email</Label><Input id="domain_email" name="domain_email" defaultValue={record?.domain_email ?? ""} /></div>
          <div className="space-y-1.5"><Label htmlFor="application_status">Application status *</Label>
            <Select id="application_status" name="application_status" required defaultValue={record?.application_status ?? statuses[0]}>
              {statuses.map((status) => (<option key={status} value={status}>{status}</option>))}
            </Select>
          </div>
          <div className="space-y-1.5"><Label htmlFor="lead_source">Source of Sale</Label>
            <Select id="lead_source" name="lead_source" value={source} onChange={(event) => setSource(event.target.value)}>
              <option value="">—</option>
              {sources.map((value) => (<option key={value} value={value}>{value}</option>))}
            </Select>
            <input type="hidden" name="source_of_sale" value={source} />
            <p className="text-[11px] text-muted-foreground">Uses the prospect&apos;s Lead Source (canonical). Changes here update the linked prospect.</p>
          </div>
          <div className="space-y-1.5"><Label htmlFor="date_approval">Date approved</Label><Input id="date_approval" name="date_approval" type="date" defaultValue={record?.date_approval ?? ""} /></div>
          <div className="space-y-1.5"><Label htmlFor="approved_dp">Approved DP (rate or amount)</Label><Input id="approved_dp" name="approved_dp" type="number" step="0.01" min="0" defaultValue={record?.approved_dp ?? ""} placeholder="0.20 / amount" /></div>
          <div className="space-y-1.5"><Label htmlFor="date_released">Date released</Label><Input id="date_released" name="date_released" type="date" defaultValue={record?.date_released ?? ""} /></div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="p-3.5"><CardTitle>Vehicle and Financing Details</CardTitle></CardHeader>
        <CardContent className="grid gap-3 p-3.5 pt-0 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="preferred_model">Model / Variant</Label>
            <Input id="preferred_model" name="preferred_model" list="financing-model-options" value={model} onChange={(e) => { void onVehicleChange(e.target.value); }} />
            <datalist id="financing-model-options">
              {FINANCING_VEHICLE_REFERENCES.map((v) => (<option key={v.name} value={v.name} />))}
              {models.map((row) => (<option key={`m-${row.id}`} value={row.name} />))}
            </datalist>
            <p className="text-[11px] text-muted-foreground">Selecting a prospect auto-fills the vehicle/model and unit price from linked costing/quotation when available. Unit price remains editable.</p>
          </div>
          <div className="space-y-1.5"><Label htmlFor="unit_price">Unit Price</Label><Input id="unit_price" name="unit_price" type="number" min="0" step="0.01" value={unitPrice} onChange={(e) => { const v=e.target.value; setUnitPriceTouched(true); setUnitPriceSource("manual"); setUnitPrice(v); if (!amountFinancedTouched) { const nextDp = calculateDownpaymentAmount(Number(v || NaN), dpType, Number(dpValue || NaN)); const nextAf = calculateAmountFinanced(Number(v || NaN), nextDp); setAmountFinanced(nextAf == null ? "" : String(nextAf)); } }} /></div>
          <div className="space-y-1.5"><Label htmlFor="downpayment_type">Downpayment Type</Label>
            <Select id="downpayment_type" name="downpayment_type" value={dpType} onChange={(e) => { const nextType=(e.target.value as ""|"percentage"|"amount") || ""; setDpType(nextType); if (!amountFinancedTouched) { const nextDp = calculateDownpaymentAmount(Number(unitPrice || NaN), nextType, Number(dpValue || NaN)); const nextAf = calculateAmountFinanced(Number(unitPrice || NaN), nextDp); setAmountFinanced(nextAf == null ? "" : String(nextAf)); } }}>
              <option value="">—</option>
              <option value="percentage">Percentage (%)</option>
              <option value="amount">Fixed Amount (PHP)</option>
            </Select>
          </div>
          <div className="space-y-1.5"><Label htmlFor="downpayment_value">Downpayment ({dpType === "percentage" ? "%" : dpType === "amount" ? "PHP" : "value"})</Label><Input id="downpayment_value" name="downpayment_value" type="number" min="0" step="0.01" value={dpValue} onChange={(e) => { const v=e.target.value; setDpValue(v); if (!amountFinancedTouched) { const nextDp = calculateDownpaymentAmount(Number(unitPrice || NaN), dpType, Number(v || NaN)); const nextAf = calculateAmountFinanced(Number(unitPrice || NaN), nextDp); setAmountFinanced(nextAf == null ? "" : String(nextAf)); } }} /></div>
          <div className="space-y-1.5"><Label>Downpayment Amount (computed)</Label><Input value={dpAmount == null ? "" : dpAmount.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} readOnly className="bg-muted/40" /></div>
          <div className="space-y-1.5"><Label htmlFor="amount_financed">Amount Financed</Label><Input id="amount_financed" name="amount_financed" type="number" min="0" step="0.01" value={amountFinanced} onChange={(e) => { setAmountFinancedTouched(true); setAmountFinanced(e.target.value); }} />
            <p className="text-[11px] text-muted-foreground">Auto-computed as Unit Price less Downpayment (editable if needed by existing workflow).</p>
          </div>
          <div className="space-y-1.5"><Label htmlFor="bank">Bank / Financing Channel</Label>
            <Select id="bank" name="bank" value={bank} onChange={(e) => setBank(e.target.value)}>
              <option value="">—</option>
              {banks.map((b) => (<option key={b} value={b}>{b}</option>))}
            </Select>
          </div>
          <div className="space-y-1.5"><Label htmlFor="term_months">Term (months)</Label>
            <Input id="term_months" name="term_months" type="number" min="1" step="1" list="financing-term-options" value={termMonths} onChange={(e) => setTermMonths(e.target.value)} />
            <datalist id="financing-term-options">{termOptions.map((t) => <option key={t} value={String(t)} />)}</datalist>
            {termOptions.length > 0 ? <p className="text-[11px] text-muted-foreground">Available configured terms for selected bank: {termOptions.join(", ")}.</p> : <p className="text-[11px] text-muted-foreground">No configured bank-term rates found for selected bank (or no published bank rates).</p>}
          </div>
          <div className="space-y-1.5"><Label htmlFor="monthly_amortization">Monthly Amortization (auto)</Label>
            <Input id="monthly_amortization" name="monthly_amortization_display" readOnly value={amort.monthlyAmortization == null ? "" : amort.monthlyAmortization.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} className="bg-muted/40" />
            <input type="hidden" name="monthly_amortization" value={amort.monthlyAmortization == null ? "" : String(amort.monthlyAmortization)} />
            <input type="hidden" name="amortization_method" value={amort.method ?? ""} />
            <input type="hidden" name="amortization_rate_percent" value={amort.aorPercent == null ? "" : String(amort.aorPercent)} />
            <input type="hidden" name="amortization_bank_rate_id" value={amort.matchedRateId ?? ""} />
            {amort.warning ? <p className="text-[11px] text-amber-700 dark:text-amber-300">{amort.warning}</p> : amort.monthlyAmortization != null ? <p className="text-[11px] text-muted-foreground">Calculated using {amort.matchedBankName} AOR add-on rate ({((amort.aorPercent ?? 0) * 100).toFixed(4)}%) for {amort.matchedTermMonths} months.</p> : <p className="text-[11px] text-muted-foreground">Select bank, term, unit price, and downpayment to auto-calculate.</p>}
          </div>
        </CardContent>
      </Card>

      <BorrowerFields prefix="principal" title="Principal Borrower" values={principal} onChange={(k, v) => setPrincipal((p) => ({ ...p, [k]: v }))} />

      <Card>
        <CardHeader className="p-3.5"><CardTitle>Co-borrower / Co-maker (optional)</CardTitle></CardHeader>
        <CardContent className="p-3.5 pt-0 space-y-3">
          <label className="flex items-center gap-2 text-[13px]">
            <input type="checkbox" checked={hasCoBorrower} onChange={(e) => onToggleCoBorrower(e.target.checked)} />
            Include co-borrower / co-maker details
          </label>
          {hasCoBorrower ? <input type="hidden" name="has_co_borrower" value="true" /> : null}
          {coExisting && !hasCoBorrower ? <p className="text-[11px] text-amber-700 dark:text-amber-300">Co-borrower record exists and will be removed when you save.</p> : null}
        </CardContent>
      </Card>

      {hasCoBorrower ? <BorrowerFields prefix="co_borrower" title="Co-borrower / Co-maker" values={coBorrower} onChange={(k, v) => setCoBorrower((p) => ({ ...p, [k]: v }))} showRelationship /> : null}

      <Card>
        <CardHeader className="p-3.5"><CardTitle>Additional Information</CardTitle></CardHeader>
        <CardContent className="grid gap-4 p-3.5 pt-0 sm:grid-cols-2">
          <div className="space-y-2">
            <Label>Buyer Type</Label>
            <div className="space-y-1.5">{BUYER_TYPES.map((v)=>(<label key={v} className="flex items-center gap-2 text-[13px]"><input type="radio" name="buyer_type" value={v} defaultChecked={record?.buyer_type === v} />{v}</label>))}</div>
          </div>
          <div className="space-y-2">
            <Label>Purpose of Buying</Label>
            <div className="space-y-1.5">{PURPOSES_OF_BUYING.map((v)=>(<label key={v} className="flex items-center gap-2 text-[13px]"><input type="radio" name="purpose_of_buying" value={v} defaultChecked={record?.purpose_of_buying === v} />{v}</label>))}</div>
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label>Existing Loans</Label>
            <div className="flex flex-wrap gap-4">{EXISTING_LOAN_OPTIONS.map((v)=>(<label key={v} className="flex items-center gap-2 text-[13px]"><input type="checkbox" name="existing_loans" value={v} defaultChecked={existingLoans.has(v)} />{v}</label>))}</div>
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="remarks">Remarks</Label>
            <Textarea id="remarks" name="remarks" rows={3} defaultValue={record?.remarks ?? ""} />
          </div>
        </CardContent>
      </Card>

      {record ? <p className="text-[11px] text-muted-foreground">Preview/Print uses saved application data. Save changes first if you want the latest edits in the PDF.</p> : null}
      <div className="flex justify-end gap-2">
        {record ? <Button asChild variant="outline" type="button"><Link href={`/print/financing-application?id=${record.id}&autoprint=1`} target="_blank">Preview / Print Application</Link></Button> : null}
        <Button asChild variant="outline" type="button"><Link href="/financing">Cancel</Link></Button>
        <Button type="submit" pending={pending} pendingText="Saving…"><Save />{record ? "Save application" : "Add application"}</Button>
      </div>
    </form>
  );
}
