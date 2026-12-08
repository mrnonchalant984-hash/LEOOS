"use client";

import { Check, Palette } from "lucide-react";
import { DESIGN_PRESETS, type DesignPresetId } from "@/lib/design-presets";

type Props = {
  value: DesignPresetId;
  onChange: (value: DesignPresetId) => void;
  disabled?: boolean;
};

export function StylePresetSelector({ value, onChange, disabled = false }: Props) {
  return (
    <fieldset className="w-full">
      <legend className="mb-2 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[.16em] text-zinc-500">
        <Palette size={13} aria-hidden="true" /> Style preset
      </legend>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {Object.values(DESIGN_PRESETS).map((preset) => {
          const selected = value === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              disabled={disabled}
              aria-pressed={selected}
              onClick={() => onChange(preset.id as DesignPresetId)}
              className={`relative rounded-xl border p-3 text-left transition-all disabled:cursor-not-allowed disabled:opacity-50 ${selected ? "border-violet-400/70 bg-violet-500/10" : "border-white/10 bg-white/[.02] hover:bg-white/[.05]"}`}
            >
              <span className="flex items-center justify-between gap-2 text-xs font-semibold text-zinc-100">
                {preset.label}
                {selected && <Check size={14} className="shrink-0 text-violet-300" aria-hidden="true" />}
              </span>
              <span className="mt-2 block text-[11px] leading-relaxed text-zinc-400">{preset.description}</span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
