/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useMemo, useState } from "react";
import { computeCosting, DEFAULT_COSTING_RULE_CONFIG, computeAutoCmf } from "@/lib/costing/engine";
import type { CostingRuleConfig } from "@/lib/costing/types";
import type { CostingInputs } from "@/lib/costing/types";
import { resolveToyotaInsureReferenceFields } from "@/lib/costing/reference-mapping";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { VehicleCombobox } from "@/components/costing/vehicle-combobox";
import { resolveVehicleSelection, vehicleLabel, type RefVehicle } from "@/lib/costing/vehicle-match";

type LeadPick = { id: string; lead_code: string; prospect_name: string; preferred_model: string | null };

type RefData = { version: any; vehicles: any[]; bankRates: any[]; insurance: any[]; cifs: any[]; rebates: any[] };

const peso = (n: number) => n.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = (n: number) => `${(n * 100).toFixed(2)}%`;
const n = (v: string) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };

export function CostingCalculator({ leads, defaultLeadId, defaultCostingId, mpName }: { leads: LeadPick[]; defaultLeadId?: string; defaultCostingId?: string; mpName: string; mpEmail: string; mpPhone: string }) {
  const [refs, setRefs] = useState<RefData | null>(null);
  const [refErr, setRefErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string>("");
  const [savedCode, setSavedCode] = useState<string>("");
  const [history, setHistory] = useState<any[]>([]);
  const [refSnapshot, setRefSnapshot] = useState<Record<string, unknown> | null>(null);
  const [overrideConfirmed, setOverrideConfirmed] = useState(false);
  const [overrideAckKey, setOverrideAckKey] = useState("");

  const [leadId, setLeadId] = useState(defaultLeadId ?? "");
  const [customerName, setCustomerName] = useState("");
  const [groupName, setGroupName] = useState("");
  const [costingDate, setCostingDate] = useState(() => defaultCostingId ? "" : new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year:'numeric', month:'2-digit', day:'2-digit' }).format(new Date()));
  const [vehicleQuery, setVehicleQuery] = useState("");
  const [selectedVehicleId, setSelectedVehicleId] = useState("");
  const [vehicleMatchNote, setVehicleMatchNote] = useState<string | null>(null);
  const [mode, setMode] = useState<"automatic" | "manual">("automatic");
  const [target, setTarget] = useState<"0.0126" | "0.01">("0.0126");
  const [group, setGroup] = useState<"1" | "2">("1");
  const [vehicleName, setVehicleName] = useState("");
  const [srp, setSrp] = useState("0");
  const [dealerPrice, setDealerPrice] = useState("0");
  const [dp, setDp] = useState("20");
  const [term, setTerm] = useState("60");
  const [bankName, setBankName] = useState("");
  const [aor, setAor] = useState("0");
  const [diSi, setDiSi] = useState("0");
  const [si, setSi] = useState("3");
  const [dealerDiscount, setDealerDiscount] = useState("0");
  const [additionalDiscount, setAdditionalDiscount] = useState("0");
  const [additionalRebate, setAdditionalRebate] = useState("0");
  const [cif, setCif] = useState("0");
  const [tmpRebate, setTmpRebate] = useState("0");
  const [toyotaInsureSubsidy, setToyotaInsureSubsidy] = useState("0");
  const [lto, setLto] = useState("0");
  const [insurance, setInsurance] = useState("0");
  const [insurancePaid, setInsurancePaid] = useState("0");
  const [dealerInsExpense, setDealerInsExpense] = useState("0");
  const [tint, setTint] = useState("0");
  const [fws, setFws] = useState("0");
  const [seatCover, setSeatCover] = useState("0");
  const [ewd, setEwd] = useState("0");
  const [doaf, setDoaf] = useState("0");
  const [ew, setEw] = useState("0");
  const [pdi, setPdi] = useState("0");
  const [commission, setCommission] = useState("1000");
  const [cmf, setCmf] = useState("0");
  const [paidAccessories, setPaidAccessories] = useState("0");
  const [notes, setNotes] = useState("");
  const [ruleConfig, setRuleConfig] = useState<CostingRuleConfig>(DEFAULT_COSTING_RULE_CONFIG);
  const [costingType, setCostingType] = useState<"regular"|"pc">(DEFAULT_COSTING_RULE_CONFIG.defaultCostingType);
  const [cmfMode, setCmfMode] = useState<"auto"|"manual">("auto");
  const [cmfManual, setCmfManual] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [lastRegularCommission, setLastRegularCommission] = useState("1000");
  const [lastRegularSi, setLastRegularSi] = useState("3");

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        const [refRes, settingsRes] = await Promise.all([fetch("/api/costing/reference"), fetch("/api/costing/settings")]);
        const d = await refRes.json();
        const s = await settingsRes.json().catch(()=>null);
        if (!mounted) return;
        const cfg = (s?.config || DEFAULT_COSTING_RULE_CONFIG) as CostingRuleConfig;
        setRuleConfig(cfg);
        if (d.error) { setRefErr(d.error); }
        else {
          setRefs(d);
          if (!defaultCostingId) {
            // apply defaults for new costing
            setCostingType(cfg.defaultCostingType || 'regular');
            setMode(cfg.defaultDealerDiscountMode || 'automatic');
            setTarget(String(cfg.defaultTargetUnitIncomePercent ?? 0.0126) as '0.0126'|'0.01');
            const desiredBank = cfg.defaultBankName || 'TFSPH';
            const names = Array.from(new Set((d.bankRates||[]).map((r:any)=>String(r.bank_name)))) as string[];
            const pick = names.find((b:string)=> b.toUpperCase() === String(desiredBank).toUpperCase())
              || names.find((b:string)=> b.toUpperCase().includes('TFSPH') || b.toUpperCase().includes('TFS'))
              || desiredBank;
            const desiredTerm = Number(cfg.defaultTermMonths || 60);
            const row = (d.bankRates||[]).find((r:any)=> String(r.bank_name) === pick && Number(r.term_months) === desiredTerm);
            setBankName(pick);
            setTerm(String(desiredTerm));
            if (row) {
              const aorIsMissing = row.aor_percent == null;
              const diIsMissing = row.total_di_si_percent == null;
              setAorMissing(aorIsMissing); setDiSiMissing(diIsMissing);
              setAor(aorIsMissing ? "" : String((Number(row.aor_percent) * 100).toFixed(4)).replace(/\.?0+$/,''));
              setDiSi(diIsMissing ? "" : String((Number(row.total_di_si_percent) * 100).toFixed(4)).replace(/\.?0+$/,''));
              if (aorIsMissing || diIsMissing) setSaveMsg(`Default ${pick} ${desiredTerm}-month rate is incomplete. Select a valid bank/term before finalizing.`);
            } else {
              setSaveMsg(`Default ${pick} ${desiredTerm}-month rate was not found in published reference. Select a valid bank/term.`);
            }
          }
          // auto-match default prospect after refs load
          const lead = leads.find((l)=>l.id===leadId);
          const preferred = (lead?.preferred_model || '').trim();
          if (!selectedVehicleId && preferred && !refSnapshot && !defaultCostingId) {
            const vlist = ((d.vehicles ?? []) as RefVehicle[]).filter((v:any)=> ((v.metadata||{}).is_available_for_costing !== false) && v.srp != null && v.dealer_price != null);
            const resolved = resolveVehicleSelection(preferred, vlist);
            if (resolved.kind === 'exact' && resolved.vehicle) {
              const v:any = resolved.vehicle;
              setSelectedVehicleId(v.id);
              setVehicleName(String(v.variant || v.model_name || ''));
              setVehicleQuery(vehicleLabel(v as RefVehicle));
              setSrp(String(v.srp ?? 0)); setDealerPrice(String(v.dealer_price ?? 0)); setLto(String(v.lto ?? 0)); setTint(String(v.tint ?? 0)); setFws(String((v.metadata?.fws_lumina ?? 0) || 0)); setSeatCover(String(v.seat_cover ?? 0)); setEw(String(v.extended_warranty ?? 0)); setPdi(String(v.pdi_gas_pms ?? 0)); setCommission(String(v.commission ?? 1000)); setLastRegularCommission(String(v.commission ?? 1000)); setDoaf(String((v.metadata?.doaf ?? 0) || 0));
              if (v.model_group === 1 || v.model_group === 2) setGroup(String(v.model_group) as any);
              const ins = (d.insurance||[]).find((r:any)=> String(r.model_name||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()===String(v.variant||v.model_name||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim());
              const reb = (d.rebates||[]).find((r:any)=> String(r.model_name||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()===String(v.variant||v.model_name||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim());
              const cf = (d.cifs||[]).find((r:any)=> String(r.model_name||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()===String(v.variant||v.model_name||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim());
              setDealerInsExpense(String(ins?.insurance_cost ?? 0)); setToyotaInsureSubsidy(ins?.isNoSubsidy ? "0" : String(ins?.subsidy ?? 0));
              setTmpRebate(String(reb?.metadata?.tmp_rebate ?? reb?.rebate_amount ?? 0)); setCif(cf ? (cf.is_no_incentive ? "0" : String(cf.amount ?? 0)) : "0");
              setRefSnapshot({ vehicleName: v.variant||v.model_name, srp:v.srp??null, dealerPrice:v.dealer_price??null, lto:v.lto??null, tint:v.tint??null, fws:(v.metadata?.fws_lumina??0)||0, seatCover:v.seat_cover??null, doaf:(v.metadata?.doaf??0)||0, extendedWarranty:v.extended_warranty??null, pdiGasPms:v.pdi_gas_pms??null, commission:v.commission??1000, modelGroup:v.model_group??null, dealerInsuranceExpense:ins?.insurance_cost??null, toyotaInsureSubsidy:ins?.isNoSubsidy?0:(ins?.subsidy??null), tmpRebate:reb?(reb.metadata?.tmp_rebate??reb.rebate_amount??null):null, cmyCashPromo:cf?(cf.is_no_incentive?0:(cf.amount??null)):null });
              setVehicleMatchNote(`Auto-matched prospect vehicle to published reference: ${vehicleLabel(v as RefVehicle)}.`);
            } else if (resolved.kind === 'ambiguous') {
              setVehicleQuery(preferred); setVehicleName(preferred); setVehicleMatchNote(`Found ${resolved.matches.length} matching published vehicles for "${preferred}". Select the correct variant.`);
            } else if (preferred) {
              setVehicleQuery(preferred); setVehicleName(preferred); setVehicleMatchNote(`No published reference matched "${preferred}". Search and select the correct vehicle variant.`);
            }
          }
        }
      } catch(e:any) {
        if (mounted) setRefErr(String(e?.message||e));
      }
    };
    void load();
    return () => { mounted = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (defaultCostingId) { void loadCosting(defaultCostingId); } 
  }, [defaultCostingId]);






  useEffect(() => {
    const url = leadId ? `/api/costing/save?leadId=${encodeURIComponent(leadId)}` : `/api/costing/save`;
    fetch(url).then(r=>r.json()).then(d=>{ if(Array.isArray(d.rows)) setHistory(d.rows); }).catch(()=>{});
  }, [leadId, savedId]);

  const vehicles = useMemo(() => ((refs?.vehicles ?? []) as RefVehicle[]).filter((v:any) => {
    const meta = (v.metadata || {}) as any;
    if (meta.is_available_for_costing === false) return false;
    return v.srp != null && v.dealer_price != null;
  }), [refs]);


  function normKeyLocal(v: unknown) { return String(v ?? '').replace(/\s+/g,' ').trim().toLowerCase(); }
  function normVariantLocal(v: unknown) { return normKeyLocal(v).replace(/[^a-z0-9]+/g,' ').trim(); }
  function findRefRow(rows: any[], lot: string, variant: string) {
    const nLot = normKeyLocal(lot);
    const nVar = normVariantLocal(variant);
    const hit = rows.find((r:any)=> nLot && normKeyLocal(r.lot_code)===nLot && normVariantLocal(r.model_name||r.variant)===nVar);
    if (hit) return { row: hit, ambiguous: false };
    const byVar = rows.filter((r:any)=> nVar && normVariantLocal(r.model_name||r.variant)===nVar);
    if (byVar.length === 1) return { row: byVar[0], ambiguous: false };
    if (byVar.length > 1) {
      const byVarLot = byVar.filter((r:any)=> nLot && normKeyLocal(r.lot_code)===nLot);
      if (byVarLot.length === 1) return { row: byVarLot[0], ambiguous: false };
      return { row: null, ambiguous: true };
    }
    const byLot = rows.filter((r:any)=> nLot && normKeyLocal(r.lot_code)===nLot);
    if (byLot.length === 1) return { row: byLot[0], ambiguous: false };
    if (byLot.length > 1) return { row: null, ambiguous: true };
    return { row: null, ambiguous: false };
  }

  function clearVehicleReferenceFields() {
    setSelectedVehicleId("");
    setRefSnapshot(null);
    setOverrideConfirmed(false);
    setOverrideAckKey("");
    setSrp("0");
    setDealerPrice("0");
    setLto("0");
    setInsurance("0");
    setInsurancePaid("0");
    setTint("0");
    setFws("0");
    setSeatCover("0");
    setEw("0");
    setPdi("0");
    setCommission("1000");
    setDoaf("0");
    setDealerInsExpense("0");
    setToyotaInsureSubsidy("0");
    setTmpRebate("0");
    setCif("0");
    setGroup("1");
  }

  function autoMatchPreferred(preferred: string) {
    const q = preferred.trim();
    if (!q) {
      setVehicleName("");
      setVehicleQuery("");
      setVehicleMatchNote(null);
      return;
    }
    if (!refs || vehicles.length === 0) {
      setVehicleName(q);
      setVehicleQuery(q);
      setVehicleMatchNote("Reference data is loading. Vehicle will auto-match when available.");
      return;
    }
    const resolved = resolveVehicleSelection(q, vehicles);
    if (resolved.kind === "exact" && resolved.vehicle) {
      applyVehicle(resolved.vehicle);
      setVehicleMatchNote(`Auto-matched prospect vehicle to published reference: ${vehicleLabel(resolved.vehicle)}.`);
    } else if (resolved.kind === "ambiguous") {
      setVehicleName(q);
      setVehicleQuery(q);
      setVehicleMatchNote(`Found ${resolved.matches.length} matching published vehicles for "${q}". Select the correct variant.`);
    } else {
      setVehicleName(q);
      setVehicleQuery(q);
      setVehicleMatchNote(`No published reference matched "${q}". Search and select the correct vehicle variant.`);
    }
  }

  function applyVehicle(v: any) {
    const name = String(v.variant || v.model_name || "");
    const lot = String(v.lot_code || "");
    const vname = name;
    const insMatch = findRefRow(refs?.insurance||[], lot, vname);
    const rebMatch = findRefRow(refs?.rebates||[], lot, vname);
    const cfMatch = findRefRow(refs?.cifs||[], lot, vname);
    const ins = insMatch.row;
    const reb = rebMatch.row;
    const cf = cfMatch.row;
    const ambiguous: string[] = [];
    if (insMatch.ambiguous) ambiguous.push('insurance');
    if (rebMatch.ambiguous) ambiguous.push('rebate');
    if (cfMatch.ambiguous) ambiguous.push('CIF');
    if (ambiguous.length) setSaveMsg(`Warning: ambiguous ${ambiguous.join(', ')} reference match for selected vehicle. Review values before saving.`);
    else setSaveMsg(null);

    setSelectedVehicleId(v.id);
    setVehicleName(name);
    setVehicleQuery(vehicleLabel(v as RefVehicle));
    setSrp(String(v.srp ?? 0));
    setDealerPrice(String(v.dealer_price ?? 0));
    setLto(String(v.lto ?? 0));
    setTint(String(v.tint ?? 0));
    setFws(String((v.metadata?.fws_lumina ?? 0) || 0));
    setSeatCover(String(v.seat_cover ?? 0));
    setEw(String(v.extended_warranty ?? 0));
    setPdi(String(v.pdi_gas_pms ?? 0));
    setCommission(String(v.commission ?? 1000));
    setDoaf(String((v.metadata?.doaf ?? 0) || 0));
    if (v.model_group === 1 || v.model_group === 2) setGroup(String(v.model_group) as "1"|"2");
    const insFields = resolveToyotaInsureReferenceFields(ins);
    setDealerInsExpense(String(insFields.dealerInsuranceExpense ?? 0));
    setToyotaInsureSubsidy(String(insFields.toyotaInsureSubsidy ?? 0));
    setInsurance(String(insFields.insuranceFree ?? 0));
    setTmpRebate(String(reb?.metadata?.tmp_rebate ?? reb?.rebate_amount ?? 0));
    setCif(cf ? (cf.is_no_incentive ? "0" : String(cf.amount ?? 0)) : "0");

    const snap: Record<string, unknown> = {
      vehicleName: name,
      srp: v.srp ?? null,
      dealerPrice: v.dealer_price ?? null,
      lto: v.lto ?? null,
      tint: v.tint ?? null,
      fws: (v.metadata?.fws_lumina ?? 0) || 0,
      seatCover: v.seat_cover ?? null,
      doaf: (v.metadata?.doaf ?? 0) || 0,
      extendedWarranty: v.extended_warranty ?? null,
      pdiGasPms: v.pdi_gas_pms ?? null,
      commission: v.commission ?? 1000,
      modelGroup: v.model_group ?? null,
      dealerInsuranceExpense: insFields.dealerInsuranceExpense,
      toyotaInsureSubsidy: insFields.toyotaInsureSubsidy,
      insurance: insFields.insuranceFree,
      tmpRebate: reb ? (reb.metadata?.tmp_rebate ?? reb.rebate_amount ?? null) : null,
      cmyCashPromo: cf ? (cf.is_no_incentive ? 0 : (cf.amount ?? null)) : null,
    };
    setRefSnapshot(snap);
    setOverrideConfirmed(false);
    setOverrideAckKey("");
    setVehicleMatchNote(null);
  }

  const bankNames = useMemo(() => Array.from(new Set((refs?.bankRates||[]).map((r:any)=>String(r.bank_name)))).sort(), [refs]);
  const availableTerms = useMemo(() => (refs?.bankRates||[]).filter((r:any)=>r.bank_name===bankName).sort((a:any,b:any)=>a.term_months-b.term_months), [refs, bankName]);
  const [aorMissing, setAorMissing] = useState(false);
  const [diSiMissing, setDiSiMissing] = useState(false);

  function applyBankTerm(bank: string, termMonths: number) {
    setBankName(bank); setTerm(String(termMonths));
    const row = (refs?.bankRates||[]).find((r:any)=>r.bank_name===bank && Number(r.term_months)===Number(termMonths));
    if (row) {
      const aorIsMissing = row.aor_percent == null;
      const diIsMissing = row.total_di_si_percent == null;
      setAorMissing(aorIsMissing);
      setDiSiMissing(diIsMissing);
      setAor(aorIsMissing ? "" : String((Number(row.aor_percent) * 100).toFixed(4)).replace(/\.?0+$/,''));
      setDiSi(diIsMissing ? "" : String((Number(row.total_di_si_percent) * 100).toFixed(4)).replace(/\.?0+$/,''));
      setRefSnapshot((prev)=>({ ...(prev||{}), bankName: bank, termMonths, aorPercent: row.aor_percent, totalDiSiPercent: row.total_di_si_percent, aorMissing: aorIsMissing, totalDiSiMissing: diIsMissing }));
    }
  }

  const selectedLead = leads.find((l) => l.id === leadId);

  const autoCmfPreview = computeAutoCmf({ amountFinanced: Math.max(0, n(srp) - (n(srp) * n(dp) / 100)), bankName, costingType, config: ruleConfig });
  const effectiveCmfDisplay = cmfMode === 'manual' ? cmfManual : String(autoCmfPreview.amount ?? (cmf || '0'));

  const input: CostingInputs & { customerName?: string; bankName?: string } = useMemo(() => ({
    vehicleName,
    modelGroup: Number(group) as 1 | 2,
    srp: n(srp), dealerPrice: n(dealerPrice),
    downPaymentPercent: n(dp) / 100,
    termMonths: n(term),
    aorPercent: n(aor) / 100,
    totalDiSiPercent: n(diSi) / 100,
    aorMissing: aorMissing || aor.trim()==='',
    totalDiSiMissing: diSiMissing || diSi.trim()==='',
    siPercent: costingType === 'pc' ? 0 : n(si) / 100,
    commission: costingType === 'pc' ? 0 : n(commission),
    dealerObligatedDiscount: n(dealerDiscount),
    additionalRebate: n(additionalRebate),
    additionalDiscount: n(additionalDiscount),
    cmyCashPromo: n(cif),
    tmpRebate: n(tmpRebate),
    toyotaInsureSubsidy: n(toyotaInsureSubsidy),
    lto: n(lto), insurance: n(insurance), insurancePaid: n(insurancePaid),
    tint: n(tint), fullWindshield: n(fws), seatCover: n(seatCover),
    ewd: n(ewd), doorHandleFreebies: 0, pdiGasPms: n(pdi),
    businessTax: 0, costOfMoney: 0,
    doaFee: n(doaf), extendedWarranty: n(ew),
    netCmf: cmfMode === 'manual' ? n(cmfManual) : n(String(effectiveCmfDisplay)),
    dealerInsuranceExpense: n(dealerInsExpense),
    paidAccessories: n(paidAccessories),
    mode,
    targetUnitIncomePercent: Number(target) as 0.01 | 0.0126,
    customerName,
    bankName,
    costingType,
    cmfMode,
    cmfManualOverride: cmfMode === 'manual' && cmfManual.trim() !== '' ? n(cmfManual) : null,
    ruleConfig,
  }), [vehicleName,group,srp,dealerPrice,dp,term,aor,diSi,aorMissing,diSiMissing,si,commission,dealerDiscount,additionalRebate,additionalDiscount,cif,tmpRebate,toyotaInsureSubsidy,lto,insurance,insurancePaid,tint,fws,seatCover,ewd,doaf,ew,pdi,dealerInsExpense,paidAccessories,mode,target,customerName,bankName,costingType,cmfMode,cmfManual,ruleConfig,effectiveCmfDisplay]);

  const selectedBankRate = (refs?.bankRates||[]).find((r:any)=>r.bank_name===bankName && Number(r.term_months)===Number(term));
  const srpNum = n(srp); const dealerPriceNum = n(dealerPrice);
  const hasSelectedVehicle = !!selectedVehicleId || (!!vehicleName.trim() && srpNum > 0 && dealerPriceNum > 0);
  const missingRequiredReference = !hasSelectedVehicle || srpNum <= 0 || dealerPriceNum <= 0 || !group || !term || aor.trim()==='' || diSi.trim()==='' || (selectedBankRate ? (!selectedBankRate.is_available) : false);
  const result = useMemo(() => computeCosting(input), [input]);
  const ambiguousReferenceWarnings = [
    ...(!hasSelectedVehicle ? ['No vehicle selected. Select a published vehicle reference.'] : []),
    ...(hasSelectedVehicle && srpNum <= 0 ? ['SRP is missing.'] : []),
    ...(hasSelectedVehicle && dealerPriceNum <= 0 ? ['Dealer price is missing.'] : []),
    ...(selectedVehicleId && (group !== '1' && group !== '2') ? ['Model group is ambiguous.'] : []),
    ...(selectedBankRate && !selectedBankRate.is_available ? [`Selected bank term is unavailable (missing: ${(selectedBankRate.missing_fields||[]).join(', ') || 'required rate'}).`] : []),
    ...((aor.trim()==='' || diSi.trim()==='') ? ['AOR/DI+SI rate missing for selected term.'] : []),
  ];

  const overrides = useMemo(() => {
    if (!refSnapshot) return {} as Record<string,{from:unknown;to:unknown}>;
    const current: Record<string, unknown> = {
      vehicleName, srp: n(srp), dealerPrice: n(dealerPrice), lto: n(lto), insurance: n(insurance), tint: n(tint), seatCover: n(seatCover), extendedWarranty: n(ew),
      modelGroup: Number(group), dealerInsuranceExpense: n(dealerInsExpense), toyotaInsureSubsidy: n(toyotaInsureSubsidy), tmpRebate: n(tmpRebate), cmyCashPromo: n(cif),
      aorPercent: aor.trim()==='' ? null : n(aor)/100, totalDiSiPercent: diSi.trim()==='' ? null : n(diSi)/100, bankName, termMonths: n(term),
    };
    const next: Record<string,{from:unknown;to:unknown}> = {};
    for (const [k, from] of Object.entries(refSnapshot)) {
      if (!(k in current)) continue;
      const to = current[k];
      const same = typeof from === 'number' && typeof to === 'number' ? Math.abs(from - to) < 0.0001 : String(from ?? '') === String(to ?? '');
      if (!same && !(from == null && (to === 0 || to === '' || to == null))) next[k] = { from, to };
    }
    return next;
  }, [refSnapshot, vehicleName, srp, dealerPrice, lto, insurance, tint, seatCover, ew, group, dealerInsExpense, toyotaInsureSubsidy, tmpRebate, cif, aor, diSi, bankName, term]);
  const overrideKey = JSON.stringify(overrides);
  const overrideConfirmedForCurrent = overrideConfirmed && overrideAckKey === overrideKey && overrideKey !== "{}";



  async function save(newRevision = false) {
    if (missingRequiredReference) {
      setSaveMsg('Cannot save: SRP/dealer/model group/bank term/AOR/DI+SI must be complete and available (missing rates are not allowed).');
      return;
    }
    if (Object.keys(overrides).length > 0 && !overrideConfirmedForCurrent) {
      setSaveMsg('Reference-backed values were manually changed. Confirm the manual overrides before saving.');
      return;
    }
    if (result.costingType === 'pc' && !result.pcRuleConfigured) {
      setSaveMsg('Package Commission Net DI rule is not configured by admin. Save is allowed as draft, but costing is not financially validated/finalized.');
    }
    setSaving(true); setSaveMsg(null);
    try {
      const payload = { ...input, referenceSnapshot: refSnapshot, manualOverrides: overrides, manualOverrideConfirmed: overrideConfirmedForCurrent };
      const res = await fetch('/api/costing/save', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ id: newRevision ? null : (savedId || null), lead_id: leadId || null, reference_version_id: refs?.version?.id || null, customer_name: customerName || selectedLead?.prospect_name || null, mp_name: mpName, group_name: groupName || null, costing_date: costingDate, notes, input: payload, result }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Save failed');
      setSavedId(data.id); setSavedCode(data.code || ''); setSaveMsg(`Saved ${data.code || ''}${data.status === 'draft' ? ' (draft - PC rule unconfirmed)' : ''}`.trim());
    } catch(e:any) { setSaveMsg(e?.message || 'Save failed'); }
    finally { setSaving(false); }
  }

  async function loadCosting(id: string) {
    const res = await fetch(`/api/costing/save?id=${encodeURIComponent(id)}`);
    const data = await res.json();
    const row = data.rows?.[0];
    if (!row) return;
    const inp = row.inputs || {};
    setSavedId(row.id); setSavedCode(row.costing_code || ''); setLeadId(row.lead_id || ''); setCustomerName(row.customer_name || ''); setGroupName(row.group_name || ''); setCostingDate((prev)=> row.costing_date || prev);
    const vName = inp.vehicleName || row.vehicle_name || '';
    setVehicleName(vName); setVehicleQuery(vName); setSelectedVehicleId("");
    setGroup(String(inp.modelGroup || '1') === '2' ? '2' : '1'); setSrp(String(inp.srp ?? 0)); setDealerPrice(String(inp.dealerPrice ?? 0));
    setDp(String(((inp.downPaymentPercent ?? 0) * 100) || 0)); setTerm(String(inp.termMonths ?? 0)); setAor(String(((inp.aorPercent ?? 0)*100)||0)); setDiSi(String(((inp.totalDiSiPercent ?? 0)*100)||0)); setSi(String(((inp.siPercent ?? 0)*100)||0));
    setCommission(String(inp.commission ?? 0)); setDealerDiscount(String(inp.dealerObligatedDiscount ?? 0)); setAdditionalRebate(String(inp.additionalRebate ?? 0)); setAdditionalDiscount(String(inp.additionalDiscount ?? 0)); setCif(String(inp.cmyCashPromo ?? 0)); setTmpRebate(String(inp.tmpRebate ?? 0)); setToyotaInsureSubsidy(String(inp.toyotaInsureSubsidy ?? 0));
    setLto(String(inp.lto ?? 0)); setInsurance(String(inp.insurance ?? 0)); setInsurancePaid(String(inp.insurancePaid ?? 0)); setTint(String(inp.tint ?? 0)); setFws(String(inp.fullWindshield ?? 0)); setSeatCover(String(inp.seatCover ?? 0)); setEwd(String(inp.ewd ?? 0)); setDoaf(String(inp.doaFee ?? 0)); setEw(String(inp.extendedWarranty ?? 0)); setPdi(String(inp.pdiGasPms ?? 0)); setCmf(String(inp.netCmf ?? 0)); setDealerInsExpense(String(inp.dealerInsuranceExpense ?? 0)); setPaidAccessories(String(inp.paidAccessories ?? 0));
    setMode(inp.mode === 'manual' ? 'manual' : 'automatic'); setTarget((String(inp.targetUnitIncomePercent ?? 0.0126) === '0.01' ? '0.01' : '0.0126')); setBankName(inp.bankName || row.bank_name || ''); setNotes(row.notes || '');
    setAorMissing(!!inp.aorMissing); setDiSiMissing(!!inp.totalDiSiMissing);
    const loadedSnapshot = (inp.referenceSnapshot as Record<string, unknown> | null) || null;
    const loadedOverrides = (inp.manualOverrides as Record<string, {from: unknown; to: unknown}> | undefined) || {};
    setRefSnapshot(loadedSnapshot);
    setOverrideConfirmed(!!inp.manualOverrideConfirmed);
    setOverrideAckKey(inp.manualOverrideConfirmed ? JSON.stringify(loadedOverrides) : "");
    const loadedType = inp.costingType === 'pc' ? 'pc' : 'regular';
    setCostingType(loadedType);
    setCmfMode(inp.cmfMode === 'manual' ? 'manual' : 'auto');
    setCmfManual(inp.cmfManualOverride == null ? '' : String(inp.cmfManualOverride));
    if (loadedType !== 'pc') {
      setLastRegularCommission(String(inp.commission ?? 1000));
      setLastRegularSi(String(((inp.siPercent ?? 0) * 100) || 3));
    }
    if (inp.ruleConfigSnapshot) setRuleConfig(inp.ruleConfigSnapshot as any);
    setVehicleMatchNote('Loaded saved costing snapshot. Vehicle values come from the saved record; re-select a published vehicle to refresh from reference data.');
    setSaveMsg(`Loaded ${row.costing_code || row.id}`);
  }

  function duplicate() { setSavedId(''); setSavedCode(''); setSaveMsg('Duplicated as new draft (unsaved). Save to create a new costing record.'); }

  function printCosting() {
    if (!hasSelectedVehicle) { setSaveMsg('Select a vehicle before printing.'); return; }
    const key = `costing-print:${Date.now()}:${Math.random().toString(36).slice(2)}`;
    const snapshot = {
      costing_code: savedCode || 'DRAFT',
      customer_name: customerName || selectedLead?.prospect_name || '',
      mp_name: mpName || '',
      group_name: groupName,
      costing_date: costingDate,
      notes,
      ruleConfig,
      input,
      result,
    };
    try {
      localStorage.setItem(key, JSON.stringify(snapshot));
    } catch (e: any) {
      setSaveMsg(`Could not prepare print draft: ${e?.message || 'browser storage unavailable'}. Allow site storage and try again.`);
      return;
    }
    const url = `/print/costing?draftKey=${encodeURIComponent(key)}&autoprint=1`;
    const win = window.open(url, '_blank');
    if (!win) {
      setSaveMsg('Popup blocked. Allow popups for this site, then click Print / Save as PDF again. Your unsaved costing was not changed.');
    }
  }

  function onCostingTypeChange(next: 'regular'|'pc') {
    if (next === costingType) return;
    if (next === 'pc') {
      if (costingType === 'regular') {
        setLastRegularCommission(commission || '0');
        setLastRegularSi(si || '3');
      }
      setCostingType('pc');
      setCommission('0');
      setSi('0');
      setCmfMode('auto');
      return;
    }
    // back to regular
    setCostingType('regular');
    setCommission(lastRegularCommission || '1000');
    setSi(lastRegularSi || '3');
    setCmfMode('auto');
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 text-[12px] text-muted-foreground">
        <span>Reference: {refs?.version ? <strong className="text-foreground">{refs.version.name}</strong> : 'No published reference version (admin import required)'}</span>
        {refErr ? <span className="text-destructive">{refErr}</span> : null}
        {savedCode ? <span>Loaded: <strong className="text-foreground">{savedCode}</strong></span> : null}
        <span>Costing type: <strong className="text-foreground">{costingType === 'pc' ? 'Package Commission (PC)' : 'Regular'}</strong></span>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.1fr_.9fr]">
        <Card>
          <CardHeader><CardTitle>Inputs</CardTitle></CardHeader>
          <CardContent className="space-y-4">

            <div className="space-y-3">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Customer & Vehicle</div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1 sm:col-span-2"><Label>Existing prospect (C-number)</Label>
                  <Select value={leadId} onChange={(e) => {
                    const nextId = e.target.value;
                    setLeadId(nextId);
                    const l = leads.find(x=>x.id===nextId);
                    if (l){ setCustomerName(l.prospect_name); }
                    setSelectedVehicleId("");
                    setRefSnapshot(null);
                    setVehicleMatchNote(null);
                    clearVehicleReferenceFields();
                    if (l?.preferred_model) { autoMatchPreferred(l.preferred_model); } else { setVehicleName(""); setVehicleQuery(""); }
                  }}>
                    <option value="">Standalone / select prospect</option>
                    {leads.map((l) => <option key={l.id} value={l.id}>{l.lead_code} — {l.prospect_name}</option>)}
                  </Select>
                </div>
                <div className="space-y-1"><Label>Customer name</Label><Input value={customerName} onChange={e=>setCustomerName(e.target.value)} placeholder={selectedLead?.prospect_name ?? "Customer name"} /></div>
                <div className="space-y-1"><Label>Marketing Professional</Label><Input value={mpName} readOnly /></div>
                <div className="space-y-1"><Label>Group</Label><Input value={groupName} onChange={e=>setGroupName(e.target.value)} placeholder="Group / branch" /></div>
                <div className="space-y-1"><Label>Costing date</Label><Input type="date" value={costingDate} onChange={e=>setCostingDate(e.target.value)} /></div>
                <div className="sm:col-span-2">
                  <VehicleCombobox
                    vehicles={vehicles}
                    valueId={selectedVehicleId}
                    query={vehicleQuery}
                    onQueryChange={(v)=>{ setVehicleQuery(v); if (!v.trim()) { clearVehicleReferenceFields(); setVehicleName(""); setVehicleMatchNote(null); } }}
                    onSelect={(v)=>{ if (v) applyVehicle(v); else { clearVehicleReferenceFields(); setVehicleName(vehicleQuery); } }}
                    disabled={!refs?.version}
                    helperText={vehicleMatchNote || (!refs?.version ? "No published workbook reference loaded. Admin must publish costing reference data first." : "Selecting a vehicle auto-populates SRP, dealer price, and reference-backed costs.")}
                  />
                </div>
                <div className="space-y-1"><Label>SRP (auto)</Label><Input type="number" value={srp} readOnly className="bg-muted/40" /></div>
                <div className="space-y-1"><Label>Down payment %</Label><Input type="number" value={dp} onChange={e=>setDp(e.target.value)} /></div>
              </div>
            </div>

            <div className="space-y-3 border-t pt-3">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Financing Details</div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1"><Label>Costing type</Label>
                  <Select value={costingType} onChange={e=>onCostingTypeChange(e.target.value as 'regular'|'pc')}>
                    <option value="regular">Regular</option>
                    <option value="pc">Package Commission (PC)</option>
                  </Select>
                </div>
                <div className="space-y-1"><Label>Bank</Label>
                  <Select value={bankName} onChange={e=>{ const b=e.target.value; setBankName(b); const first=(refs?.bankRates||[]).find((r:any)=>r.bank_name===b && r.is_available); if(first) applyBankTerm(b, Number(first.term_months)); }}>
                    <option value="">Select bank</option>
                    {bankNames.map((b)=><option key={b} value={b}>{b}</option>)}
                  </Select>
                </div>
                <div className="space-y-1"><Label>Term (months)</Label>
                  <Select value={term} onChange={e=>applyBankTerm(bankName, Number(e.target.value))}>
                    <option value={term}>{term || 'Select term'}</option>
                    {availableTerms.map((r:any)=>(<option key={`${r.bank_name}-${r.term_months}`} value={String(r.term_months)} disabled={!r.is_available}>{r.term_months} mo {r.is_available ? '' : '(missing rate - unavailable)'}</option>))}
                  </Select>
                </div>
                <div className="space-y-1"><Label>Sales incentive (SI) %</Label>
                  <Input type="number" step="0.01" value={costingType === 'pc' ? '0' : si} onChange={e=>setSi(e.target.value)} disabled={costingType==='pc'} />
                  {costingType==='pc' ? <div className="text-[11px] text-muted-foreground">PC mode sets SI to 0%.</div> : null}
                </div>
                <div className="space-y-1 sm:col-span-2"><Label>CMF (auto-calculated)</Label>
                  <div className="flex gap-2">
                    <Input type="number" value={effectiveCmfDisplay} onChange={e=>{ setCmfMode('manual'); setCmfManual(e.target.value); setCmf(e.target.value); }} />
                    {cmfMode === 'manual' ? (
                      <Button type="button" variant="outline" onClick={()=>{ setCmfMode('auto'); setCmfManual(''); setCmf(String(result.cmfAutoAmount ?? result.cmf ?? 0)); }}>Reset to Auto</Button>
                    ) : null}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    {cmfMode === 'manual' ? 'Manual override active. Click “Reset to Auto” to use the verified formula.' : (result.cmfRuleLabel ? `Automatic: ${result.cmfRuleLabel}.` : 'No verified CMF formula for selected bank. Enter manually.')}
                  </div>
                </div>
                {selectedBankRate && !selectedBankRate.is_available ? <div className="sm:col-span-2 text-[11px] text-amber-700">Selected bank/term has missing rate data and is marked unavailable.</div> : null}
                {ambiguousReferenceWarnings.length > 0 && <div className="sm:col-span-2 rounded-md border border-amber-200 bg-amber-50 p-2 text-[12px] text-amber-800"><div className="font-medium">Check before relying on result</div><ul className="list-disc pl-5">{ambiguousReferenceWarnings.map((w,i)=><li key={i}>{w}</li>)}</ul></div>}
                {costingType === 'pc' && !result.pcRuleConfigured ? <div className="sm:col-span-2 rounded-md border border-red-200 bg-red-50 p-2 text-[12px] text-red-800">Package Commission Net DI rule is not configured by admin (needs confirmation: 1% of SRP or 1% of Amount Financed). You can save a draft, but this PC costing is not financially validated and must not be treated as an approved discount limit.</div> : null}
              </div>
            </div>

            <div className="space-y-3 border-t pt-3">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Discounts & Income Target</div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1"><Label>Target unit income</Label><Select value={target} onChange={e=>setTarget(e.target.value as "0.0126"|"0.01")}><option value="0.0126">1.26% (default)</option><option value="0.01">1.00%</option></Select></div>
                <div className="space-y-1"><Label>Discount mode</Label><Select value={mode} onChange={e=>setMode(e.target.value as "automatic"|"manual")}><option value="automatic">Automatic</option><option value="manual">Manual</option></Select></div>
                <div className="space-y-1"><Label>Dealer obligated discount</Label><Input type="number" value={mode==="automatic"?String(result.suggestedDealerObligatedDiscount):dealerDiscount} onChange={e=>setDealerDiscount(e.target.value)} readOnly={mode==="automatic"} /></div>
                <div className="space-y-1"><Label>Additional discount</Label><Input type="number" value={additionalDiscount} onChange={e=>setAdditionalDiscount(e.target.value)} /></div>
                <div className="sm:col-span-2 text-[12px] text-muted-foreground">
                  Suggested max additional discount: <strong className="text-foreground">{result.maxAdditionalDiscount == null ? 'N/A (rule/confirmation required)' : `₱ ${peso(result.maxAdditionalDiscount)}`}</strong>
                  {result.maxAdditionalDiscount != null && n(additionalDiscount) > result.maxAdditionalDiscount ? <span className="ml-2 text-amber-700">Requested discount exceeds suggested maximum.</span> : null}
                </div>
              </div>
            </div>

            <div className="space-y-3 border-t pt-3">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Accessories & Freebies (reference-backed)</div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1"><Label>LTO</Label><Input type="number" value={lto} onChange={e=>setLto(e.target.value)} /></div>
                <div className="space-y-1"><Label>Insurance (FREE to client)</Label><Input type="number" value={insurance} onChange={e=>setInsurance(e.target.value)} /></div>
                <div className="space-y-1"><Label>Insurance (PAID by client)</Label><Input type="number" value={insurancePaid} onChange={e=>setInsurancePaid(e.target.value)} /></div>
                <div className="space-y-1"><Label>Tint</Label><Input type="number" value={tint} onChange={e=>setTint(e.target.value)} /></div>
                <div className="space-y-1"><Label>Full windshield tint</Label><Input type="number" value={fws} onChange={e=>setFws(e.target.value)} /></div>
                <div className="space-y-1"><Label>Seat cover</Label><Input type="number" value={seatCover} onChange={e=>setSeatCover(e.target.value)} /></div>
                <div className="space-y-1"><Label>EWD</Label><Input type="number" value={ewd} onChange={e=>setEwd(e.target.value)} /></div>
                <div className="space-y-1"><Label>DOAF</Label><Input type="number" value={doaf} onChange={e=>setDoaf(e.target.value)} /></div>
                <div className="space-y-1"><Label>Extended warranty</Label><Input type="number" value={ew} onChange={e=>setEw(e.target.value)} /></div>
                <div className="space-y-1"><Label>PDI/GAS/PMS</Label><Input type="number" value={pdi} onChange={e=>setPdi(e.target.value)} /></div>
                <div className="space-y-1"><Label>Paid accessories (customer cash add)</Label><Input type="number" value={paidAccessories} onChange={e=>setPaidAccessories(e.target.value)} /></div>
              </div>
              <p className="text-[11px] text-muted-foreground">Values auto-populate from the published vehicle/reference when available. You may adjust only with confirmation when saving.</p>
            </div>

            <div className="space-y-3 border-t pt-3">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Notes</div>
              <Textarea value={notes} onChange={e=>setNotes(e.target.value)} rows={3} placeholder="Internal costing remarks / approval notes" />
            </div>

            <div className="border-t pt-3">
              <button type="button" className="text-[12px] font-medium underline underline-offset-2" onClick={()=>setShowAdvanced(v=>!v)}>
                {showAdvanced ? 'Hide' : 'Show'} Advanced Financial Details
              </button>
              {showAdvanced && (
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1"><Label>Dealer price (reference)</Label><Input type="number" value={dealerPrice} onChange={e=>setDealerPrice(e.target.value)} /></div>
                  <div className="space-y-1"><Label>Model group</Label><Select value={group} onChange={e=>setGroup(e.target.value as "1"|"2")}><option value="1">Group 1</option><option value="2">Group 2</option></Select></div>
                  <div className="space-y-1"><Label>AOR % (reference)</Label><Input type="number" step="0.0001" value={aor} onChange={e=>setAor(e.target.value)} /></div>
                  <div className="space-y-1"><Label>Total DI+SI % (reference)</Label><Input type="number" step="0.0001" value={diSi} onChange={e=>setDiSi(e.target.value)} /></div>
                  <div className="space-y-1"><Label>Commission</Label><Input type="number" value={costingType==='pc' ? '0' : commission} onChange={e=>setCommission(e.target.value)} disabled={costingType==='pc'} /></div>
                  <div className="space-y-1"><Label>CMF (net, effective)</Label><Input type="number" value={String(result.cmf)} readOnly className="bg-muted/40" /></div>
                  <div className="space-y-1"><Label>TMP rebate</Label><Input type="number" value={tmpRebate} onChange={e=>setTmpRebate(e.target.value)} /></div>
                  <div className="space-y-1"><Label>Toyota Insure subsidy</Label><Input type="number" value={toyotaInsureSubsidy} onChange={e=>setToyotaInsureSubsidy(e.target.value)} /></div>
                  <div className="space-y-1"><Label>Dealer insurance expense</Label><Input type="number" value={dealerInsExpense} onChange={e=>setDealerInsExpense(e.target.value)} /></div>
                  <div className="space-y-1"><Label>Additional rebate</Label><Input type="number" value={additionalRebate} onChange={e=>setAdditionalRebate(e.target.value)} /></div>
                  <div className="space-y-1"><Label>CIF cash promo</Label><Input type="number" value={cif} onChange={e=>setCif(e.target.value)} /></div>
                  <div className="sm:col-span-2 rounded-md border bg-muted/20 p-2 text-[12px]">
                    <div>Gross margin: ₱ {peso(result.grossMargin)} | Net margin: ₱ {peso(result.netMargin)}</div>
                    <div>Unit income: ₱ {peso(result.unitIncome)} ({pct(result.unitIncomePercent)})</div>
                    <div>Gross DI: ₱ {peso(result.grossDi)} | Net DI: ₱ {peso(result.netDi)}</div>
                    <div>Total income before direct/indirect/admin: ₱ {peso(result.totalIncomeBeforeExpenses)}</div>
                    <div>CMF source: {result.cmfSource}{result.cmfRuleLabel ? ` (${result.cmfRuleLabel})` : ''}</div>
                  </div>
                </div>
              )}
            </div>

            {Object.keys(overrides).length > 0 && (
              <div className="rounded-md border border-amber-300 bg-amber-50 p-2 text-[12px] text-amber-900">
                <div className="font-medium">Manual overrides detected (reference-backed values changed)</div>
                <ul className="list-disc pl-5">{Object.entries(overrides).slice(0,8).map(([k,v])=><li key={k}><span className="font-mono">{k}</span>: {String(v.from ?? '—')} → {String(v.to ?? '—')}</li>)}</ul>
                <label className="mt-2 flex items-center gap-2"><input type="checkbox" checked={overrideConfirmedForCurrent} onChange={e=>{ setOverrideConfirmed(e.target.checked); setOverrideAckKey(e.target.checked ? overrideKey : ""); }} /> I confirm these manual overrides for this costing snapshot.</label>
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-2 border-t">
              <Button type="button" onClick={()=>save(false)} disabled={saving}>{saving ? 'Saving…' : (savedId ? 'Save changes' : 'Save costing')}</Button>
              <Button type="button" variant="outline" onClick={()=>save(true)} disabled={saving}>Save as new revision</Button>
              <Button type="button" variant="outline" onClick={duplicate}>Duplicate</Button>
              <Button type="button" variant="outline" onClick={printCosting}>Print / Save as PDF</Button>
              {saveMsg ? <span className="text-[12px] text-muted-foreground self-center">{saveMsg}</span> : null}
            </div>
          </CardContent>
        </Card>

        <div className="space-y-4 xl:sticky xl:top-4 self-start">
          <Card>
            <CardHeader><CardTitle>Key results</CardTitle></CardHeader>
            <CardContent className="text-[13px]">
              {!hasSelectedVehicle ? (
                <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-amber-900">
                  Select a vehicle reference to calculate costing. SRP, dealer price, and reference-backed costs will auto-populate from published costing data.
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-md border bg-muted/20 p-2"><div className="text-muted-foreground">Total customer cash-out</div><div className="text-xl font-semibold">₱ {peso(result.totalCashOut)}</div></div>
                  <div className="rounded-md border bg-muted/20 p-2"><div className="text-muted-foreground">Monthly amortization</div><div className="text-xl font-semibold">₱ {peso(result.monthlyAmortization)}</div></div>
                  <div><div className="text-muted-foreground">Gross SI</div><div className="font-medium">₱ {peso(result.grossSi)}</div></div>
                  <div><div className="text-muted-foreground">Estimated MP incentive</div><div className="font-medium">₱ {peso(result.estimatedMpSalesIncentive)}</div></div>
                  <div><div className="text-muted-foreground">Amount financed</div><div className="font-medium">₱ {peso(result.amountFinanced)}</div></div>
                  <div><div className="text-muted-foreground">Gross down payment</div><div className="font-medium">₱ {peso(result.grossDownPayment)}</div></div>
                </div>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Validation</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-[13px]">
              {!hasSelectedVehicle ? (
                <div className="text-muted-foreground">Validation will appear after a valid vehicle reference is selected.</div>
              ) : (
                <>
                  <div>Suggested dealer obligated discount: <strong>₱ {peso(result.suggestedDealerObligatedDiscount)}</strong> ({mode} mode)</div>
                  <div>Actual unit income: <strong>₱ {peso(result.unitIncome)}</strong> ({pct(result.unitIncomePercent)} of SRP)</div>
                  <div>Target: {pct(input.targetUnitIncomePercent)} of SRP (₱ {peso(result.requiredIncomeAmount)})</div>
                  <div>Net DI: ₱ {peso(result.netDi)} {result.passesNetDiVsGrossSi ? "✓" : "⚠ check"} {result.costingType==='pc' ? '(PC rule applies)' : '(vs 2x gross SI)'}</div>
                  <div>CMF: ₱ {peso(result.cmf)} <span className="text-muted-foreground">({result.cmfSource}{result.cmfRuleLabel ? `, ${result.cmfRuleLabel}` : ''})</span></div>
                  <div>Max additional discount: {result.maxAdditionalDiscount == null ? "N/A" : `₱ ${peso(result.maxAdditionalDiscount)}`}</div>
                  {result.needsManagerApproval ? <div className="text-amber-700">Manager approval/review: unit income is below 1% net-of-VAT sales reference.</div> : <div className="text-emerald-700">Manager 1% net-of-VAT reference: not triggered.</div>}
                  {result.warnings.length ? <ul className="list-disc pl-5 text-amber-700 dark:text-amber-300">{result.warnings.map((w,i)=><li key={i}>{w}</li>)}</ul> : <div className="text-emerald-700 dark:text-emerald-300">No validation warnings.</div>}
                </>
              )}
            </CardContent>
          </Card>
          <Card className="print:hidden">
            <CardHeader><CardTitle>Document</CardTitle></CardHeader>
            <CardContent className="text-[12px] space-y-2">
              <p className="text-muted-foreground">Use the isolated print view for the Manager&apos;s Copy (no CRM sidebar/controls). It uses the current computed values.</p>
              <Button type="button" variant="outline" onClick={printCosting}>Open Manager&apos;s Costing Print View</Button>
            </CardContent>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader><CardTitle>Saved costings / history</CardTitle></CardHeader>
        <CardContent className="overflow-auto">
          <table className="w-full text-[12px]">
            <thead><tr className="text-left border-b text-muted-foreground"><th className="py-1 pr-2">Code</th><th className="py-1 pr-2">Date</th><th className="py-1 pr-2">Vehicle</th><th className="py-1 pr-2">Customer</th><th className="py-1 pr-2">Bank/Term</th><th className="py-1 pr-2">Action</th></tr></thead>
            <tbody>
              {history.map((r:any)=> (
                <tr key={r.id} className="border-b last:border-0">
                  <td className="py-1 pr-2">{r.costing_code || r.id.slice(0,8)}</td>
                  <td className="py-1 pr-2">{r.costing_date || ''}</td>
                  <td className="py-1 pr-2">{r.vehicle_name || ''}</td>
                  <td className="py-1 pr-2">{r.customer_name || ''}</td>
                  <td className="py-1 pr-2">{r.bank_name || ''} {r.term_months ? `${r.term_months}m` : ''}</td>
                  <td className="py-1 pr-2 space-x-2">
                    <button className="underline text-brand" onClick={()=>loadCosting(r.id)}>Load</button>
                    <button className="underline text-brand" onClick={()=>window.open(`/print/costing?id=${encodeURIComponent(r.id)}&autoprint=1`,'_blank','noopener,noreferrer')}>Print</button>
                  </td>
                </tr>
              ))}
              {history.length===0 ? <tr><td colSpan={6} className="py-2 text-muted-foreground">No saved costings yet.</td></tr> : null}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
