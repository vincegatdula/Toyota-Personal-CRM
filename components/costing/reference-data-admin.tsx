/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Version = { id: string; name: string; status: string; source_file_name: string | null; effective_date: string | null; published_at: string | null; created_at: string; notes: string | null };
type VehicleQualityRow = { id: string; lot_code?: string | null; model_name?: string | null; variant?: string | null; model_group: number | null; srp: number | string | null; dealer_price: number | string | null; pdi_gas_pms?: number | string | null; door_handle?: number | string | null; commission?: number | string | null };
type BankRateQualityRow = { id: string; bank_name: string; term_months: number; aor_percent: number | string | null; total_di_si_percent: number | string | null; is_available?: boolean; missing_fields?: string[] };
type PreviewResult = { units: unknown[]; bankRates: unknown[]; insurance: unknown[]; cifs: unknown[]; rebates: unknown[]; issues: { level: string; sheet?: string; message: string }[] };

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

  useEffect(() => {
    let alive = true;
    fetch("/api/costing/versions").then(r=>r.json()).then((data)=>{ if (alive && Array.isArray(data?.versions)) setVersions(data.versions); }).catch(()=>{});
    fetch("/api/costing/reference-quality").then(r=>r.json()).then((data)=>{ if(alive && !data.error) setQuality(data); }).catch(()=>{});
    return () => { alive = false; };
  }, []);

  async function doPreview() {
    if (!file) return;
    setBusy("preview"); setErr(null); setMsg(null);
    const fd = new FormData(); fd.append("workbook", file);
    const res = await fetch("/api/costing/reference", { method: "POST", body: fd });
    const data = await res.json();
    setBusy("");
    if (!res.ok) { setErr(data.error || "Preview failed"); return; }
    setPreview(data.parsed);
    setMsg(`Preview ready: ${data.parsed.units.length} units, ${data.parsed.bankRates.length} bank rates, ${data.parsed.insurance.length} insurance, ${data.parsed.cifs.length} CIF, ${data.parsed.rebates.length} rebates.`);
  }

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
    setBusy(publish ? "publish" : "draft"); setErr(null); setMsg(null);
    const fd = new FormData();
    fd.append("workbook", file); fd.append("name", name); fd.append("effective_date", effectiveDate); fd.append("publish", String(publish));
    const res = await fetch("/api/costing/import", { method: "POST", body: fd });
    const data = await res.json();
    setBusy("");
    if (!res.ok) { setErr(data.error || "Import failed"); return; }
    setMsg(`Imported ${publish ? "and published" : "as draft"}. Units ${data.counts.units}, bank rates ${data.counts.bankRates}, insurance ${data.counts.insurance}, CIF ${data.counts.cifs}, rebates ${data.counts.rebates}.`);
    setPreview(null);
    await loadVersions();
  }

  async function versionAction(id: string, action: "publish"|"archive") {
    setBusy(action+id); setErr(null); setMsg(null);
    const res = await fetch("/api/costing/versions", { method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify({ id, action }) });
    const data = await res.json();
    setBusy("");
    if (!res.ok) { setErr(data.error || "Action failed"); return; }
    setMsg(`Version ${action}ed.`); await loadVersions();
  }

  const issueCounts = preview ? {
    errors: preview.issues.filter((i:any)=>i.level==="error").length,
    warnings: preview.issues.filter((i:any)=>i.level==="warning").length,
  } : null;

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
          <div className="rounded-lg border p-3 text-[12px] space-y-2">
            <div className="font-medium">Preview summary</div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <div>Units: <strong>{preview.units.length}</strong></div>
              <div>Bank rates: <strong>{preview.bankRates.length}</strong></div>
              <div>Insurance: <strong>{preview.insurance.length}</strong></div>
              <div>CIF: <strong>{preview.cifs.length}</strong></div>
              <div>Rebates: <strong>{preview.rebates.length}</strong></div>
            </div>
            <div>Issues: <span className={issueCounts!.errors?"text-destructive":"text-muted-foreground"}>{issueCounts!.errors} errors</span>, <span className={issueCounts!.warnings?"text-amber-700":"text-muted-foreground"}>{issueCounts!.warnings} warnings</span></div>
            {preview.issues?.length ? <ul className="max-h-40 overflow-auto list-disc pl-5 text-[11px] text-muted-foreground">{preview.issues.slice(0,40).map((i:any,idx:number)=><li key={idx} className={i.level==="error"?"text-destructive":""}>[{i.sheet}] {i.message}</li>)}</ul> : <div className="text-muted-foreground">No issues detected.</div>}
            <div className="text-[11px] text-muted-foreground">Conflicting duplicates are flagged; identical duplicates are consolidated automatically. Missing bank rates are marked unavailable.</div>
          </div>
        ) : null}

        <div className="space-y-2">
        <div className="flex items-center justify-between gap-2"><div className="text-[13px] font-medium">Reference data quality (incomplete/ambiguous mappings)</div><Button type="button" size="sm" variant="outline" onClick={()=>loadQuality()} disabled={!!busy}>Refresh</Button></div>
        <p className="text-[11px] text-muted-foreground">Fix missing model group / SRP / dealer price / bank rates here. Bank-term rows are unavailable until both AOR and DI+SI are present (explicit 0 is allowed).</p>
        <div className="grid gap-3 lg:grid-cols-2">
          <div className="rounded-lg border p-2">
            <div className="text-[12px] font-medium mb-2">Vehicles needing attention ({quality?.vehicles?.length ?? 0})</div>
            <div className="max-h-56 overflow-auto space-y-2">
              {(quality?.vehicles||[]).slice(0,30).map((v)=> (
                <div key={v.id} className="grid grid-cols-6 gap-1 items-center text-[11px] border-b pb-1">
                  <div className="col-span-2 truncate" title={v.variant||v.model_name || ''}>{v.variant || v.model_name} <span className="text-muted-foreground">{v.lot_code||''}</span></div>
                  <select className="h-7 border rounded px-1" defaultValue={v.model_group ?? ''} onChange={(e)=>{ setQuality((q)=> q ? ({...q, vehicles: q.vehicles.map((x)=> x.id===v.id ? ({...x, model_group: e.target.value===''?null:Number(e.target.value)}) : x)}) : q); }}>
                    <option value="">Group?</option><option value="1">1</option><option value="2">2</option>
                  </select>
                  <input className="h-7 border rounded px-1" defaultValue={v.srp ?? ''} placeholder="SRP" onChange={e=>{ const val=e.target.value; setQuality((q)=> q ? ({...q, vehicles: q.vehicles.map((x)=> x.id===v.id ? ({...x, srp: val}) : x)}) : q); }} />
                  <input className="h-7 border rounded px-1" defaultValue={v.dealer_price ?? ''} placeholder="Dealer" onChange={e=>{ const val=e.target.value; setQuality((q)=> q ? ({...q, vehicles: q.vehicles.map((x)=> x.id===v.id ? ({...x, dealer_price: val}) : x)}) : q); }} />
                  <button className="underline text-brand text-left" disabled={!!busy} onClick={()=>{ const row = quality?.vehicles.find((x)=>x.id===v.id); if (row) void saveVehicle(row); }}>Save</button>
                </div>
              ))}
              {(quality?.vehicles||[]).length===0 ? <div className="text-[11px] text-muted-foreground">No incomplete vehicle mappings detected.</div> : null}
            </div>
          </div>
          <div className="rounded-lg border p-2">
            <div className="text-[12px] font-medium mb-2">Bank rates missing/unavailable ({quality?.bankRates?.length ?? 0})</div>
            <div className="max-h-56 overflow-auto space-y-2">
              {(quality?.bankRates||[]).slice(0,40).map((r)=> (
                <div key={r.id} className="grid grid-cols-6 gap-1 items-center text-[11px] border-b pb-1">
                  <div className="col-span-2 truncate">{r.bank_name} {r.term_months}m</div>
                  <input className="h-7 border rounded px-1" defaultValue={r.aor_percent ?? ''} placeholder="AOR (decimal)" onChange={e=>{ const val=e.target.value; setQuality((q)=> q ? ({...q, bankRates: q.bankRates.map((x)=> x.id===r.id ? ({...x, aor_percent: val}) : x)}) : q); }} />
                  <input className="h-7 border rounded px-1" defaultValue={r.total_di_si_percent ?? ''} placeholder="DI+SI (decimal)" onChange={e=>{ const val=e.target.value; setQuality((q)=> q ? ({...q, bankRates: q.bankRates.map((x)=> x.id===r.id ? ({...x, total_di_si_percent: val}) : x)}) : q); }} />
                  <div className="text-muted-foreground">{(r.missing_fields||[]).join(',')|| (r.is_available?'ok':'missing')}</div>
                  <button className="underline text-brand text-left" disabled={!!busy} onClick={()=>{ const row = quality?.bankRates.find((x)=>x.id===r.id); if (row) void saveBankRate(row); }}>Save</button>
                </div>
              ))}
              {(quality?.bankRates||[]).length===0 ? <div className="text-[11px] text-muted-foreground">No missing bank rates.</div> : null}
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-2">
          <div className="text-[13px] font-medium">Reference versions</div>
          <div className="overflow-auto">
            <table className="w-full text-[12px]">
              <thead><tr className="text-left text-muted-foreground border-b"><th className="py-1 pr-2">Name</th><th className="py-1 pr-2">Status</th><th className="py-1 pr-2">Effective</th><th className="py-1 pr-2">Source</th><th className="py-1 pr-2">Actions</th></tr></thead>
              <tbody>
                {versions.map(v => (
                  <tr key={v.id} className="border-b last:border-0">
                    <td className="py-1 pr-2">{v.name}</td>
                    <td className="py-1 pr-2">{v.status}</td>
                    <td className="py-1 pr-2">{v.effective_date || "—"}</td>
                    <td className="py-1 pr-2 max-w-[220px] truncate">{v.source_file_name || "—"}</td>
                    <td className="py-1 pr-2 flex gap-2">
                      {v.status !== "published" ? <button className="underline text-brand" disabled={!!busy} onClick={()=>versionAction(v.id,"publish")}>Publish</button> : <span className="text-emerald-700">Published</span>}
                      {v.status !== "archived" ? <button className="underline text-muted-foreground" disabled={!!busy} onClick={()=>versionAction(v.id,"archive")}>Archive</button> : null}
                    </td>
                  </tr>
                ))}
                {versions.length===0 ? <tr><td colSpan={5} className="py-2 text-muted-foreground">No versions yet (migration 0009 must be applied first).</td></tr> : null}
              </tbody>
            </table>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
