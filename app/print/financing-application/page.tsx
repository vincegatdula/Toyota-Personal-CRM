"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState } from "react";
import { PrintAuto } from "@/components/print/print-auto";
import { FinancingApplicationPrintDocument } from "@/components/print/financing-application-print-document";

export default function FinancingApplicationPrintPage() {
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const [auto, setAuto] = useState(false);

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const id = sp.get("id");
    const shouldAuto = sp.get("autoprint") === "1";
    queueMicrotask(() => { if (shouldAuto) setAuto(true); });
    (async () => {
      try {
        if (!id) throw new Error("Missing financing application reference.");
        const res = await fetch(`/api/financing/print?id=${encodeURIComponent(id)}`, { cache: "no-store" });
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error || "Failed to load financing application.");
        setData(json);
      } catch (e: any) {
        setErr(e?.message || "Failed to load financing application.");
      }
    })();
  }, []);

  if (err) return <main className="p-8 text-sm text-black bg-white min-h-screen">{err}</main>;
  if (!data) return <main className="p-8 text-sm text-black bg-white min-h-screen">Loading document…</main>;
  return <main className="print-root">{auto ? <PrintAuto /> : null}<FinancingApplicationPrintDocument app={data.app} lead={data.lead} borrowers={data.borrowers || []} /></main>;
}
