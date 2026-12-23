'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';

type Lead = { id:string; request_id:string; organization_name:string; stage:string; estimated_value:number|null; currency:string; probability:number; expected_close_date:string|null; owner_user_id:string|null; notes:string|null; created_at:string; updated_at:string; closed_at:string|null; enquiry:{category:string;subject:string;message:string;status:string;created_at:string}|null };
const stages = ['new','qualified','proposal','negotiation','won','lost'];
export default function CompanyCrmPage() {
  const [leads,setLeads]=useState<Lead[]>([]);
  const [drafts,setDrafts]=useState<Record<string,{stage:string;value:string;currency:string;probability:string;closeDate:string;notes:string}>>({});
  const [busy,setBusy]=useState('');
  const [message,setMessage]=useState('');
  const [filter,setFilter]=useState('open');
  async function load() {
    const response=await fetch('/api/company/crm',{cache:'no-store'}); const body=await response.json();
    if(!response.ok) throw new Error(body.error || 'CRM pipeline could not be loaded.');
    setLeads(body.leads || []);
    setDrafts(Object.fromEntries((body.leads || []).map((lead:Lead)=>[lead.id,{stage:lead.stage,value:String(lead.estimated_value ?? ''),currency:lead.currency,probability:String(lead.probability),closeDate:lead.expected_close_date || '',notes:lead.notes || ''}])));
  }
  useEffect(()=>{let active=true;fetch('/api/company/crm',{cache:'no-store'}).then(async response=>{const body=await response.json();if(!response.ok)throw new Error(body.error||'CRM pipeline could not be loaded.');if(active){const rows=body.leads||[];setLeads(rows);setDrafts(Object.fromEntries(rows.map((lead:Lead)=>[lead.id,{stage:lead.stage,value:String(lead.estimated_value??''),currency:lead.currency,probability:String(lead.probability),closeDate:lead.expected_close_date||'',notes:lead.notes||''}])));}}).catch(error=>{if(active)setMessage(error instanceof Error?error.message:'CRM pipeline could not be loaded.');});return()=>{active=false;};},[]);
  const visible=useMemo(()=>leads.filter(lead=>filter==='all'||(filter==='open'&&!['won','lost'].includes(lead.stage))||(filter===lead.stage)),[leads,filter]);
  function update(id:string,key:keyof typeof drafts[string],value:string) { setDrafts(current=>({...current,[id]:{...current[id],[key]:value}})); }
  async function save(lead:Lead) {
    const draft=drafts[lead.id]; if(!draft)return;
    setBusy(lead.id);setMessage('');
    try {
      const response=await fetch('/api/company/crm',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:lead.id,stage:draft.stage,estimated_value:draft.value===''?0:Number(draft.value),currency:draft.currency,probability:Number(draft.probability),expected_close_date:draft.closeDate||null,notes:draft.notes})});
      const body=await response.json();if(!response.ok)throw new Error(body.error||'Lead could not be updated.');
      setMessage('Lead updated.');await load();
    }catch(error){setMessage(error instanceof Error?error.message:'Lead could not be updated.');}
    finally{setBusy('');}
  }
  return <main className="min-h-screen bg-[var(--bg)] px-5 py-12 text-white sm:px-8"><section className="mx-auto max-w-7xl"><Link href="/company/reviews" className="text-xs text-cyan-200">← Company operations</Link><p className="mt-8 text-xs font-bold uppercase tracking-[.2em] text-cyan-200">Business operations</p><h1 className="mt-3 text-3xl font-semibold">Sales and enterprise pipeline</h1><p className="mt-3 max-w-3xl text-sm leading-7 text-slate-400">Track sales and enterprise enquiries from first contact through qualification, proposal, negotiation and outcome. Values are entered in the selected currency.</p>
    <div className="mt-6 grid gap-3 sm:grid-cols-3"><div className="rounded-xl border border-white/10 p-4"><p className="text-xs text-slate-500">Open opportunities</p><p className="mt-2 text-2xl font-semibold">{leads.filter(lead=>!['won','lost'].includes(lead.stage)).length}</p></div><div className="rounded-xl border border-white/10 p-4"><p className="text-xs text-slate-500">Pipeline value (mixed currencies)</p><p className="mt-2 text-2xl font-semibold">Not aggregated</p><p className="mt-1 text-[10px] text-slate-500">Use individual lead currencies below.</p></div><div className="rounded-xl border border-white/10 p-4"><p className="text-xs text-slate-500">Won opportunities</p><p className="mt-2 text-2xl font-semibold">{leads.filter(lead=>lead.stage==='won').length}</p></div></div>
    <div className="mt-7 flex flex-wrap gap-2">{['open','all',...stages].map(item=><button key={item} type="button" onClick={()=>setFilter(item)} className={filter===item?'rounded-lg bg-cyan-200 px-3 py-2 text-xs font-bold text-slate-950':'rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300'}>{item.replaceAll('_',' ')}</button>)}</div>
    {message&&<p role="status" className="mt-4 rounded-xl border border-white/10 p-3 text-sm text-slate-300">{message}</p>}
    <div className="mt-6 space-y-4">{visible.map(lead=><article key={lead.id} className="rounded-2xl border border-white/10 bg-white/[.035] p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-[10px] uppercase tracking-[.16em] text-cyan-200">{lead.enquiry?.category || 'Business lead'} · {lead.stage}</p><h2 className="mt-2 text-lg font-semibold">{lead.organization_name}</h2><p className="mt-1 text-xs text-slate-500">{lead.enquiry?.subject || 'No enquiry subject'}</p></div><span className="text-xs text-slate-500">Created {new Date(lead.created_at).toLocaleDateString()}</span></div>{lead.enquiry?.message&&<p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-slate-400">{lead.enquiry.message}</p>}
      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><label className="text-xs text-slate-300">Pipeline stage<select value={drafts[lead.id]?.stage||lead.stage} onChange={event=>update(lead.id,'stage',event.target.value)} className="mt-2 w-full rounded-lg border border-white/10 bg-slate-950 p-2.5 text-sm">{stages.map(stage=><option key={stage} value={stage}>{stage}</option>)}</select></label><label className="text-xs text-slate-300">Estimated value<input type="number" min="0" step="0.01" value={drafts[lead.id]?.value??''} onChange={event=>update(lead.id,'value',event.target.value)} className="mt-2 w-full rounded-lg border border-white/10 bg-black/20 p-2.5 text-sm"/></label><label className="text-xs text-slate-300">Currency<input maxLength={3} value={drafts[lead.id]?.currency||'NGN'} onChange={event=>update(lead.id,'currency',event.target.value.toUpperCase())} className="mt-2 w-full rounded-lg border border-white/10 bg-black/20 p-2.5 text-sm"/></label><label className="text-xs text-slate-300">Probability (%)<input type="number" min="0" max="100" value={drafts[lead.id]?.probability||'0'} onChange={event=>update(lead.id,'probability',event.target.value)} className="mt-2 w-full rounded-lg border border-white/10 bg-black/20 p-2.5 text-sm"/></label></div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2"><label className="text-xs text-slate-300">Expected close date<input type="date" value={drafts[lead.id]?.closeDate||''} onChange={event=>update(lead.id,'closeDate',event.target.value)} className="mt-2 w-full rounded-lg border border-white/10 bg-black/20 p-2.5 text-sm"/></label><label className="text-xs text-slate-300">Internal notes<textarea maxLength={5000} value={drafts[lead.id]?.notes||''} onChange={event=>update(lead.id,'notes',event.target.value)} className="mt-2 min-h-12 w-full rounded-lg border border-white/10 bg-black/20 p-2.5 text-sm"/></label></div>
      <button type="button" disabled={busy===lead.id} onClick={()=>void save(lead)} className="mt-4 rounded-lg bg-cyan-200 px-4 py-2.5 text-xs font-bold text-slate-950 disabled:opacity-50">{busy===lead.id?'Saving…':'Save lead'}</button>
    </article>)}</div>
    {visible.length===0&&<p className="mt-6 rounded-xl border border-dashed border-white/10 p-6 text-sm text-slate-500">No leads in this view.</p>}
  </section></main>;
}
