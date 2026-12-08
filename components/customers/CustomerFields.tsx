"use client";

import { useMemo, useState } from "react";
import { Select } from "@/components/ui/Select";
import { useCustomerStore } from "@/lib/store/useCustomerStore";
import { useProjectStore } from "@/lib/store/useProjectStore";
import { useArchitects } from "@/lib/hooks/useArchitects";
import { INDIA_STATES, citiesFor, stateOfCity } from "@/lib/utils/indiaPlaces";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/**
 * Architect picker: the Architects directory (Customers → Architects) plus any older names already typed on
 * customers or CRM records. "+ Add Architect" types a new name; the parent form saves it to the directory on save.
 */
export function ArchitectField({ value, onChange, inputClass, labelClass }: {
  value: string;
  onChange: (v: string) => void;
  inputClass: string;
  labelClass: string;
}) {
  const customers = useCustomerStore((s) => s.customers);
  const projects = useProjectStore((s) => s.projects);
  const { architects } = useArchitects();
  const known = useMemo(() => {
    const names = new Map<string, string>();
    [...architects.map((a) => a.name), ...customers.map((c) => c.architect), ...projects.map((p) => p.architect)]
      .forEach((a) => { const t = a?.trim(); if (t && !names.has(t.toLowerCase())) names.set(t.toLowerCase(), t); });
    return [...names.values()].sort((a, b) => a.localeCompare(b));
  }, [architects, customers, projects]);
  const [typing, setTyping] = useState(false);
  const isNew = typing || (!!value && !known.includes(value));

  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <label className={labelClass.replace("mb-1", "")}>Architect Name</label>
        <button
          type="button"
          className="text-xs text-brand-blue hover:underline"
          onClick={() => { setTyping(!isNew); if (isNew) onChange(""); }}
        >
          {isNew ? "Choose from list" : "+ Add Architect"}
        </button>
      </div>
      {isNew ? (
        <input className={inputClass} value={value} placeholder="Architect or studio name" autoFocus={typing} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <Select className={inputClass} value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">Select an architect</option>
          {known.map((a) => <option key={a} value={a}>{a}</option>)}
        </Select>
      )}
    </div>
  );
}

/** Birthday as Day / Month / Year pickers. Year is optional. */
export function BirthdayField({ day, month, year, onChange, inputClass, labelClass }: {
  day: string;
  month: string;
  year: string;
  onChange: (next: { day: string; month: string; year: string }) => void;
  inputClass: string;
  labelClass: string;
}) {
  const thisYear = new Date().getFullYear();
  return (
    <div>
      <label className={labelClass}>Birthday</label>
      <div className="grid grid-cols-3 gap-3">
        <Select className={inputClass} value={day} onChange={(e) => onChange({ day: e.target.value, month, year })}>
          <option value="">Day</option>
          {Array.from({ length: 31 }, (_, i) => <option key={i + 1} value={String(i + 1)}>{i + 1}</option>)}
        </Select>
        <Select className={inputClass} value={month} onChange={(e) => onChange({ day, month: e.target.value, year })}>
          <option value="">Month</option>
          {MONTHS.map((m, i) => <option key={m} value={String(i + 1)}>{m}</option>)}
        </Select>
        <Select className={inputClass} value={year} onChange={(e) => onChange({ day, month, year: e.target.value })}>
          <option value="">Year</option>
          {Array.from({ length: thisYear - 1919 }, (_, i) => String(thisYear - i)).map((y) => <option key={y} value={y}>{y}</option>)}
        </Select>
      </div>
    </div>
  );
}

const OTHER_CITY = "__other__";

/** State then City dropdowns (India). City narrows to the chosen state; "Other" lets you type a town that isn't listed. */
export function StateCityFields({ state, city, onChange, inputClass, labelClass }: {
  state: string;
  city: string;
  onChange: (next: { state: string; city: string }) => void;
  inputClass: string;
  labelClass: string;
}) {
  const cities = useMemo(() => citiesFor(state), [state]);
  const [typing, setTyping] = useState(false);
  const isOther = typing || (!!city && !cities.includes(city));
  const states = state && !INDIA_STATES.includes(state) ? [state, ...INDIA_STATES] : INDIA_STATES;

  return (
    <>
      <div>
        <label className={labelClass}>State</label>
        <Select
          className={inputClass}
          value={state}
          onChange={(e) => {
            const next = e.target.value;
            // Keep the city only if it belongs to the new state (or was typed by hand).
            const keep = isOther || citiesFor(next).includes(city);
            onChange({ state: next, city: keep ? city : "" });
          }}
        >
          <option value="">Select state</option>
          {states.map((s) => <option key={s} value={s}>{s}</option>)}
        </Select>
      </div>
      <div>
        <div className="flex items-center justify-between mb-1">
          <label className={labelClass.replace("mb-1", "")}>City</label>
          {isOther && (
            <button type="button" className="text-xs text-brand-blue hover:underline" onClick={() => { setTyping(false); onChange({ state, city: "" }); }}>
              Choose from list
            </button>
          )}
        </div>
        {isOther ? (
          <input className={inputClass} value={city} placeholder="Type city or town" autoFocus={typing} onChange={(e) => onChange({ state, city: e.target.value })} />
        ) : (
          <Select
            className={inputClass}
            value={city}
            onChange={(e) => {
              const v = e.target.value;
              if (v === OTHER_CITY) { setTyping(true); onChange({ state, city: "" }); return; }
              // Picking a city with no state chosen fills the state in.
              onChange({ state: state || stateOfCity(v) || "", city: v });
            }}
          >
            <option value="">Select city</option>
            {cities.map((c) => <option key={c} value={c}>{c}</option>)}
            <option value={OTHER_CITY}>Other (type it)</option>
          </Select>
        )}
      </div>
    </>
  );
}
