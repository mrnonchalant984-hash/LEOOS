"use client";
import { useState } from 'react';
import { ArrowRight, CheckCircle2, Code2, Layers3, ShieldCheck, Workflow } from 'lucide-react';

const checklist=['Define product scope','Design data model and access rules','Implement core application flow'];
const checks=[['Source files','Workspace source'],['Automated tests','Not run in this preview'],['Hosting connection','Configure provider'],['Deployment','Not deployed']];
export default function BravertonWorkspacePreview(){
 const [done,setDone]=useState<string[]>([checklist[0]]);
 return <div className="mt-12 overflow-hidden rounded-2xl border border-white/10 bg-[#080a0d] shadow-2xl shadow-black/40">
  <div className="flex items-center justify-between border-b border-white/10 px-5 py-4"><div className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-zinc-600"/><span className="h-2 w-2 rounded-full bg-zinc-600"/><span className="h-2 w-2 rounded-full bg-zinc-600"/><span className="ml-3 text-xs text-zinc-400">Project / Architecture</span></div><span className="rounded-full border border-cyan-300/20 px-3 py-1 text-[10px] font-medium text-cyan-200">INTERACTIVE PREVIEW</span></div>
  <div className="grid md:grid-cols-[1.1fr_.9fr]">
   <div className="border-b border-white/10 p-6 md:border-b-0 md:border-r"><div className="flex items-center gap-2 text-sm font-semibold"><Layers3 size={16} className="text-cyan-300"/> System architecture</div>
    <div className="mt-6 grid grid-cols-3 gap-3 text-center text-xs"><div className="rounded-xl border border-white/10 bg-white/[.03] p-4"><Code2 className="mx-auto mb-2 text-zinc-300" size={18}/>Application</div><div className="rounded-xl border border-cyan-300/30 bg-cyan-300/[.06] p-4"><Workflow className="mx-auto mb-2 text-cyan-200" size={18}/>API layer</div><div className="rounded-xl border border-white/10 bg-white/[.03] p-4"><Layers3 className="mx-auto mb-2 text-zinc-300" size={18}/>Database</div></div>
    <div className="mt-4 flex items-center justify-center gap-3 text-[10px] text-zinc-500"><span>Web client</span><ArrowRight size={12}/><span>Authenticated API</span><ArrowRight size={12}/><span>Persistent data</span></div>
    <div className="mt-7 rounded-xl border border-white/10 bg-black/30 p-4"><div className="flex items-center justify-between gap-2"><p className="text-[10px] uppercase tracking-wider text-zinc-500">Implementation checklist</p><span className="text-[10px] text-zinc-500">{`${done.length}/${checklist.length}`}</span></div>{checklist.map(item=><button type="button" key={item} aria-pressed={done.includes(item)} onClick={()=>setDone(current=>current.includes(item)?current.filter(value=>value!==item):[...current,item])} className="mt-3 flex w-full items-center gap-2 text-left text-xs text-zinc-300"><CheckCircle2 size={14} className={done.includes(item)?'text-emerald-300':'text-zinc-600'}/><span>{item}</span><span className="ml-auto text-[10px] text-zinc-600">{done.includes(item)?'Complete':'Mark complete'}</span></button>)}</div>
   </div>
   <div className="p-6"><div className="flex items-center gap-2 text-sm font-semibold"><ShieldCheck size={16} className="text-cyan-300"/> Delivery checks</div>{checks.map(([label,value])=><div key={label} className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[.025] p-4"><span className="text-xs text-zinc-400">{label}</span><span className="text-right text-[11px] text-zinc-300">{value}</span></div>)}<p className="mt-5 text-[11px] leading-5 text-zinc-500">Illustrative states only. This preview does not run tests or deploy software. Real checks and deployment status come from connected project records.</p></div>
  </div>
 </div>;
}
