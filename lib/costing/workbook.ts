import JSZip from "jszip";

export type WorkbookIssue = { level: "error" | "warning"; sheet: string; row?: number; message: string };

export interface ParsedUnit {
  lotCode: string | null;
  modelName: string;
  variant: string;
  srp: number | null;
  dealerPrice: number | null;
  lto: number | null;
  tint: number | null;
  seatCover: number | null;
  extendedWarranty: number | null;
  pdiGasPms: number | null;
  doorHandle: number | null;
  modelGroup: 1 | 2 | null;
}

export interface ParsedInsurance { lotCode: string | null; modelName: string; insuranceCost: number | null; subsidy: number | null; isNoSubsidy: boolean; }
export interface ParsedCif { lotCode: string | null; modelName: string; amount: number | null; isNoIncentive: boolean; raw: string | null; }
export interface ParsedRebate { lotCode: string | null; modelName: string; dealerAccount: number | null; tmpRebate: number | null; total: number | null; }
export interface ParsedBankRate { bankName: string; termMonths: number; aorPercent: number | null; totalDiSiPercent: number | null; isAvailable: boolean; missingFields: string[]; }

export interface WorkbookParseResult {
  units: ParsedUnit[];
  insurance: ParsedInsurance[];
  cifs: ParsedCif[];
  rebates: ParsedRebate[];
  bankRates: ParsedBankRate[];
  issues: WorkbookIssue[];
}

function norm(v: unknown) { return String(v ?? "").replace(/\s+/g, " ").trim(); }
function normKey(v: unknown) { return norm(v).toLowerCase(); }
function toNum(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const s = String(v).replace(/,/g, "").trim();
  if (!s || /^-+$/.test(s) || /^n\/?a$/i.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
function isNoIncentiveText(v: unknown) {
  const s = normKey(v);
  return s.includes("no incentive") || s === "no" || s === "none" || s === "n/a";
}

async function readSheetRows(zip: JSZip, path: string, shared: string[]) {
  const file = zip.file(path);
  if (!file) return [] as Record<string, string>[];
  const xml = await file.async("string");
  // parse rows/cells with regex (small enough, avoids DOM parser deps)
  const rowMatches = [...xml.matchAll(/<row[^>]*r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g)];
  const rows: Record<string, string>[] = [];
  for (const m of rowMatches) {
    const rowNum = Number(m[1]);
    const body = m[2];
    const cells: Record<string, string> = { __row: String(rowNum) };
    const cellMatches = [...body.matchAll(/<c([^>]*)>([\s\S]*?)<\/c>/g)];
    for (const cm of cellMatches) {
      const attrs = cm[1];
      const inner = cm[2];
      const ref = /r="([A-Z]+)\d+"/.exec(attrs)?.[1];
      if (!ref) continue;
      const t = /t="([a-z]+)"/.exec(attrs)?.[1];
      const v = /<v>([\s\S]*?)<\/v>/.exec(inner)?.[1];
      let value = "";
      if (v !== undefined) {
        if (t === "s") {
          const idx = Number(v);
          value = shared[idx] ?? "";
        } else if (t === "str" || t === "inlineStr") {
          value = v;
        } else {
          // Some sheets store text cells as numeric shared-string refs without explicit t="s".
          const raw = String(v);
          const idx = Number(raw);
          const looksNumeric = /^-?\d+(\.\d+)?$/.test(raw);
          const hasDecimal = raw.includes(".");
          const maybeShared = looksNumeric && !hasDecimal && Number.isInteger(idx) && idx >= 0 && idx < shared.length;
          const sharedVal = maybeShared ? shared[idx] : null;
          // Prefer shared text when it contains letters (labels like PNB/WIGO) and raw has no decimal.
          if (sharedVal != null && /[A-Za-z]/.test(sharedVal)) value = sharedVal;
          else value = raw;
        }
      } else {
        const is = /<is>[\s\S]*?<t[^>]*>([\s\S]*?)<\/t>[\s\S]*?<\/is>/.exec(inner)?.[1];
        value = is ?? "";
      }
      cells[ref] = value.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
    }
    rows[rowNum] = cells;
  }
  return rows;
}

async function loadShared(zip: JSZip) {
  const f = zip.file("xl/sharedStrings.xml");
  if (!f) return [] as string[];
  const xml = await f.async("string");
  const sis = [...xml.matchAll(/<si>([\s\S]*?)<\/si>/g)];
  return sis.map((m) => [...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join(""));
}

async function sheetPathMap(zip: JSZip) {
  const wb = await zip.file("xl/workbook.xml")!.async("string");
  const rels = await zip.file("xl/_rels/workbook.xml.rels")!.async("string");
  const relMap = new Map<string, string>();
  for (const m of rels.matchAll(/<Relationship[^>]*Id="([^"]+)"[^>]*Target="([^"]+)"/g)) relMap.set(m[1], m[2]);
  const out = new Map<string, string>();
  for (const m of wb.matchAll(/<sheet[^>]*name="([^"]+)"[^>]*r:id="([^"]+)"/g)) {
    const target = relMap.get(m[2]);
    if (target) out.set(m[1], target.startsWith("/") ? target.slice(1) : `xl/${target.replace(/^xl\//,'')}`.replace(/^xl\/xl\//,'xl/'));
  }
  return out;
}

function rowObj(rows: Record<string,string>[], r: number) { return rows[r] ?? {}; }

function detectHeaderRow(rows: Record<string,string>[], wanted: string[], max=20) {
  for (let r=1;r<=max;r++) {
    const row = rows[r]; if (!row) continue;
    const vals = Object.values(row).map(normKey);
    const hits = wanted.filter(w => vals.some(v => v.includes(w))).length;
    if (hits >= Math.min(2, wanted.length)) return r;
  }
  return -1;
}

function colByHeader(rows: Record<string,string>[], headerRow: number, needle: string) {
  const row = rows[headerRow] || {};
  for (const [c,v] of Object.entries(row)) {
    if (c === '__row') continue;
    if (normKey(v).includes(normKey(needle))) return c;
  }
  return null;
}

export async function parseCostingWorkbook(buffer: ArrayBuffer | Buffer): Promise<WorkbookParseResult> {
  const zip = await JSZip.loadAsync(buffer);
  const shared = await loadShared(zip);
  const map = await sheetPathMap(zip);
  const issues: WorkbookIssue[] = [];

  const getSheet = async (namePart: string) => {
    const entry = [...map.entries()].find(([n]) => normKey(n).includes(normKey(namePart)));
    if (!entry) { issues.push({ level:"error", sheet: namePart, message:`Sheet not found: ${namePart}` }); return { name: namePart, rows: [] as Record<string,string>[] }; }
    const rows = await readSheetRows(zip, entry[1], shared);
    return { name: entry[0], rows };
  };

  const unitSheet = await getSheet("Unit Details");
  const insureSheet = await getSheet("TOYOTA INSURE SALES REBATE");
  const cifSheet = await getSheet("CUSTOMER INCENTIVE FUND");
  const rebateSheet = await getSheet("2026 REGULAR SALES REBATE");
  const bankSheet = await getSheet("Bank Rates");

  const units: ParsedUnit[] = [];
  if (unitSheet.rows.length) {
    const hr = detectHeaderRow(unitSheet.rows, ["srp", "wsp"]) > 0 ? detectHeaderRow(unitSheet.rows, ["srp", "wsp"]) : detectHeaderRow(unitSheet.rows, ["variant", "srp"]);
    const cModel = colByHeader(unitSheet.rows, hr, "model") || "B";
    const cVariant = colByHeader(unitSheet.rows, hr, "variant") || "E";
    const cLot = colByHeader(unitSheet.rows, hr, "lot") || "J";
    const cSrp = colByHeader(unitSheet.rows, hr, "srp") || "L";
    const cWsp = colByHeader(unitSheet.rows, hr, "wsp") || "N";
    const cLto = colByHeader(unitSheet.rows, hr, "lto") || "P";
    const cTint = colByHeader(unitSheet.rows, hr, "la35") || "R";
    const cSeat = colByHeader(unitSheet.rows, hr, "seat") || "X";
    const cEw = colByHeader(unitSheet.rows, hr, "ext") || "Z";
    const pickNum = (row: Record<string,string>, primary: string, alts: string[]) => {
      const p = toNum(row[primary]); if (p != null) return p;
      for (const a of alts) { const v = toNum(row[a]); if (v != null) return v; }
      return null;
    };
    const pickText = (row: Record<string,string>, primary: string, alts: string[]) => {
      const p = norm(row[primary]); if (p) return p;
      for (const a of alts) { const v = norm(row[a]); if (v) return v; }
      return "";
    };
    let currentModel = "";
    for (let r = Math.max(hr + 1, 2); r < unitSheet.rows.length; r++) {
      const row = rowObj(unitSheet.rows, r); if (!row) continue;
      const entries = Object.entries(row).filter(([k])=>k!=='__row').map(([col,v])=>({col, raw:String(v??''), text:norm(v), num:toNum(v)}));
      const textCells = entries.filter(e=>e.text && e.num==null);
      const numCells = entries.filter(e=>e.num!=null);
      // lot code heuristic
      const lotCell = textCells.find(e=>/^[A-Z0-9]{1,8}-[A-Z0-9]{2,6}$/i.test(e.text)) || (norm(row[cLot]) ? {text:norm(row[cLot])} : null);
      const lot = lotCell?.text || pickText(row, cLot, ["K","J","I"]);
      // variant/model heuristics
      const modelCandidates = textCells.filter(e=>e.text.length<=20 && /^[A-Z0-9 .\-/]+$/.test(e.text) && e.text === e.text.toUpperCase() && !/^-/.test(e.text) && e.col <= 'D');
      const variantCandidates = textCells.filter(e=>e.text.length>=5 && /[A-Z]/i.test(e.text) && !/^[A-Z0-9]{1,8}-[A-Z0-9]{2,6}$/i.test(e.text) && e.col >= 'C' && e.col <= 'H');
      const model = pickText(row, cModel, ["B","C","D"]) || modelCandidates[0]?.text || "";
      let variant = pickText(row, cVariant, ["E","F","G","D"]) || variantCandidates.sort((a,b)=>b.text.length-a.text.length)[0]?.text || "";
      if (model && !currentModel) currentModel = model;
      if (model && variant && model === variant) { /* keep */ }
      if (model && !variant) variant = model;
      // numeric heuristics: SRP/dealer are large values
      const money = numCells.filter(e=> (e.num as number) > 100000 && (e.num as number) < 20000000).sort((a,b)=>(a.col.length-b.col.length)||(a.col.localeCompare(b.col)));
      const srp = pickNum(row, cSrp, ["L","K","M"]) ?? money[0]?.num ?? null;
      const dealerPrice = pickNum(row, cWsp, ["N","M","O"]) ?? (money.find(e=>e.num !== srp && (srp==null || (e.num as number) < srp))?.num ?? null);
      if (!variant && !lot && srp == null && dealerPrice == null) continue;
      if (!variant && !lot && !model && srp == null && dealerPrice == null) continue;
      const variantName = (variant && !/^[A-Z0-9]{1,8}-[A-Z0-9]{2,6}$/i.test(variant)) ? variant : (model && lot ? `${model} (${lot})` : (model || lot || currentModel || 'Unknown'));
      units.push({
        lotCode: lot || null,
        modelName: currentModel || model || variantName,
        variant: variantName,
        srp,
        dealerPrice,
        lto: pickNum(row, cLto, ["P","O","Q"]) ?? null,
        tint: pickNum(row, cTint, ["R","Q","S"]) ?? null,
        seatCover: pickNum(row, cSeat, ["X","W","AA"]) ?? null,
        extendedWarranty: pickNum(row, cEw, ["Z","AE","AD","Y","AA"]) ?? null,
        pdiGasPms: pickNum(row, "AF", ["AG","AF","AE"]) ?? null,
        doorHandle: null,
        modelGroup: null,
      });
    }
  }

  const insurance: ParsedInsurance[] = [];
  if (insureSheet.rows.length) {
    const hr = detectHeaderRow(insureSheet.rows, ["variant","rebate","lot"]);
    const cModel = colByHeader(insureSheet.rows, hr, "model") || "C";
    const cVariant = colByHeader(insureSheet.rows, hr, "variant") || "F";
    const cLot = colByHeader(insureSheet.rows, hr, "lot") || "K";
    const cCost = colByHeader(insureSheet.rows, hr, "dealer's ins") || colByHeader(insureSheet.rows, hr, "insurance") || "M";
    const cSub = colByHeader(insureSheet.rows, hr, "sales rebate") || "O";
    let currentModel = "";
    for (let r = hr+1; r < insureSheet.rows.length; r++) {
      const row = rowObj(insureSheet.rows, r); if (!row) continue;
      const model = norm(row[cModel]); const variant = norm(row[cVariant]); const lot = norm(row[cLot]);
      if (model) currentModel = model;
      if (!variant && !lot) continue;
      const rawSub = row[cSub];
      insurance.push({ lotCode: lot || null, modelName: variant || currentModel || model, insuranceCost: toNum(row[cCost]), subsidy: toNum(rawSub), isNoSubsidy: isNoIncentiveText(rawSub) || rawSub === undefined });
    }
  }

  const cifs: ParsedCif[] = [];
  if (cifSheet.rows.length) {
    const hr = detectHeaderRow(cifSheet.rows, ["variant","cif","lot"]);
    const cModel = colByHeader(cifSheet.rows, hr, "model") || "C";
    const cVariant = colByHeader(cifSheet.rows, hr, "variant") || "F";
    const cLot = colByHeader(cifSheet.rows, hr, "lot") || "K";
    const cAmt = colByHeader(cifSheet.rows, hr, "cif") || "M";
    let currentModel = "";
    for (let r = hr+1; r < cifSheet.rows.length; r++) {
      const row = rowObj(cifSheet.rows, r); if (!row) continue;
      const model = norm(row[cModel]); const variant = norm(row[cVariant]); const lot = norm(row[cLot]);
      if (model) currentModel = model;
      if (!variant && !lot) continue;
      const raw = row[cAmt];
      cifs.push({ lotCode: lot || null, modelName: variant || currentModel || model, amount: toNum(raw), isNoIncentive: isNoIncentiveText(raw), raw: norm(raw) || null });
    }
  }

  const rebates: ParsedRebate[] = [];
  if (rebateSheet.rows.length) {
    const hr = detectHeaderRow(rebateSheet.rows, ["unit details","lot id","tmp rebate"]);
    const cModel = colByHeader(rebateSheet.rows, hr, "unit") || "C";
    const cLot = colByHeader(rebateSheet.rows, hr, "lot") || "D";
    const cDealer = colByHeader(rebateSheet.rows, hr, "dlr") || "E";
    const cTmp = colByHeader(rebateSheet.rows, hr, "tmp") || "F";
    const cTotal = colByHeader(rebateSheet.rows, hr, "total") || "G";
    for (let r = hr+1; r < rebateSheet.rows.length; r++) {
      const row = rowObj(rebateSheet.rows, r); if (!row) continue;
      const model = norm(row[cModel]); const lot = norm(row[cLot]);
      if (!model && !lot) continue;
      rebates.push({ lotCode: lot || null, modelName: model || lot, dealerAccount: toNum(row[cDealer]), tmpRebate: toNum(row[cTmp]), total: toNum(row[cTotal]) });
    }
  }

  const bankRates: ParsedBankRate[] = [];
  if (bankSheet.rows.length) {
    // Bank Rates sheet layout varies (merged headers). Scan header rows for bank names and nearby AOR/DI columns.
    const headerRows = [1,2,3,4,5].map((r)=>rowObj(bankSheet.rows,r));
    const allCols = Array.from(new Set(headerRows.flatMap((r)=>Object.keys(r)).filter(c=>c!=="__row"))).sort((a,b)=>a.length-b.length||a.localeCompare(b));
    const bankNames = new Set(["tfsp","tfsph","tfs","bpi","pnb","security bank","secbank","maybank","rcbc","eastwest","bdo","psbank","chinabank","robinsons bank","sterling bank","baiphil"]);
    const anchors: { bank: string; col: string; colIdx: number }[] = [];
    for (let ri=0; ri<headerRows.length; ri++) {
      const row = headerRows[ri];
      for (const c of allCols) {
        const v = norm(row[c]); if (!v) continue;
        const key = normKey(v);
        if (bankNames.has(key) || ["bpi","pnb","tfsp","tfsp h","tfsph","security bank","secbank","maybank","rcbc","eastwest","bdo","psbank","chinabank","robinsons bank","sterling"].includes(key)) {
          anchors.push({ bank: v.replace(/\s+/g,' ').trim(), col: c, colIdx: allCols.indexOf(c) });
        }
      }
    }
    // de-dupe by bank+nearby col
    const seen = new Set<string>();
    const bankCols: { bank: string; aorCol: string; diCol: string | null }[] = [];
    for (const a of anchors) {
      // find AOR/DI columns to the right of anchor (within next 4 cols)
      let aorCol: string | null = null; let diCol: string | null = null;
      for (let i=a.colIdx; i<Math.min(allCols.length, a.colIdx+6); i++) {
        const c = allCols[i];
        const hv = normKey(headerRows[3][c] || headerRows[2][c] || headerRows[4][c] || headerRows[1][c] || "");
        if (!aorCol && (hv === "aor" || hv.includes("aor"))) aorCol = c;
        if (!diCol && (hv === "di" || hv === "di%" || hv.includes(" di") || hv.endsWith("di"))) diCol = c;
      }
      // fallback: known layout pairs from sheet (D/E TFSP, F/G PNB, H/I BPI, J/K Security, L/M Maybank etc.)
      if (!aorCol) {
        const c = a.col; aorCol = c; // may be wrong but better than dropping
      }
      const key = normKey(a.bank)+"|"+aorCol+"|"+(diCol||"");
      if (seen.has(key)) continue; seen.add(key);
      bankCols.push({ bank: a.bank, aorCol, diCol });
    }
    // Fallback hard map if headers were not detected reliably
    if (bankCols.length === 0) {
      bankCols.push(
        { bank: "TFSPH", aorCol: "D", diCol: "E" },
        { bank: "PNB", aorCol: "F", diCol: "G" },
        { bank: "BPI", aorCol: "H", diCol: "I" },
        { bank: "Security Bank", aorCol: "J", diCol: "K" },
        { bank: "Maybank", aorCol: "L", diCol: "M" },
        { bank: "RCBC", aorCol: "N", diCol: "O" },
        { bank: "Eastwest", aorCol: "P", diCol: "Q" },
      );
    }
    const fixedPairs: Array<[string,string,string]> = [["D","E","TFSPH"],["F","G","PNB"],["H","I","BPI"],["J","K","Security Bank"],["L","M","Maybank"],["N","O","RCBC"],["P","Q","Eastwest"],["R","S","China Bank"],["T","U","Bankcom"],["V","W","PSBank"],["X","Y","Robinsons Bank"],["Z","AA","Sterling Bank"]];
    // Deterministic parse by known sheet layout (A=term, D/E onward bank pairs).
    for (let r=2; r<bankSheet.rows.length; r++) {
      const row = rowObj(bankSheet.rows, r); if (!row || Object.keys(row).length===0) continue;
      const term = toNum(row["C"] ?? row["B"] ?? row["A"]);
      if (term == null || term < 6 || term > 120 || Math.abs(term-Math.round(term))>0.001) continue;
      for (const [ac,dc,bank] of fixedPairs) {
        const aor = toNum(row[ac]);
        const di = toNum(row[dc]);
        if (aor == null && di == null) continue;
        const missing: string[] = [];
        if (aor == null) missing.push("aor");
        if (di == null) missing.push("total_di_si");
        // Unavailable whenever any required rate is missing. Explicit 0 is allowed.
        const isAvailable = aor != null && di != null;
        bankRates.push({ bankName: bank, termMonths: Math.round(term), aorPercent: aor, totalDiSiPercent: di, isAvailable, missingFields: missing });
      }
    }
  }

  // Consolidation/conflict detection
  function consolidate<T>(items: T[], keyFn: (t:T)=>string, merge: (a:T,b:T)=>{item:T; conflict?:string}, sheet: string) {
    const map = new Map<string,T>();
    for (const it of items) {
      const k = keyFn(it); if (!k) continue;
      const prev = map.get(k);
      if (!prev) { map.set(k,it); continue; }
      const res = merge(prev,it); map.set(k,res.item); if (res.conflict) issues.push({level:"warning", sheet, message:res.conflict});
    }
    return [...map.values()];
  }

  const unitsC = consolidate(units, u => `${normKey(u.lotCode||u.variant)}|${normKey(u.variant)}`, (a,b)=> {
    const same = a.srp===b.srp && a.dealerPrice===b.dealerPrice;
    return { item: a.srp!=null?a:b, conflict: same?undefined:`Conflicting duplicate unit ${a.variant} (${a.lotCode||'no lot'})` };
  }, unitSheet.name);
  const insC = consolidate(insurance, i => normKey(i.lotCode||i.modelName), (a,b)=>({ item: a.insuranceCost!=null?a:b, conflict: (a.insuranceCost!==b.insuranceCost||a.subsidy!==b.subsidy)?`Conflicting insurance duplicate ${a.modelName}`:undefined }), insureSheet.name);
  const cifsC = consolidate(cifs, i => `${normKey(i.lotCode||i.modelName)}`, (a,b)=>{
    const same = a.amount===b.amount && a.isNoIncentive===b.isNoIncentive;
    return { item: (a.amount!=null||a.isNoIncentive)?a:b, conflict: same?undefined:`Conflicting CIF duplicate ${a.modelName} (${a.lotCode||'no lot'})` };
  }, cifSheet.name);
  const rebatesC = consolidate(rebates, i => normKey(i.lotCode||i.modelName), (a,b)=>({ item: a.total!=null?a:b, conflict: (a.total!==b.total)?`Conflicting rebate duplicate ${a.modelName}`:undefined }), rebateSheet.name);
  const bankC = consolidate(bankRates, i => `${normKey(i.bankName)}|${i.termMonths}`, (a,b)=>({ item: a.aorPercent!=null?a:b, conflict: (a.aorPercent!==b.aorPercent||a.totalDiSiPercent!==b.totalDiSiPercent)?`Conflicting bank rate ${a.bankName} ${a.termMonths}m`:undefined }), bankSheet.name);

  // Flag incomplete/ambiguous reference rows so admin can correct before publish.
  for (const u of unitsC) {
    if (u.srp == null || u.dealerPrice == null) issues.push({level:"error", sheet: unitSheet.name, message:`Incomplete unit pricing for ${u.variant || u.modelName} (${u.lotCode || 'no lot'}): missing SRP/dealer price.`});
    if (u.modelGroup == null) issues.push({level:"warning", sheet: unitSheet.name, message:`Model group missing for ${u.variant || u.modelName} (${u.lotCode || 'no lot'}). Set before using auto group-based rules.`});
  }
  for (const b of bankC) {
    if (!b.isAvailable) issues.push({level:"warning", sheet: bankSheet.name, message:`Bank rate unavailable ${b.bankName} ${b.termMonths}m: missing ${b.missingFields.join(', ') || 'required rate'}.`});
  }
  if (unitsC.length===0) issues.push({level:"error",sheet:unitSheet.name,message:"No unit rows parsed."});
  if (bankC.length===0) issues.push({level:"error",sheet:bankSheet.name,message:"No bank rate rows parsed."});

  return { units: unitsC, insurance: insC, cifs: cifsC, rebates: rebatesC, bankRates: bankC, issues };
}
