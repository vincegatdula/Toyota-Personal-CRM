/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";

import { VehicleCombobox } from "@/components/costing/vehicle-combobox";
import { resolveVehicleSelection, vehicleLabel, type RefVehicle } from "@/lib/costing/vehicle-match";
import { computeCashQuotationTotals, computeFinancingQuotationTotals, parseInsuranceInput } from "@/lib/quotations/insurance";


type LeadPick = { id: string; lead_code: string; prospect_name: string; preferred_model: string | null };

const peso = (n: number) => n.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function QuotationGenerator({ leads, defaultLeadId, defaultCostingId, defaultQuotationId, mpName, mpEmail, mpPhone }: { leads: LeadPick[]; defaultLeadId?: string; defaultCostingId?: string; defaultQuotationId?: string; mpName: string; mpEmail: string; mpPhone: string }) {
  const [type, setType] = useState<"cash"|"financing">("cash");
  const [leadId, setLeadId] = useState(defaultLeadId ?? "");
  const [costingId, setCostingId] = useState(defaultCostingId ?? "");
  const [savedId, setSavedId] = useState("");

  const [msg, setMsg] = useState<string | null>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [costings, setCostings] = useState<any[]>([]);
  const [refs, setRefs] = useState<{vehicles: RefVehicle[]} | null>(null);
  const [selectedVehicleId, setSelectedVehicleId] = useState("");
  const [vehicleQuery, setVehicleQuery] = useState("");
  const [vehicleMatchNote, setVehicleMatchNote] = useState<string | null>(null);

  const [quotationDate, setQuotationDate] = useState(new Date().toISOString().slice(0,10));
  const [customerName, setCustomerName] = useState("");
  const [modelYear, setModelYear] = useState(String(new Date().getFullYear()+1));
  const [make, setMake] = useState("TOYOTA");
  const [variant, setVariant] = useState("");
  const [colorOptions, setColorOptions] = useState("");
  const [unitPrice, setUnitPrice] = useState("0");
  const [discountAmount, setDiscountAmount] = useState("0");
  const [ltoYears, setLtoYears] = useState("3");
  const [ltoAmount, setLtoAmount] = useState("0");
  const [insuranceText, setInsuranceText] = useState("c/o MAA");
  // financing
  const [dpPercent, setDpPercent] = useState("20");
  const [dpAmount, setDpAmount] = useState("0");
  const [termMonths, setTermMonths] = useState("60");
  const [monthlyAmort, setMonthlyAmort] = useState("0");
  const [totalDp, setTotalDp] = useState("0");
  const [ltoText, setLtoText] = useState("F R E E");
  const [freebie1, setFreebie1] = useState("Free PMS inclusive of Labor from 1,000kms up to 20,000kms");
  const [warrantyYears, setWarrantyYears] = useState("5");

  const selectedLead = leads.find(l=>l.id===leadId);
  const cashTotals = useMemo(() => computeCashQuotationTotals({ unitPrice: Number(unitPrice||0), discountAmount: Number(discountAmount||0), ltoAmount: Number(ltoAmount||0), insuranceText }), [unitPrice, discountAmount, ltoAmount, insuranceText]);
  const totalPrice = type === "cash" ? cashTotals.netCashOut : Math.max(0, Number(unitPrice||0) - Number(discountAmount||0));
  const financingTotals = useMemo(() => computeFinancingQuotationTotals({ grossCashOut: Number(totalDp || 0), insuranceText }), [totalDp, insuranceText]);
  const financingInsurance = financingTotals.insurance;
  const financingInsuranceDeduction = financingTotals.insuranceDeduction;
  const financingNetCashOut = financingTotals.netCashOut;
  const financingInsuranceExceedsCashOut = financingTotals.insuranceExceedsCashOut;
  const vehicles = useMemo(() => ((refs?.vehicles ?? []) as RefVehicle[]).filter((v:any)=> (v.metadata?.is_available_for_costing !== false) && v.srp != null && v.dealer_price != null), [refs]);

  useEffect(()=>{ fetch('/api/costing/reference').then(r=>r.json()).then(d=>{ if(!d.error) setRefs({vehicles: d.vehicles || []}); }).catch(()=>{}); }, []);



  function autoMatchPreferred(preferred: string) {
    const q = preferred.trim();
    if (!q) { setVehicleQuery(''); setVariant(''); setVehicleMatchNote(null); return; }
    if (vehicles.length === 0) { setVehicleQuery(q); setVariant(q); setVehicleMatchNote('Reference data is loading. Vehicle will auto-match when available.'); return; }
    const resolved = resolveVehicleSelection(q, vehicles);
    if (resolved.kind === 'exact' && resolved.vehicle) {
      applyVehicle(resolved.vehicle);
      setVehicleMatchNote(`Auto-matched prospect vehicle to published reference: ${vehicleLabel(resolved.vehicle)}.`);
    } else if (resolved.kind === 'ambiguous') {
      setVehicleQuery(q); setVariant(q); setVehicleMatchNote(`Found ${resolved.matches.length} matching published vehicles for "${q}". Select the correct variant.`);
    } else {
      setVehicleQuery(q); setVariant(q); setVehicleMatchNote(`No published reference matched "${q}". Search and select the correct vehicle variant.`);
    }
  }
  useEffect(()=>{ fetch(`/api/quotations/save${leadId?`?leadId=${encodeURIComponent(leadId)}`:''}`).then(r=>r.json()).then(d=>{ if(Array.isArray(d.rows)) setHistory(d.rows); }).catch(()=>{}); }, [leadId, savedId]);
  useEffect(()=>{ if (defaultQuotationId) { fetch(`/api/quotations/save?id=${encodeURIComponent(defaultQuotationId)}`).then(r=>r.json()).then(d=>{ const row=d.rows?.[0]; if(row) loadQuotation(row); }).catch(()=>{}); } // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultQuotationId]);
  useEffect(()=>{ const url = leadId ? `/api/costing/save?leadId=${encodeURIComponent(leadId)}` : '/api/costing/save'; fetch(url).then(r=>r.json()).then(d=>{ if(Array.isArray(d.rows)) setCostings(d.rows); }).catch(()=>{}); }, [leadId]);

  function applyVehicle(v: RefVehicle) {
    const name = String(v.variant || v.model_name || '').trim();
    setSelectedVehicleId(v.id);
    setVehicleQuery(vehicleLabel(v));
    setVariant(name);
    setMake('TOYOTA');
    setUnitPrice(String(v.srp ?? 0));
    setLtoAmount(String(v.lto ?? 0));
    setVehicleMatchNote(null);
  }



  function cleanVehicleName(name: string) {
    return name
      .replace(/\bTOYOTA\b/ig, ' ')
      .replace(/\bIMP\b|\bFMC\b|\bLC\b|\bLCGC\b/ig, ' ')
      .replace(/\([^)]*\)/g, ' ')
      .replace(/\s+/g,' ')
      .trim();
  }

  function loadFromLead(id: string) {
    setLeadId(id);
    const l = leads.find(x=>x.id===id);
    if (l) {
      setCustomerName(l.prospect_name);
      setSelectedVehicleId('');
      setUnitPrice('0');
      setLtoAmount('0');
      autoMatchPreferred(l.preferred_model || '');
    } else {
      setVehicleQuery('');
      setVariant('');
      setSelectedVehicleId('');
      setVehicleMatchNote(null);
    }
  }
  function loadCosting(id: string) {
    const row = costings.find((c:any)=>c.id===id); if (!row) return;
    setCostingId(id);
    const inp = row.inputs || {}; const res = row.result || {};
    setCustomerName(row.customer_name || inp.customerName || customerName);
    const vName = String(inp.vehicleName || row.vehicle_name || variant || '');
    setVariant(vName);
    setVehicleQuery(vName);
    setSelectedVehicleId('');
    setUnitPrice(String(inp.srp ?? 0));
    setDiscountAmount(String((Number(inp.dealerObligatedDiscount||0) + Number(inp.additionalDiscount||0)) || 0));
    setDpPercent(String((Number(inp.downPaymentPercent||0)*100) || 20));
    setDpAmount(String(res.downPaymentNetOfDiscounts ?? inp.downPaymentNetOfDiscounts ?? 0));
    setTermMonths(String(inp.termMonths || 60));
    setMonthlyAmort(String(res.monthlyAmortization ?? 0));
    setTotalDp(String(res.totalCashOut ?? 0));
    setVehicleMatchNote(`Loaded costing ${row.costing_code || ''}. Vehicle/SRP values came from the saved costing snapshot.`);
    setMsg(`Loaded costing ${row.costing_code || ''}. Review quotation fields before sending.`);
  }
  function loadQuotation(row: any) {
    const p = row.payload || {};
    setSavedId(row.id); setType(row.type || 'cash'); setLeadId(row.lead_id || ''); setCostingId(row.costing_id || '');
    setQuotationDate(row.quotation_date || quotationDate); setCustomerName(row.customer_name || p.customer_name || ''); setModelYear(String(p.model_year || modelYear)); setMake(p.make || 'TOYOTA'); setVariant(p.variant || ''); setVehicleQuery(p.variant || ''); setSelectedVehicleId(''); setColorOptions(p.color_options || '');
    setUnitPrice(String(p.unit_price ?? 0)); setDiscountAmount(String(p.discount_amount ?? 0)); setLtoYears(String(p.lto_years || 3)); setLtoAmount(String(p.lto_amount ?? 0)); setInsuranceText(p.insurance_text || 'c/o MAA');
    setDpPercent(String(p.dp_percent ?? 20)); setDpAmount(String(p.dp_amount ?? 0)); setTermMonths(String(p.term_months ?? 60)); setMonthlyAmort(String(p.monthly_amortization ?? 0)); setTotalDp(String(p.total_dp ?? 0)); setLtoText(p.lto_text || 'F R E E'); setFreebie1(p.freebie_1 || freebie1); setWarrantyYears(String(p.warranty_years || 5));
    setMsg(`Loaded quotation ${row.quotation_code || row.id}`);
  }

  function payload() {
    const cleanVariant = cleanVehicleName(variant);
    const cleanMake = String(make || 'TOYOTA').replace(/\s+/g,' ').trim();
    return { type, lead_id: leadId || null, costing_id: costingId || null, quotation_date: quotationDate, customer_name: (customerName || selectedLead?.prospect_name || '').trim(), model_year: modelYear, make: cleanMake, variant: cleanVariant, color_options: colorOptions.trim(), unit_price: Number(unitPrice||0), discount_amount: Number(discountAmount||0), lto_years: Number(ltoYears||3), lto_amount: Number(ltoAmount||0), insurance_text: insuranceText, total_price: totalPrice, dp_percent: Number(dpPercent||0), dp_amount: Number(dpAmount||0), term_months: Number(termMonths||0), term_years: Math.round(Number(termMonths||0)/12) || 0, monthly_amortization: Number(monthlyAmort||0), total_dp: Number(totalDp||0), lto_text: ltoText, freebie_1: freebie1, warranty_years: Number(warrantyYears||5), mp_name: mpName, mp_title: 'Marketing Professional', mp_phone: mpPhone, mp_email: mpEmail };
  }

  async function save(newRevision=false) {
    setMsg(null);
    const body = { ...(newRevision ? {} : { id: savedId || undefined }), ...payload(), payload: payload() };
    const res = await fetch('/api/quotations/save', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body) });
    const data = await res.json(); if (!res.ok) { setMsg(data.error || 'Save failed'); return; }
    setSavedId(data.id); setMsg(`Saved ${data.code || ''}`.trim());
  }

  async function downloadDocx() {
    if (type==='cash' && cashTotals.insuranceExceedsCashOut) { setMsg('Insurance amount exceeds calculated cash-out. Adjust before generating.'); return; }
    if (type==='financing' && financingInsuranceExceedsCashOut) { setMsg('Insurance amount exceeds calculated cash-out. Adjust before generating.'); return; }
    const res = await fetch('/api/quotations/docx', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload()) });
    if (!res.ok) { const d = await res.json().catch(()=>({})); setMsg(d.error || 'DOCX generation failed'); return; }
    const blob = await res.blob(); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `${type}-quotation.docx`; a.click(); URL.revokeObjectURL(url);
  }

  function printQuotation() {
    if (type==='cash' && cashTotals.insuranceExceedsCashOut) { setMsg('Insurance amount exceeds calculated cash-out. Adjust before printing.'); return; }
    if (type==='financing' && financingInsuranceExceedsCashOut) { setMsg('Insurance amount exceeds calculated cash-out. Adjust before printing.'); return; }
    const key = `quotation-print:${Date.now()}:${Math.random().toString(36).slice(2)}`;
    localStorage.setItem(key, JSON.stringify(payload()));
    window.open(`/print/quotation?draftKey=${encodeURIComponent(key)}&autoprint=1`, '_blank', 'noopener,noreferrer');
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 xl:grid-cols-[1fr_1fr]">
        <Card>
          <CardHeader><CardTitle>Quotation details</CardTitle></CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1"><Label>Type</Label><Select value={type} onChange={e=>setType(e.target.value as any)}><option value="cash">Cash</option><option value="financing">Financing</option></Select></div>
            <div className="space-y-1"><Label>Quotation date</Label><Input type="date" value={quotationDate} onChange={e=>setQuotationDate(e.target.value)} /></div>
            <div className="space-y-1 sm:col-span-2"><Label>Existing prospect (C-number)</Label>
              <Select value={leadId} onChange={e=>loadFromLead(e.target.value)}><option value="">Standalone / select prospect</option>{leads.map(l=><option key={l.id} value={l.id}>{l.lead_code} — {l.prospect_name}</option>)}</Select>
            </div>
            <div className="space-y-1 sm:col-span-2"><Label>Load from saved costing</Label>
              <Select value={costingId} onChange={e=>loadCosting(e.target.value)}><option value="">Select saved costing</option>{costings.map((c:any)=><option key={c.id} value={c.id}>{c.costing_code || c.id.slice(0,8)} — {c.vehicle_name || ''} — {c.customer_name || ''}</option>)}</Select>
            </div>
            <div className="space-y-1"><Label>Customer name</Label><Input value={customerName} onChange={e=>setCustomerName(e.target.value)} /></div>
            <div className="space-y-1"><Label>Model year</Label><Input value={modelYear} onChange={e=>setModelYear(e.target.value)} /></div>
            <div className="space-y-1"><Label>Make</Label><Input value={make} onChange={e=>setMake(e.target.value)} /></div>
            <VehicleCombobox
              vehicles={vehicles}
              valueId={selectedVehicleId}
              query={vehicleQuery}
              onQueryChange={(v)=>{ setVehicleQuery(v); setVariant(v); if (!v.trim()) { setSelectedVehicleId(''); setUnitPrice('0'); setLtoAmount('0'); setVehicleMatchNote(null); } }}
              onSelect={(v)=>{ if (v) applyVehicle(v); else { setSelectedVehicleId(''); } }}
              disabled={!refs}
              label="Vehicle variant (published reference)"
              helperText={vehicleMatchNote || "Select a prospect or search a published vehicle to auto-fill SRP. You can still use a saved costing to load its snapshot."}
            />
            <div className="space-y-1 sm:col-span-2"><Label>Color options</Label><Input value={colorOptions} onChange={e=>setColorOptions(e.target.value)} placeholder="e.g. Platinum White Pearl Mica" /></div>
            <div className="space-y-1"><Label>Unit price (SRP)</Label><Input type="number" value={unitPrice} onChange={e=>setUnitPrice(e.target.value)} /></div>
            <div className="space-y-1"><Label>Discount</Label><Input type="number" value={discountAmount} onChange={e=>setDiscountAmount(e.target.value)} /></div>
            {type === 'cash' ? (<>
              <div className="space-y-1"><Label>LTO years</Label><Input type="number" value={ltoYears} onChange={e=>setLtoYears(e.target.value)} /></div>
              <div className="space-y-1"><Label>LTO amount</Label><Input type="number" value={ltoAmount} onChange={e=>setLtoAmount(e.target.value)} /></div>
              <div className="space-y-1 sm:col-span-2"><Label>Insurance (text or amount)</Label><Input value={insuranceText} onChange={e=>setInsuranceText(e.target.value)} placeholder="e.g. c/o MAA or 13,061" />
                <div className="text-[11px] text-muted-foreground">
                  {parseInsuranceInput(insuranceText).kind === 'amount'
                    ? 'Numeric amount detected: will be deducted from total cash-out once.'
                    : 'Text entry: no cash-out deduction.'}
                  {type==='cash' && cashTotals.insuranceExceedsCashOut ? <span className="ml-2 text-amber-700">Insurance amount exceeds calculated cash-out.</span> : null}
                </div>
              </div>
            </>) : (<>
              <div className="space-y-1"><Label>DP %</Label><Input type="number" value={dpPercent} onChange={e=>setDpPercent(e.target.value)} /></div>
              <div className="space-y-1"><Label>DP amount (gross)</Label><Input type="number" value={dpAmount} onChange={e=>setDpAmount(e.target.value)} /></div>
              <div className="space-y-1"><Label>Total down payment (after discounts)</Label><Input type="number" value={totalDp} onChange={e=>setTotalDp(e.target.value)} /></div>
              <div className="space-y-1"><Label>Term (months)</Label><Input type="number" value={termMonths} onChange={e=>setTermMonths(e.target.value)} /></div>
              <div className="space-y-1"><Label>Monthly amortization</Label><Input type="number" value={monthlyAmort} onChange={e=>setMonthlyAmort(e.target.value)} /></div>
              <div className="space-y-1"><Label>LTO/Insurance/Bank fees text</Label><Input value={ltoText} onChange={e=>setLtoText(e.target.value)} /></div>
              <div className="space-y-1 sm:col-span-2"><Label>Insurance (text or amount)</Label><Input value={insuranceText} onChange={e=>setInsuranceText(e.target.value)} placeholder="e.g. c/o MAA or 13,061" />
                <div className="text-[11px] text-muted-foreground">
                  {financingInsurance.kind === 'amount'
                    ? 'Numeric amount detected: will be deducted from total down payment/cash-out once (after existing cash-out).'
                    : 'Text entry: no cash-out deduction.'}
                  {financingInsuranceExceedsCashOut ? <span className="ml-2 text-amber-700">Insurance amount exceeds calculated cash-out.</span> : null}
                </div>
              </div>
            </>)}
            <div className="space-y-1 sm:col-span-2"><Label>Freebie line 1</Label><Input value={freebie1} onChange={e=>setFreebie1(e.target.value)} /></div>
            <div className="space-y-1"><Label>Warranty years</Label><Input type="number" value={warrantyYears} onChange={e=>setWarrantyYears(e.target.value)} /></div>
            <div className="space-y-1"><Label>MP name</Label><Input value={mpName} readOnly /></div>
            <div className="space-y-1"><Label>MP phone</Label><Input value={mpPhone} readOnly /></div>
            <div className="space-y-1"><Label>MP email</Label><Input value={mpEmail} readOnly /></div>
            <div className="sm:col-span-2 flex flex-wrap gap-2 pt-2">
              <Button type="button" onClick={()=>save(false)}>{savedId ? 'Save changes' : 'Save quotation'}</Button>
              <Button type="button" variant="outline" onClick={()=>save(true)}>Save as new revision</Button>
              <Button type="button" variant="outline" onClick={downloadDocx}>Download DOCX</Button>
              <Button type="button" variant="outline" onClick={printQuotation}>Print / Save as PDF</Button>
              {msg ? <span className="text-[12px] text-muted-foreground self-center">{msg}</span> : null}
            </div>
          </CardContent>
        </Card>

        <Card className="print:block">
          <CardHeader><CardTitle>Preview (for print/PDF)</CardTitle></CardHeader>
          <CardContent className="text-[12px] space-y-2">
            <div className="text-right">{new Date(quotationDate).toLocaleDateString('en-US',{month:'long',day:'2-digit',year:'numeric'})}</div>
            <div>Dear <strong>{customerName || selectedLead?.prospect_name || 'Customer'}</strong></div>
            <p>We appreciate your interest in our vehicle line up. It would be a pleasure to present to you our vehicle quotation for <strong>{`${modelYear} ${make} ${cleanVehicleName(variant)}`.replace(/\s+/g,' ').trim()}</strong> as follows:</p>
            <div className="border rounded-md p-3 space-y-1">
              <div className="flex justify-between"><span>MODEL:</span><span className="font-medium">{`${modelYear} ${make} ${cleanVehicleName(variant)}`.replace(/\s+/g,' ').trim()}</span></div>
              <div className="flex justify-between"><span>UNIT PRICE:</span><span>PHP {peso(Number(unitPrice||0))}</span></div>
              {type==='cash' ? (<>
                <div className="flex justify-between"><span>{ltoYears} YRS LTO REG:</span><span>PHP {peso(Number(ltoAmount||0))}</span></div>
                <div className="flex justify-between"><span>DISCOUNT:</span><span>({peso(Number(discountAmount||0))})</span></div>
                <div className="flex justify-between"><span>COMPREHENSIVE INSURANCE{cashTotals.insurance.kind==='amount' ? ' (deduction)' : ''}:</span><span>{cashTotals.insurance.kind==='amount' ? `- PHP ${peso(cashTotals.insuranceDeduction)}` : (insuranceText || '—')}</span></div>
                <div className="flex justify-between font-semibold border-t pt-1"><span>TOTAL CASH-OUT:</span><span>PHP {peso(totalPrice)}</span></div>
                {cashTotals.insuranceExceedsCashOut ? <div className="text-amber-700 text-[11px]">Warning: insurance amount exceeds calculated cash-out.</div> : null}
              </>) : (<>
                <div className="flex justify-between"><span>{dpPercent}% DOWN PAYMENT:</span><span>PHP {peso(Number(dpAmount||0))}</span></div>
                <div className="flex justify-between"><span>LTO REGISTRATION:</span><span>{ltoText}</span></div>
                <div className="flex justify-between"><span>1YR COMPREHENSIVE INSURANCE w/ TPL{financingInsurance.kind==='amount' ? ' (deduction)' : ''}:</span><span>{financingInsurance.kind==='amount' ? `- PHP ${peso(financingInsuranceDeduction)}` : (insuranceText || ltoText)}</span></div>
                <div className="flex justify-between"><span>BANK FEES:</span><span>{ltoText}</span></div>
                <div className="flex justify-between"><span>DISCOUNT:</span><span>({peso(Number(discountAmount||0))})</span></div>
                <div className="flex justify-between font-semibold border-t pt-1"><span>TOTAL DOWN PAYMENT:</span><span>PHP {peso(financingNetCashOut)}</span></div>
                {financingInsuranceExceedsCashOut ? <div className="text-amber-700 text-[11px]">Warning: insurance amount exceeds calculated cash-out.</div> : null}
                <div className="flex justify-between font-semibold"><span>{Math.round(Number(termMonths||0)/12)||''}YRS AMORTIZATION</span><span>PHP {peso(Number(monthlyAmort||0))}</span></div>
              </>)}
            </div>
            <div><div className="font-medium">COLOR OPTIONS:</div><div>{colorOptions || 'Subject to availability'}</div></div>
            <div><div className="font-medium">FREE ITEMS:</div><ul className="list-disc pl-5"><li>{freebie1}</li><li>Tint</li><li>Genuine Floor Matts</li><li>Factory Rustproofing</li><li>Spare tire</li><li>Set of Tools with Jack</li><li>Toyota Leather Pouch</li><li>Umbrella</li></ul></div>
            <div><span className="font-medium">WARRANTY:</span> {warrantyYears} years or 140,000 kilometers, whichever comes first.</div>
            <div className="text-[11px] text-muted-foreground">NOTE: Stated prices are subject to change without prior notice. Delivery is subject to availability of unit upon confirmation of sale.</div>
            <div className="pt-4"><div>Best regards,</div><div className="font-medium mt-4">{mpName || 'Marketing Professional'}</div><div>Marketing Professional</div><div>Toyota Silang, Cavite Inc.</div><div>Mobile: {mpPhone}</div><div>Email: {mpEmail}</div></div>
            <div className="text-[11px] text-muted-foreground pt-2">Preview mirrors the customer-facing quotation. Use “Download DOCX” for the Word template or “Print / Save as PDF” for the isolated document print view.</div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Saved quotations / history</CardTitle></CardHeader>
        <CardContent className="overflow-auto">
          <table className="w-full text-[12px]"><thead><tr className="text-left border-b text-muted-foreground"><th className="py-1 pr-2">Code</th><th className="py-1 pr-2">Date</th><th className="py-1 pr-2">Type</th><th className="py-1 pr-2">Customer</th><th className="py-1 pr-2">Action</th></tr></thead>
            <tbody>
              {history.map((r:any)=>(<tr key={r.id} className="border-b last:border-0"><td className="py-1 pr-2">{r.quotation_code||r.id.slice(0,8)}</td><td className="py-1 pr-2">{r.quotation_date||''}</td><td className="py-1 pr-2">{r.type}</td><td className="py-1 pr-2">{r.customer_name||''}</td><td className="py-1 pr-2"><button className="underline text-brand" onClick={()=>loadQuotation(r)}>Load</button></td></tr>))}
              {history.length===0 ? <tr><td colSpan={5} className="py-2 text-muted-foreground">No saved quotations yet.</td></tr> : null}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
