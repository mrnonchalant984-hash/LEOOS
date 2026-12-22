'use client';
import { useEffect, useState } from 'react';
type Publication = { slug:string; title:string; abstract:string; authors:string[]; publication_url:string|null; artifact_url:string|null; methodology_url:string|null; published_at:string };
export default function ResearchPublicationList() {
  const [items,setItems]=useState<Publication[]>([]);
  const [message,setMessage]=useState('');
  useEffect(()=>{
    let active=true;
    fetch('/api/research/publications',{cache:'no-store'}).then(async response=>{
      const body=await response.json();
      if(!response.ok) throw new Error(body.error||'Research publications are unavailable.');
      if(active) setItems(body.publications||[]);
    }).catch(error=>{if(active)setMessage(error instanceof Error?error.message:'Research publications are unavailable.');});
    return ()=>{active=false;};
  },[]);
  return <section className="mt-12">
    <p className="text-[10px] font-bold uppercase tracking-[.2em] text-violet-200">Published work</p>
    <h2 className="mt-3 text-2xl font-semibold">Research publications</h2>
    {message&&<p className="mt-4 text-xs text-slate-500">{message}</p>}
    {items.length===0&&!message&&<p className="mt-4 rounded-xl border border-dashed border-white/10 p-6 text-sm text-slate-500">No research publications have been published yet. Work will appear here after methods and publication details are reviewed.</p>}
    <div className="mt-5 grid gap-4 md:grid-cols-2">{items.map(item=><article key={item.slug} className="rounded-2xl border border-white/10 bg-white/[.035] p-6"><h3 className="text-lg font-semibold">{item.title}</h3><p className="mt-3 text-sm leading-7 text-slate-400">{item.abstract}</p><p className="mt-4 text-xs text-slate-500">{item.authors?.join(', ')} · {new Date(item.published_at).toLocaleDateString()}</p><div className="mt-5 flex flex-wrap gap-4">{item.publication_url&&<a href={item.publication_url} target="_blank" rel="noreferrer" className="text-xs font-semibold text-violet-200">Publication ↗</a>}{item.artifact_url&&<a href={item.artifact_url} target="_blank" rel="noreferrer" className="text-xs font-semibold text-violet-200">Artifacts ↗</a>}{item.methodology_url&&<a href={item.methodology_url} target="_blank" rel="noreferrer" className="text-xs font-semibold text-violet-200">Methodology ↗</a>}</div></article>)}</div>
  </section>;
}