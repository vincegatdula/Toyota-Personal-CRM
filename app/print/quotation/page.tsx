"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useRef, useState } from "react";
import { PrintAuto } from "@/components/print/print-auto";
import { QuotationPrintDocument, type QuotationPrintPayload } from "@/components/print/quotation-print-document";

export default function QuotationPrintPage() {
  const [payload, setPayload] = useState<QuotationPrintPayload | null>(null);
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
          if (!raw) throw new Error("Draft quotation not found. Please click Print / Save as PDF again.");
          try { localStorage.removeItem(draftKey); } catch {}
          setPayload(JSON.parse(raw));
          return;
        }
        if (id) {
          const res = await fetch(`/api/quotations/save?id=${encodeURIComponent(id)}`);
          const data = await res.json();
          const row = data?.rows?.[0];
          if (!row) throw new Error("Quotation not found.");
          const p = row.payload || {};
          setPayload({
            type: row.type === "cash" ? "cash" : "financing",
            quotation_date: row.quotation_date || p.quotation_date,
            customer_name: row.customer_name || p.customer_name,
            model_year: p.model_year,
            make: p.make || "TOYOTA",
            variant: p.variant || p.vehicle_name || "",
            color_options: p.color_options || "",
            unit_price: Number(p.unit_price ?? 0),
            discount_amount: Number(p.discount_amount ?? 0),
            lto_years: Number(p.lto_years ?? 3),
            lto_amount: Number(p.lto_amount ?? 0),
            insurance_text: p.insurance_text || "c/o MAA",
            total_price: Number(p.total_price ?? 0),
            dp_percent: Number(p.dp_percent ?? 0),
            dp_amount: Number(p.dp_amount ?? 0),
            term_months: Number(p.term_months ?? 0),
            term_years: Number(p.term_years ?? 0),
            monthly_amortization: Number(p.monthly_amortization ?? 0),
            total_dp: Number(p.total_dp ?? 0),
            lto_text: p.lto_text || "F R E E",
            freebie_1: p.freebie_1 || undefined,
            warranty_years: Number(p.warranty_years ?? 5),
            mp_name: p.mp_name || "",
            mp_title: p.mp_title || "Marketing Professional",
            mp_phone: p.mp_phone || "",
            mp_email: p.mp_email || "",
          });
          return;
        }
        throw new Error("Missing quotation reference.");
      } catch (e: any) {
        setErr(e?.message || "Failed to load quotation.");
      }
    })();
  }, []);

  if (err) return <main className="p-8 text-sm text-black bg-white min-h-screen">{err}</main>;
  if (!payload) return <main className="p-8 text-sm text-black bg-white min-h-screen">Loading document…</main>;
  return <main className="print-root">{auto ? <PrintAuto /> : null}<QuotationPrintDocument p={payload} /></main>;
}
