"use client";

import { useEffect, useMemo, useState } from "react";
import { Command, Search, Sparkles } from "lucide-react";

type Skill = { name: string; description: string; version: string; source: string; enabled: boolean };

export function SkillSlashPicker({ query, onSelect }: { query: string; onSelect: (skill: Skill) => void }) {
  const [skills, setSkills] = useState<Skill[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/skills", { cache: "no-store" })
      .then(async response => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "Skills are unavailable.");
        return data;
      })
      .then(data => { if (active) setSkills(Array.isArray(data.skills) ? data.skills.filter((skill: Skill) => skill.enabled) : []); })
      .catch(cause => { if (active) setError(cause instanceof Error ? cause.message : "Skills are unavailable."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return skills.filter(skill => !needle || skill.name.includes(needle) || skill.description.toLowerCase().includes(needle)).slice(0, 8);
  }, [query, skills]);

  return <div role="listbox" aria-label="Available Bram skills" className="mb-2 max-h-64 overflow-y-auto overscroll-contain rounded-xl border border-white/15 bg-[#1b1b1b] p-2 shadow-2xl">
    <div className="flex items-center gap-2 px-2 pb-2 text-[10px] font-semibold uppercase tracking-[.14em] text-zinc-500"><Command size={12}/> Run a skill <span className="ml-auto normal-case tracking-normal text-zinc-600">Select to insert</span></div>
    {loading ? <p className="px-2 py-3 text-xs text-zinc-500">Loading available skills…</p>
      : error ? <p role="alert" className="px-2 py-3 text-xs text-amber-300">{error}</p>
      : filtered.length ? filtered.map(skill => <button key={skill.name} type="button" role="option" aria-label={`Use ${skill.name}`} onClick={() => onSelect(skill)} className="flex w-full items-start gap-2 rounded-lg px-2 py-2.5 text-left hover:bg-white/[.07] focus:bg-white/[.07] focus:outline-none">
        <Sparkles size={14} className="mt-0.5 shrink-0 text-[var(--gold)]"/>
        <span className="min-w-0 flex-1"><span className="block text-xs font-semibold text-zinc-100">/{skill.name}</span><span className="mt-0.5 block line-clamp-2 text-[10px] leading-4 text-zinc-500">{skill.description}</span></span>
        <span className="shrink-0 text-[9px] text-zinc-600">{skill.source}</span>
      </button>)
      : <div className="flex items-center gap-2 px-2 py-3 text-xs text-zinc-500"><Search size={13}/>No matching skill. Try another name.</div>}
    <p className="border-t border-white/[.07] px-2 pt-2 text-[10px] text-zinc-600">Bram loads the selected skill instructions before working. Only enabled skills available to your account are shown.</p>
  </div>;
}
