"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useRef, useState } from "react";
import { PrintAuto } from "@/components/print/print-auto";
import { CostingPrintDocument } from "@/components/print/costing-print-document";
import { computeCosting, DEFAULT_COSTING_RULE_CONFIG } from "@/lib/costing/engine";
import { normalizeCostingRuleConfig } from "@/lib/costing/rules";
import type { CostingInputs, CostingResult } from "@/lib/costing/types";

function normalizeInput(input: any, ruleConfig: any): CostingInputs {
  const raw = (input && typeof input === "object") ? input : {};
  const costingType = raw.costingType === "pc" ? "pc" : "regular";
  const cmfMode = raw.cmfMode === "manual" ? "manual" : "auto";
  const cmfManualOverride = raw.cmfManualOverride == null || raw.cmfManualOverride === "" ? null : Number(raw.cmfManualOverride);
  const normalized: CostingInputs = {
    vehicleName: String(raw.vehicleName ?? ""),
    modelGroup: Number(raw.modelGroup) === 2 ? 2 : 1,
    srp: Number(raw.srp ?? 0),
    dealerPrice: Number(raw.dealerPrice ?? 0),
    downPaymentPercent: Number(raw.downPaymentPercent ?? 0),
    termMonths: Number(raw.termMonths ?? 0),
    aorPercent: Number(raw.aorPercent ?? 0),
    totalDiSiPercent: Number(raw.totalDiSiPercent ?? 0),
    siPercent: costingType === "pc" ? 0 : Number(raw.siPercent ?? 0),
    commission: costingType === "pc" ? 0 : Number(raw.commission ?? 0),
    dealerObligatedDiscount: Number(raw.dealerObligatedDiscount ?? 0),
    additionalRebate: Number(raw.additionalRebate ?? 0),
    additionalDiscount: Number(raw.additionalDiscount ?? 0),
    cmyCashPromo: Number(raw.cmyCashPromo ?? 0),
    tmpRebate: Number(raw.tmpRebate ?? 0),
    toyotaInsureSubsidy: Number(raw.toyotaInsureSubsidy ?? 0),
    lto: Number(raw.lto ?? 0),
    insurance: Number(raw.insurance ?? 0),
    insurancePaid: Number(raw.insurancePaid ?? 0),
    tint: Number(raw.tint ?? 0),
    fullWindshield: Number(raw.fullWindshield ?? 0),
    seatCover: Number(raw.seatCover ?? 0),
    ewd: Number(raw.ewd ?? 0),
    doorHandleFreebies: Number(raw.doorHandleFreebies ?? 0),
    pdiGasPms: Number(raw.pdiGasPms ?? 0),
    businessTax: Number(raw.businessTax ?? 0),
    costOfMoney: Number(raw.costOfMoney ?? 0),
    doaFee: Number(raw.doaFee ?? 0),
    extendedWarranty: Number(raw.extendedWarranty ?? 0),
    netCmf: Number(raw.netCmf ?? 0),
    dealerInsuranceExpense: Number(raw.dealerInsuranceExpense ?? 0),
    paidAccessories: Number(raw.paidAccessories ?? 0),
    mode: raw.mode === "manual" ? "manual" : "automatic",
    targetUnitIncomePercent: Number(raw.targetUnitIncomePercent) === 0.01 ? 0.01 : 0.0126,
    costingType,
    bankName: String(raw.bankName ?? ""),
    cmfMode,
    cmfManualOverride: cmfMode === "manual" ? cmfManualOverride : null,
    ruleConfig,
    inputVatOverride: raw.inputVatOverride == null ? null : Number(raw.inputVatOverride),
    aorMissing: !!raw.aorMissing,
    totalDiSiMissing: !!raw.totalDiSiMissing,
  };
  return normalized;
}

export default function CostingPrintPage() {
  const [state, setState] = useState<{ input: CostingInputs; result: CostingResult; meta: any } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [auto, setAuto] = useState(false);
  const loadedRef = useRef(false);

  useEffect(() => {
    if (loadedRef.current) return;
    loadedRef.current = true;
    const sp = new URLSearchParams(window.location.search);
    const id = sp.get("id");
    const draftKey = sp.get("draftKey");
    const shouldAuto = sp.get("autoprint") === "1";
    queueMicrotask(() => { if (shouldAuto) setAuto(true); });
    (async () => {
      try {
        if (draftKey) {
          const raw = localStorage.getItem(draftKey);
          if (!raw) throw new Error("Draft costing not found. Please click Print / Save as PDF again.");
          try { localStorage.removeItem(draftKey); } catch {}
          const decoded = JSON.parse(raw);
          const config = normalizeCostingRuleConfig(decoded.ruleConfig || decoded.input?.ruleConfigSnapshot || DEFAULT_COSTING_RULE_CONFIG);
          const normalized = normalizeInput(decoded.input || {}, config);
          const result = computeCosting(normalized);
          setState({ input: { ...normalized, netCmf: result.cmf }, result, meta: decoded });
          return;
        }
        if (id) {
          const res = await fetch(`/api/costing/save?id=${encodeURIComponent(id)}`);
          const data = await res.json();
          const row = data?.rows?.[0];
          if (!row) throw new Error("Costing not found.");
          const input = row.inputs || {};
          const config = normalizeCostingRuleConfig(input.ruleConfigSnapshot || DEFAULT_COSTING_RULE_CONFIG);
          const normalized = normalizeInput(input, config);
          const result = computeCosting(normalized);
          setState({ input: { ...normalized, netCmf: result.cmf }, result, meta: row });
          return;
        }
        throw new Error("Missing costing reference.");
      } catch (e: any) {
        setErr(e?.message || "Failed to load costing.");
      }
    })();
  }, []);

  if (err) return <main className="p-8 text-sm text-black bg-white min-h-screen">{err}</main>;
  if (!state) return <main className="p-8 text-sm text-black bg-white min-h-screen">Loading document…</main>;
  const m = state.meta || {};
  return (
    <main className="print-root">
      {auto ? <PrintAuto /> : null}
      <CostingPrintDocument
        costingCode={m.costing_code || "DRAFT"}
        customerName={m.customer_name || m.input?.customerName || ""}
        mpName={m.mp_name || m.mpName || ""}
        groupName={m.group_name || m.groupName || ""}
        costingDate={m.costing_date || m.costingDate || ""}
        notes={m.notes || ""}
        bankName={state.input.bankName || m.bank_name || ""}
        termMonths={state.input.termMonths || m.term_months || 0}
        input={state.input}
        result={state.result}
      />
    </main>
  );
}
