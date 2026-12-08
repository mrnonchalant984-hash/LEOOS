"use client";

import { Check, ChevronDown, Palette } from "lucide-react";
import { DESIGN_PRESETS, type DesignPresetId } from "@/lib/design-presets";

type Props = {
  value: DesignPresetId;
  onChange: (value: DesignPresetId) => void;
  disabled?: boolean;
};

export function StylePresetSelector({ value, onChange, disabled = false }: Props) {
  const selected = DESIGN_PRESETS[value];
  return (
    <details className="group relative inline-block max-w-full">
      <summary
        aria-label="Choose style preset"
        className={`inline-flex max-w-full cursor-pointer list-none items-center gap-2 rounded-full border border-white/10 bg-white/[.04] px-3 py-1.5 text-[11px] font-medium text-zinc-300 transition hover:bg-white/[.08] [&::-webkit-details-marker]:hidden ${disabled ? "pointer-events-none opacity-50" : ""}`}
      >
        <Palette size={12} aria-hidden="true" className="shrink-0 text-violet-300" />
        <span className="truncate">Style: {selected.label}</span>
        <ChevronDown size={12} aria-hidden="true" className="shrink-0 transition group-open:rotate-180" />
      </summary>
      <div className="absolute bottom-[calc(100%+8px)] left-0 z-[70] w-[min(300px,calc(100vw-40px))] rounded-xl border border-white/10 bg-[#17171c] p-1.5 shadow-2xl">
        {Object.values(DESIGN_PRESETS).map((preset) => {
          const active = value === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              disabled={disabled}
              aria-pressed={active}
              onClick={(event) => {
                onChange(preset.id as DesignPresetId);
                const details = event.currentTarget.closest("details");
                if (details) details.open = false;
              }}
              className={`flex w-full items-start justify-between gap-3 rounded-lg px-3 py-2.5 text-left transition hover:bg-white/[.06] disabled:opacity-50 ${active ? "bg-violet-500/10 text-white" : "text-zinc-300"}`}
            >
              <span className="min-w-0">
                <span className="block text-xs font-semibold">{preset.label}</span>
                <span className="mt-0.5 block text-[10px] leading-4 text-zinc-500">{preset.description}</span>
              </span>
              {active && <Check size={14} className="mt-0.5 shrink-0 text-violet-300" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    </details>
  );
}
