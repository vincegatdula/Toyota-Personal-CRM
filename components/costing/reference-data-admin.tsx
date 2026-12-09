/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Version = { id: string; name: string; status: string; source_file_name: string | null; effective_date: string | null; published_at: string | null; created_at: string; notes: string | null };
type VehicleQualityRow = { id: string; lot_code?: string | null; model_name?: string | null; variant?: string | null; model_group: number | null; srp: number | string | null; dealer_price: number | string | null; pdi_gas_pms?: number | string | null; door_handle?: number | string | null; commission?: number | string | null; metadata?: any };
type BankRateQualityRow = { id: string; bank_name: string; term_months: number; aor_percent: number | string | null; total_di_si_percent: number | string | null; is_available?: boolean; missing_fields?: string[] };
type Issue = { level: string; sheet?: string; row?: number; field?: string; vehicle?: string; message: string; code?: string };
type PreviewResult = { units: any[]; bankRates: any[]; insurance: any[]; cifs: any[]; rebates: any[]; issues: Issue[]; summary?: any };

type CostingRules = {
  defaultBankName: string; defaultTermMonths: number; defaultCostingType: 'regular'|'pc';
  defaultTargetUnitIncomePercent: 0.01|0.0126; defaultDealerDiscountMode: 'automatic'|'manual';
  cmfRules: { bankName:string; mode:'formula'|'manual'; amountFinancedFactor?:number; fixedCharge?:number; pcSurcharge?:number; label?:string }[];
  pcNetDiRule: { enabled:boolean; percent:number; basis:'srp'|'amount_financed' } | null;
};

const DEFAULT_RULES: CostingRules = {
  defaultBankName: 'TFSPH', defaultTermMonths: 60, defaultCostingType: 'regular', defaultTargetUnitIncomePercent: 0.0126, defaultDealerDiscountMode: 'automatic',
  cmfRules: [{ bankName:'TFSPH', mode:'formula', amountFinancedFactor:0.0075, fixedCharge:5500, pcSurcharge:-500, label:'TFS Regular: AF×0.75%+5,500 | PC: AF×0.75%+5,000' }],
  pcNetDiRule: null,
};

export function ReferenceDataAdmin() {
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState("Costing reference import");
  const [effectiveDate, setEffectiveDate] = useState(new Date().toISOString().slice(0,10));
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [versions, setVersions] = useState<Version[]>([]);
  const [quality, setQuality] = useState<{version: {name?: string} | null; vehicles: VehicleQualityRow[]; bankRates: BankRateQualityRow[] }|null>(null);
  const [issueFilter, setIssueFilter] = useState<'all'|'error'|'warning'>('all');
  const [rules, setRules] = useState<CostingRules>(DEFAULT_RULES);
  const [rulesMsg, setRulesMsg] = useState<string|null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/costing/versions").then(r=>r.json()).then((data)=>{ if (alive && Array.isArray(data?.versions)) setVersions(data.versions); }).catch(()=>{});
    fetch("/api/costing/reference-quality").then(r=>r.json()).then((data)=>{ if(alive && !data.error) setQuality(data); }).catch(()=>{});
    fetch("/api/costing/settings").then(r=>r.json()).then((data)=>{ if(alive && data?.config) setRules(data.config); }).catch(()=>{});
    return () => { alive = false; };
  }, []);

  async function loadVersions() {
    const res = await fetch("/api/costing/versions");
    const data = await res.json();
    if (res.ok && Array.isArray(data?.versions)) setVersions(data.versions);
  }
  async function loadQuality() {
    const res = await fetch("/api/costing/reference-quality");
    const data = await res.json();
    if (res.ok && !data.error) setQuality(data);
  }
  async function saveVehicle(v: VehicleQualityRow) {
    setBusy('veh'+v.id); setErr(null); setMsg(null);
    const res = await fetch('/api/costing/reference-quality',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({table:'vehicle',id:v.id,model_group:v.model_group==null?null:Number(v.model_group),srp:v.srp,dealer_price:v.dealer_price,pdi_gas_pms:v.pdi_gas_pms,door_handle:v.door_handle,commission:v.commission})});
    const data = await res.json(); setBusy('');
    if (!res.ok) { setErr(data.error||'Save failed'); return; }
    setMsg('Reference row updated.'); await loadQuality();
  }
  async function saveBankRate(r: BankRateQualityRow) {
    setBusy('bank'+r.id); setErr(null); setMsg(null);
    const res = await fetch('/api/costing/reference-quality',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({table:'bank_rate',id:r.id,aor_percent:r.aor_percent===''?null:Number(r.aor_percent),total_di_si_percent:r.total_di_si_percent===''?null:Number(r.total_di_si_percent)})});
    const data = await res.json(); setBusy('');
    if (!res.ok) { setErr(data.error||'Save failed'); return; }
    setMsg('Bank rate updated.'); await loadQuality();
  }

  async function doImport(publish: boolean) {
    if (!file) return;
    if (publish) {
      const ok = confirm('Publish this reference version? If some records are incomplete/unavailable, you will be asked to confirm excluding them (they will remain visible for admin correction but disabled for finalized costing).');
      if (!ok) return;
    }
    setBusy(publish ? "publish" : "draft"); setErr(null); setMsg(null);
    const fd = new FormData();
    fd.append("workbook", file);
    fd.append("name", name);
    fd.append("effective_date", effectiveDate);
    fd.append("publish", String(publish));
    let res = await fetch("/api/costing/import", { method: "POST", body: fd });
    let data = await res.json();
    if (publish && res.status === 409 && data?.requiresConfirmation) {
      const incomplete = Number(data?.summary?.incompleteUnits ?? data?.incompleteUnits?.length ?? 0);
      const unavailable = Number(data?.summary?.unavailableBankRates ?? data?.unavailableBanks?.length ?? 0);
      const ok2 = confirm(`Publish with exclusions?\n\nIncomplete/unavailable vehicles: ${incomplete}\nUnavailable bank-term rates: ${unavailable}\n\nThese records will remain in the version for admin review/correction but will be disabled for finalized costing. Valid records will publish.`);
      if (!ok2) { setBusy(""); setErr(data.error || "Publish cancelled."); if (data.issues) setPreview((p)=>({ ...(p||{units:[],bankRates:[],insurance:[],cifs:[],rebates:[],issues:[]}), issues: data.issues, summary: data.summary })); return; }
      const fd2 = new FormData();
      fd2.append("workbook", file); fd2.append("name", name); fd2.append("effective_date", effectiveDate); fd2.append("publish", "true"); fd2.append("confirm_incomplete", "true");
      res = await fetch("/api/costing/import", { method: "POST", body: fd2 });
      data = await res.json();
    }
    setBusy("");
    if (!res.ok) { setErr(data.error || "Import failed"); if (data.issues) setPreview((p)=>({ ...(p||{units:[],bankRates:[],insurance:[],cifs:[],rebates:[],issues:[]}), issues: data.issues, summary: data.summary })); return; }
    const ex = data.excluded ? ` Excluded incomplete vehicles: ${data.excluded.incompleteUnits}; unavailable bank terms: ${data.excluded.unavailableBanks}.` : '';
    setMsg(`Imported ${data.status} version. Units ${data.counts.units}, bank rates ${data.counts.bankRates}.${ex}`.trim());
    setPreview(null);
    await Promise.all([loadVersions(), loadQuality()]);
  }

  async function doPreview() {
    if (!file) return;
    setBusy("preview"); setErr(null); setMsg(null);
    const fd = new FormData(); fd.append("workbook", file);
    const res = await fetch("/api/costing/reference", { method: "POST", body: fd });
    const data = await res.json();
    setBusy("");
    if (!res.ok) { setErr(data.error || "Preview failed"); return; }
    const parsed = data.parsed as PreviewResult;
    setPreview(parsed);
    setMsg(`Parsed ${parsed.units.length} unit rows and ${parsed.bankRates.length} bank-rate rows.`);
  }

  async function versionAction(id: string, action: "publish"|"archive") {
    setBusy(`${action}:${id}`); setErr(null); setMsg(null);
    const res = await fetch("/api/costing/versions", { method: "POST", headers: { "Content-Type":"application/json" }, body: JSON.stringify({ id, action }) });
    const data = await res.json();
    setBusy("");
    if (!res.ok) { setErr(data.error || "Action failed"); return; }
    setMsg(`Version ${action}ed.`); await loadVersions();
  }

  const issueCounts = preview ? {
    errors: preview.issues.filter((i:any)=>i.level==="error").length,
    warnings: preview.issues.filter((i:any)=>i.level==="warning").length,
  } : null;
  const summary = preview?.summary;
  const filteredIssues = (preview?.issues || []).filter((i)=> issueFilter==='all' ? true : i.level===issueFilter);
  const validUnits = (preview?.units||[]).filter((u:any)=>u.isAvailableForCosting).length;
  const incompleteUnits = (preview?.units||[]).filter((u:any)=>!u.isAvailableForCosting).length;
  const validBanks = (preview?.bankRates||[]).filter((b:any)=>b.isAvailable).length;
  const unavailableBanks = (preview?.bankRates||[]).filter((b:any)=>!b.isAvailable).length;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Admin: reference data (workbook import)</CardTitle>
        <CardDescription>Import Unit Details, Toyota Insure, CIF, Regular Sales Rebate, and Bank Rates from the confidential workbook. Preview/validate before publishing. Published version is used by the calculator.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5"><Label>Workbook (.xlsx)</Label><Input type="file" accept=".xlsx,.xlsm" onChange={(e)=>setFile(e.target.files?.[0]||null)} /></div>
          <div className="space-y-1.5"><Label>Version name</Label><Input value={name} onChange={e=>setName(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>Effective date</Label><Input type="date" value={effectiveDate} onChange={e=>setEffectiveDate(e.target.value)} /></div>
          <div className="flex items-end gap-2 flex-wrap">
            <Button type="button" variant="outline" disabled={!file || !!busy} onClick={doPreview}>{busy==="preview"?"Parsing…":"Preview / validate"}</Button>
            <Button type="button" variant="outline" disabled={!file || !!busy} onClick={()=>doImport(false)}>{busy==="draft"?"Saving…":"Import as draft"}</Button>
            <Button type="button" disabled={!file || !!busy} onClick={()=>doImport(true)}>{busy==="publish"?"Publishing…":"Import & publish"}</Button>
          </div>
        </div>
        {err ? <p className="text-[12px] text-destructive">{err}</p> : null}
        {msg ? <p className="text-[12px] text-emerald-700 dark:text-emerald-300">{msg}</p> : null}
        {preview ? (
          <div className="rounded-lg border p-3 text-[12px] space-y-3">
            <div className="font-medium">Preview summary</div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <div>Units: <strong>{preview.units.length}</strong></div>
              <div>Bank rates: <strong>{preview.bankRates.length}</strong></div>
              <div>Insurance: <strong>{preview.insurance.length}</strong></div>
              <div>CIF: <strong>{preview.cifs.length}</strong></div>
              <div>Rebates: <strong>{preview.rebates.length}</strong></div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div>Valid vehicles: <strong>{summary?.validUnits ?? validUnits}</strong></div>
              <div>Incomplete vehicles: <strong>{summary?.incompleteUnits ?? incompleteUnits}</strong></div>
              <div>Valid bank terms: <strong>{summary?.validBankRates ?? validBanks}</strong></div>
              <div>Unavailable bank terms: <strong>{summary?.unavailableBankRates ?? unavailableBanks}</strong></div>
              <div>Auto-grouped: <strong>{summary?.autoGroupedUnits ?? 0}</strong></div>
              <div>Missing group: <strong>{summary?.missingGroupUnits ?? 0}</strong></div>
              <div>Consolidated duplicates: <strong>{summary?.consolidatedDuplicates ?? 0}</strong></div>
              <div>Conflicts: <strong>{summary?.conflictingReferences ?? 0}</strong></div>
            </div>
            {issueCounts ? <div className="text-muted-foreground">Issues: {issueCounts.errors} errors, {issueCounts.warnings} warnings. Structural errors block import; incomplete/conflicting records can be reviewed in draft and excluded from publish only with confirmation.</div> : null}
            <div className="flex items-center gap-2">
              <Label className="text-[11px]">Issue filter</Label>
              <select className="h-8 border rounded px-2 text-[11px] bg-background" value={issueFilter} onChange={(e)=>setIssueFilter(e.target.value as any)}>
                <option value="all">All</option><option value="error">Errors</option><option value="warning">Warnings</option>
              </select>
            </div>
            {filteredIssues.length > 0 ? (
              <div className="max-h-56 overflow-auto rounded border">
                <table className="w-full text-[11px]">
                  <thead className="bg-muted/40 sticky top-0"><tr><th className="p-1 text-left">Severity</th><th className="p-1 text-left">Sheet</th><th className="p-1 text-left">Row</th><th className="p-1 text-left">Vehicle/Bank</th><th className="p-1 text-left">Field</th><th className="p-1 text-left">Issue</th></tr></thead>
                  <tbody>
                    {filteredIssues.slice(0,300).map((i,idx)=> (
                      <tr key={idx} className="border-t align-top">
                        <td className="p-1">{i.level}</td><td className="p-1">{i.sheet || ""}</td><td className="p-1">{i.row ?? ""}</td><td className="p-1">{i.vehicle || ""}</td><td className="p-1">{i.field || ""}</td><td className="p-1">{i.message}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="text-emerald-700 dark:text-emerald-300">No issues found.</p>}
            <p className="text-[11px] text-muted-foreground">Incomplete vehicles remain visible for admin correction and are disabled for finalized costing until SRP and dealer price are present. Bank terms missing AOR or DI+SI remain unavailable (explicit 0 is allowed).</p>
          </div>
        ) : null}

        <div className="space-y-2">
          <div className="text-[12px] font-medium">Reference versions</div>
          {versions.length === 0 ? <p className="text-[12px] text-muted-foreground">No versions imported yet.</p> : (
            <div className="space-y-1">
              {versions.map((v) => (
                <div key={v.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-2 py-1.5 text-[12px]">
                  <div className="min-w-0">
                    <div className="font-medium truncate">{v.name} <span className="text-muted-foreground">({v.status})</span></div>
                    <div className="text-muted-foreground text-[11px]">{v.source_file_name || "—"} · effective {v.effective_date || "—"} · created {new Date(v.created_at).toLocaleString()}</div>
                  </div>
                  <div className="flex gap-1">
                    {v.status !== "published" ? <Button size="sm" variant="outline" className="h-7 text-[11px]" disabled={!!busy} onClick={()=>versionAction(v.id,'publish')}>Publish</Button> : null}
                    {v.status !== "archived" ? <Button size="sm" variant="outline" className="h-7 text-[11px]" disabled={!!busy} onClick={()=>versionAction(v.id,'archive')}>Archive</Button> : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-2">
          <div className="text-[12px] font-medium">Reference data corrections (latest draft/published version)</div>
          {!quality?.version ? <p className="text-[12px] text-muted-foreground">No draft/published version found.</p> : (
            <div className="space-y-3">
              <p className="text-[11px] text-muted-foreground">Editing: {quality.version.name}. Fix missing model groups, SRP/dealer prices, or bank rates here; corrections are saved to the version and used after publish.</p>
              <div className="space-y-1">
                <div className="text-[11px] font-medium">Vehicles needing review</div>
                {(quality?.vehicles||[]).length === 0 ? <p className="text-[11px] text-muted-foreground">No vehicle issues.</p> : (quality?.vehicles||[]).slice(0,50).map((v)=> (
                  <div key={v.id} className="grid grid-cols-2 md:grid-cols-7 gap-1 items-center text-[11px] border-b pb-1">
                    <div className="md:col-span-2 truncate" title={v.variant||v.model_name || ''}>{v.variant || v.model_name} <span className="text-muted-foreground">{v.lot_code||''}</span></div>
                    <select className="h-7 border rounded px-1 bg-background" defaultValue={v.model_group ?? ''} onChange={(e)=>{ setQuality((q)=> q ? ({...q, vehicles: q.vehicles.map((x)=> x.id===v.id ? ({...x, model_group: e.target.value===''?null:Number(e.target.value)}) : x)}) : q); }}>
                      <option value="">Group?</option><option value="1">1</option><option value="2">2</option>
                    </select>
                    <input className="h-7 border rounded px-1 bg-background" defaultValue={v.srp ?? ''} placeholder="SRP" onChange={e=>{ const val=e.target.value; setQuality((q)=> q ? ({...q, vehicles: q.vehicles.map((x)=> x.id===v.id ? ({...x, srp: val}) : x)}) : q); }} />
                    <input className="h-7 border rounded px-1 bg-background" defaultValue={v.dealer_price ?? ''} placeholder="Dealer" onChange={e=>{ const val=e.target.value; setQuality((q)=> q ? ({...q, vehicles: q.vehicles.map((x)=> x.id===v.id ? ({...x, dealer_price: val}) : x)}) : q); }} />
                    <input className="h-7 border rounded px-1 bg-background" defaultValue={v.commission ?? ''} placeholder="Commission" onChange={e=>{ const val=e.target.value; setQuality((q)=> q ? ({...q, vehicles: q.vehicles.map((x)=> x.id===v.id ? ({...x, commission: val}) : x)}) : q); }} />
                    <button className="underline text-brand text-left" disabled={!!busy} onClick={()=>{ const row = quality?.vehicles.find((x)=>x.id===v.id); if (row) void saveVehicle(row); }}>Save</button>
                  </div>
                ))}
              </div>
              <div className="space-y-1">
                <div className="text-[11px] font-medium">Bank rates needing review</div>
                {(quality?.bankRates||[]).length === 0 ? <p className="text-[11px] text-muted-foreground">No bank-rate issues.</p> : (quality?.bankRates||[]).slice(0,60).map((r)=> (
                  <div key={r.id} className="grid grid-cols-2 md:grid-cols-6 gap-1 items-center text-[11px] border-b pb-1">
                    <div className="md:col-span-2 truncate">{r.bank_name} {r.term_months}m</div>
                    <input className="h-7 border rounded px-1 bg-background" defaultValue={r.aor_percent ?? ''} placeholder="AOR (decimal)" onChange={e=>{ const val=e.target.value; setQuality((q)=> q ? ({...q, bankRates: q.bankRates.map((x)=> x.id===r.id ? ({...x, aor_percent: val}) : x)}) : q); }} />
                    <input className="h-7 border rounded px-1 bg-background" defaultValue={r.total_di_si_percent ?? ''} placeholder="DI+SI (decimal)" onChange={e=>{ const val=e.target.value; setQuality((q)=> q ? ({...q, bankRates: q.bankRates.map((x)=> x.id===r.id ? ({...x, total_di_si_percent: val}) : x)}) : q); }} />
                    <div className="text-muted-foreground">{(r.missing_fields||[]).join(',')|| (r.is_available?'ok':'missing')}</div>
                    <button className="underline text-brand text-left" disabled={!!busy} onClick={()=>{ const row = quality?.bankRates.find((x)=>x.id===r.id); if (row) void saveBankRate(row); }}>Save</button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="space-y-3 border-t pt-4">
          <div className="text-[12px] font-medium">Costing defaults & PC/CMF rules (admin)</div>
          <p className="text-[11px] text-muted-foreground">Structured rules used by new costings. Changes do not retroactively recalculate saved costings/quotations. TFS CMF formula is fixed-parameter (no arbitrary expressions).</p>
          {rulesMsg ? <p className="text-[11px] text-emerald-700">{rulesMsg}</p> : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1"><Label>Default bank</Label><Input value={rules.defaultBankName} onChange={e=>setRules(r=>({...r, defaultBankName:e.target.value}))} placeholder="TFSPH" /></div>
            <div className="space-y-1"><Label>Default term (months)</Label><Input type="number" value={String(rules.defaultTermMonths)} onChange={e=>setRules(r=>({...r, defaultTermMonths:Number(e.target.value||60)}))} /></div>
            <div className="space-y-1"><Label>Default costing type</Label>
              <select className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={rules.defaultCostingType} onChange={e=>setRules(r=>({...r, defaultCostingType: e.target.value==='pc'?'pc':'regular'}))}>
                <option value="regular">Regular</option><option value="pc">Package Commission (PC)</option>
              </select>
            </div>
            <div className="space-y-1"><Label>Default target unit income</Label>
              <select className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={String(rules.defaultTargetUnitIncomePercent)} onChange={e=>setRules(r=>({...r, defaultTargetUnitIncomePercent: e.target.value==='0.01'?0.01:0.0126}))}>
                <option value="0.0126">1.26%</option><option value="0.01">1.00%</option>
              </select>
            </div>
          </div>
          <div className="rounded-md border p-3 space-y-2">
            <div className="text-[11px] font-medium">TFS CMF formula (verified)</div>
            <div className="text-[11px] text-muted-foreground">Regular: AF × 0.75% + 5,500. Package Com (PC): AF × 0.75% + 5,000 (and Commission/SI = 0). Applied only when selected bank matches configured bank name.</div>
            <div className="grid gap-2 sm:grid-cols-4">
              <div className="space-y-1"><Label>Bank name match</Label><Input value={rules.cmfRules[0]?.bankName || 'TFSPH'} onChange={e=>setRules(r=>{ const next=[...(r.cmfRules||[])]; next[0]={...(next[0]||{mode:'formula',amountFinancedFactor:0.0075,fixedCharge:5500,pcSurcharge:-500}), bankName:e.target.value}; return {...r, cmfRules:next}; })} /></div>
              <div className="space-y-1"><Label>AF factor</Label><Input type="number" step="0.0001" value={String(rules.cmfRules[0]?.amountFinancedFactor ?? 0.0075)} onChange={e=>setRules(r=>{ const next=[...(r.cmfRules||[])]; next[0]={...(next[0]||{bankName:'TFSPH',mode:'formula'}), mode:'formula', amountFinancedFactor:Number(e.target.value)}; return {...r, cmfRules:next}; })} /></div>
              <div className="space-y-1"><Label>Fixed charge</Label><Input type="number" value={String(rules.cmfRules[0]?.fixedCharge ?? 5500)} onChange={e=>setRules(r=>{ const next=[...(r.cmfRules||[])]; next[0]={...(next[0]||{bankName:'TFSPH',mode:'formula'}), mode:'formula', fixedCharge:Number(e.target.value)}; return {...r, cmfRules:next}; })} /></div>
              <div className="space-y-1"><Label>PC surcharge (vs regular)</Label><Input type="number" value={String(rules.cmfRules[0]?.pcSurcharge ?? -500)} onChange={e=>setRules(r=>{ const next=[...(r.cmfRules||[])]; next[0]={...(next[0]||{bankName:'TFSPH',mode:'formula'}), mode:'formula', pcSurcharge:Number(e.target.value)}; return {...r, cmfRules:next}; })} /></div>
            </div>
          </div>
          <div className="rounded-md border p-3 space-y-2">
            <div className="text-[11px] font-medium">Package Commission (PC) Net DI rule</div>
            <p className="text-[11px] text-muted-foreground">Unconfirmed by business rule. Set basis only when confirmed. While unconfigured, PC costings are saved as drafts and not financially validated for discount limits.</p>
            <div className="grid gap-2 sm:grid-cols-3">
              <label className="flex items-center gap-2 text-[12px]"><input type="checkbox" checked={!!rules.pcNetDiRule?.enabled} onChange={e=>setRules(r=>({...r, pcNetDiRule: e.target.checked ? { enabled:true, percent:r.pcNetDiRule?.percent ?? 0.01, basis:r.pcNetDiRule?.basis ?? 'srp' } : null }))} /> Enable PC Net DI minimum rule</label>
              <div className="space-y-1"><Label>Minimum %</Label><Input type="number" step="0.01" value={String(((rules.pcNetDiRule?.percent ?? 0.01) * 100))} onChange={e=>setRules(r=>({...r, pcNetDiRule: { enabled:true, percent:Number(e.target.value||1)/100, basis:r.pcNetDiRule?.basis ?? 'srp' }}))} /></div>
              <div className="space-y-1"><Label>Basis</Label>
                <select className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={rules.pcNetDiRule?.basis ?? ''} onChange={e=>setRules(r=>({...r, pcNetDiRule: e.target.value ? { enabled:true, percent:r.pcNetDiRule?.percent ?? 0.01, basis: e.target.value as 'srp'|'amount_financed' } : null }))}>
                  <option value="">Unconfigured (requires admin confirmation)</option>
                  <option value="srp">% of SRP</option>
                  <option value="amount_financed">% of Amount Financed</option>
                </select>
              </div>
            </div>
          </div>
          <div className="flex gap-2">
            <Button type="button" onClick={async ()=>{
              setRulesMsg(null);
              const res = await fetch('/api/costing/settings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({config:rules})});
              const data = await res.json();
              if(!res.ok){ setErr(data.error||'Failed to save rules'); return; }
              setRules(data.config || rules);
              setRulesMsg('Costing rules saved. New costings will use these defaults/rules; existing saved costings remain unchanged.');
            }}>Save costing rules</Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
