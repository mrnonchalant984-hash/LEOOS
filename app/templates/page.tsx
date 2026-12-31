'use client';

import { useMemo, useState } from 'react';
import { LEO_TEMPLATES } from '@/data/website-templates';
import Link from 'next/link';
import { ArrowUpRight, Layers3 } from 'lucide-react';
import { LEOAppShell, Panel } from '@/components/LEOAppShell';

export default function Templates() {
  const [activeType, setActiveType] = useState('all');
  const categories = useMemo(() => ['all', ...Array.from(new Set(LEO_TEMPLATES.map(template => template.type)))], []);
  const visibleTemplates = activeType === 'all' ? LEO_TEMPLATES : LEO_TEMPLATES.filter(template => template.type === activeType);
  const label = (value: string) => value.replaceAll('_', ' ').replace(/\b\w/g, letter => letter.toUpperCase());
  return <LEOAppShell title="Templates" subtitle="A curated set of starting points for your next project.">
    <section className="page-hero">
      <span className="mini-label"><Layers3 size={12} className="inline mr-2"/>PROJECT STARTING POINTS</span>
      <h2>Choose a direction.<br/>Make it your own.</h2>
      <p>Use these existing design foundations to begin a project. Bram can adapt the structure to your requirements, brand, content, and assets rather than treating a template as a finished product.</p>
    </section>
    <div className="mt-5 mb-4 flex flex-wrap gap-2" aria-label="Filter templates by category">
      {categories.map(category => <button key={category} type="button" aria-pressed={activeType === category} onClick={() => setActiveType(category)} className={`rounded-full border px-3 py-2 text-xs font-semibold transition ${activeType === category ? 'border-cyan-200/40 bg-cyan-200/10 text-cyan-100' : 'border-white/10 text-zinc-400 hover:text-white'}`}>{category === 'all' ? 'All templates' : label(category)}</button>)}
    </div>
    <div className="mb-3 flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-zinc-500">{visibleTemplates.length} templates</p><p className="text-xs text-zinc-500">Choose a template to prepare your build brief in Bram</p></div>
    <div className="template-library-grid">{visibleTemplates.map(template => <Panel key={template.id} className="template-library-item"><div className="flex items-center justify-between gap-3"><span className="rounded-full border border-cyan-200/20 bg-cyan-200/[.06] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-cyan-100">{label(template.type)}</span></div><h3>{template.name}</h3><p>{template.description}</p><div className="template-pages">{template.pages.join(' · ')}</div><Link href={`/app?template=${encodeURIComponent(template.id)}`} className="template-use-link">Use template in Bram <ArrowUpRight size={14}/></Link></Panel>)}</div>
  </LEOAppShell>;
}
