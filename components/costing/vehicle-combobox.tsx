"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { matchVehicles, vehicleIsAvailable, vehicleLabel, type RefVehicle } from "@/lib/costing/vehicle-match";

export function VehicleCombobox({
  vehicles,
  valueId,
  query,
  onQueryChange,
  onSelect,
  disabled,
  label = "Vehicle (published reference)",
  placeholder = "Search vehicle / variant / lot code",
  helperText,
}: {
  vehicles: RefVehicle[];
  valueId: string;
  query: string;
  onQueryChange: (value: string) => void;
  onSelect: (vehicle: RefVehicle | null) => void;
  disabled?: boolean;
  label?: string;
  placeholder?: string;
  helperText?: string | null;
}) {
  const selected = useMemo(() => vehicles.find((v) => v.id === valueId) ?? null, [vehicles, valueId]);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const matches = useMemo(() => {
    const q = query.trim();
    if (!q) return vehicles.slice(0, 40).map((vehicle) => ({ vehicle, score: 0 }));
    if (selected && q === vehicleLabel(selected)) return vehicles.slice(0, 40).map((vehicle) => ({ vehicle, score: 0 }));
    return matchVehicles(query, vehicles, 40);
  }, [query, vehicles, selected]);

  return (
    <div className="space-y-1 sm:col-span-2" ref={rootRef}>
      <Label>{label}</Label>
      <Input
        value={query}
        disabled={disabled}
        placeholder={placeholder}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          const v = e.target.value;
          onQueryChange(v);
          setOpen(true);
          if (selected && v !== vehicleLabel(selected)) onSelect(null);
        }}
      />
      {open && !disabled ? (
        <div className="max-h-60 overflow-auto rounded-md border bg-background shadow-sm">
          {matches.length === 0 ? (
            <div className="px-3 py-2 text-[12px] text-muted-foreground">No matching published vehicle found. Clear the search to see all available vehicles.</div>
          ) : matches.map(({ vehicle }) => {
            const available = vehicleIsAvailable(vehicle);
            return (
              <button
                type="button"
                key={vehicle.id}
                className={`block w-full px-3 py-2 text-left text-[12px] hover:bg-muted ${vehicle.id === valueId ? "bg-muted/60" : ""}`}
                onMouseDown={(e) => { e.preventDefault(); }}
                onClick={() => { onSelect(vehicle); onQueryChange(vehicleLabel(vehicle)); setOpen(false); }}
              >
                <div className="font-medium">{vehicleLabel(vehicle)}</div>
                <div className="text-muted-foreground">
                  SRP ₱{Number(vehicle.srp ?? 0).toLocaleString()} · Dealer ₱{Number(vehicle.dealer_price ?? 0).toLocaleString()} · Group {vehicle.model_group ?? "?"}
                  {!available ? " · unavailable/incomplete" : ""}
                </div>
              </button>
            );
          })}
        </div>
      ) : null}
      {helperText ? <p className="text-[11px] text-muted-foreground">{helperText}</p> : null}
      {selected ? (
        <p className="text-[11px] text-emerald-700 dark:text-emerald-300">Selected reference: {vehicleLabel(selected)} (SRP ₱{Number(selected.srp ?? 0).toLocaleString()}, Dealer ₱{Number(selected.dealer_price ?? 0).toLocaleString()})</p>
      ) : (
        <p className="text-[11px] text-amber-700">No vehicle selected. Select a published vehicle to auto-populate SRP and reference costs.</p>
      )}
    </div>
  );
}
