import { useEffect, useState, type ReactNode } from "react";
import { hexToRgb, isHex, rgbToHex, type RGB } from "../../core/color";

export function Panel({ title, actions, children, className = "" }: { title?: string; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`panel ${className}`}>
      {(title || actions) && (
        <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">{title}</h2>
          <div className="flex flex-wrap gap-2">{actions}</div>
        </header>
      )}
      {children}
    </section>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex min-h-9 items-center justify-between gap-4 py-1 text-sm">
      <span className="text-muted">{label}</span>
      {children}
    </label>
  );
}

export function Slider({ label, value, min, max, step = 1, onChange }: { label: string; value: number; min: number; max: number; step?: number; onChange(v: number): void }) {
  return (
    <Field label={label}>
      <span className="flex w-56 shrink-0 items-center gap-3">
        <input type="range" aria-label={label} className="w-full" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
        <span className="w-10 text-right tabular-nums">{Math.round(value * 100) / 100}</span>
      </span>
    </Field>
  );
}

export function Toggle({ label, checked, disabled, onChange }: { label: string; checked: boolean; disabled?: boolean; onChange(v: boolean): void }) {
  return (
    <Field label={label}>
      <input type="checkbox" className="check disabled:opacity-40" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    </Field>
  );
}

export function Select<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange(v: T): void }) {
  return (
    <Field label={label}>
      <select className="input w-56 shrink-0" value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </select>
    </Field>
  );
}

export function ColorInput({ label, value, onChange }: { label: string; value: string; onChange(v: string): void }) {
  const [hex, setHex] = useState(value);
  useEffect(() => setHex(value), [value]);
  const rgb = hexToRgb(value);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 py-1 text-sm">
      <span className="text-muted">{label}</span>
      <span className="flex items-center gap-1">
        <input type="color" aria-label={label} className="swatch" value={value.length === 7 ? value : rgbToHex(rgb)} onChange={(e) => onChange(e.target.value)} />
        <input className="input w-24 font-mono" aria-label={`${label} HEX`} value={hex} onChange={(e) => { setHex(e.target.value); if (isHex(e.target.value)) onChange(e.target.value); }} onBlur={() => setHex(value)} />
        {(["R", "G", "B"] as const).map((c, i) => (
          <input key={c} type="number" min={0} max={255} aria-label={`${label} ${c}`} title={c} className="input w-16" value={rgb[i]}
            onChange={(e) => { const next = [...rgb] as RGB; next[i] = Number(e.target.value); onChange(rgbToHex(next)); }} />
        ))}
      </span>
    </div>
  );
}

export function FileButton({ accept, className = "btn", children, onFile }: { accept: string; className?: string; children: ReactNode; onFile(f: File): void }) {
  return (
    <label className={`${className} cursor-pointer`} tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") e.currentTarget.click(); }}>
      {children}
      <input type="file" accept={accept} className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ""; }} />
    </label>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-3 text-sm text-muted">{children}</p>;
}
