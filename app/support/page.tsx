"use client";

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { BookOpen, LifeBuoy, MessageSquare, Send, Plus, RefreshCw } from 'lucide-react';
import { LEOAppShell, Panel } from '@/components/LEOAppShell';
import { supabase } from '@/lib/supabase';

type Ticket = { id:string; ticket_reference?:string|null; subject:string; status:string; category:string; priority:string; created_at:string; refundReview?:{requested_amount:number;currency:string;status:string;decision_note?:string|null}|null };
type Message = { id:string; author_role:string; body:string; created_at:string };
type SupportAttachment = { id:string; ticket_id:string; file_name:string; content_type:string; size_bytes:number; created_at:string };
type SupportNotification = { id:string; ticket_id:string; notification_type:string; read_at:string|null; created_at:string; ticket:{ticket_reference:string;subject:string;status:string} };

export default function SupportPage() {
  const [tickets,setTickets]=useState<Ticket[]>([]);
  const [notifications,setNotifications]=useState<SupportNotification[]>([]);
  const [selected,setSelected]=useState<string>('');
  const [messages,setMessages]=useState<Message[]>([]);
  const [subject,setSubject]=useState('');
  const [category,setCategory]=useState('general');
  const [refundAmount,setRefundAmount]=useState('');
  const [refundCurrency,setRefundCurrency]=useState('NGN');
  const [refundReason,setRefundReason]=useState('');
  const [paymentReference,setPaymentReference]=useState('');
  const [attachments,setAttachments]=useState<SupportAttachment[]>([]);
  const [attachmentFile,setAttachmentFile]=useState<File|null>(null);
  const [uploading,setUploading]=useState(false);
  const [message,setMessage]=useState('');
  const [reply,setReply]=useState('');
  const [loading,setLoading]=useState(true);
  const [authChecked,setAuthChecked]=useState(false);
  const [authenticated,setAuthenticated]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');

  const loadNotifications=useCallback(async()=>{try{const r=await fetch('/api/support/notifications',{cache:'no-store'});const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not load notifications.');setNotifications(d.notifications||[]);}catch(e){setError(e instanceof Error?e.message:'Could not load notifications.');}},[]);
  const loadTickets=useCallback(async()=>{
    setLoading(true);setError('');
    try { const r=await fetch('/api/support/tickets',{cache:'no-store'});const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not load tickets.');setTickets(d.tickets||[]); }
    catch(e){setError(e instanceof Error?e.message:'Could not load tickets.');}
    finally{setLoading(false);}
  },[]);
  const loadAttachments=useCallback(async(id:string)=>{if(!id){setAttachments([]);return;}try{const r=await fetch('/api/support/attachments?ticketId='+encodeURIComponent(id),{cache:'no-store'});const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not load attachments.');setAttachments(d.attachments||[]);}catch(e){setError(e instanceof Error?e.message:'Could not load attachments.');}},[]);
  const loadMessages=useCallback(async(id:string)=>{
    if(!id){setMessages([]);return;}
    try{const r=await fetch('/api/support/messages?ticketId='+encodeURIComponent(id),{cache:'no-store'});const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not load conversation.');setMessages(d.messages||[]);}
    catch(e){setError(e instanceof Error?e.message:'Could not load conversation.');}
  },[]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(()=>{
    let active=true;
    (async()=>{
      const sessionResult=await supabase?.auth.getSession();
      if(!active)return;
      if(!sessionResult?.data.session){setAuthenticated(false);setAuthChecked(true);setLoading(false);return;}
      setAuthenticated(true);setAuthChecked(true);
      await Promise.all([loadTickets(),loadNotifications()]);
    })().catch(()=>{if(active){setAuthChecked(true);setLoading(false);setError('Support could not be loaded. Please refresh.');}});
    return()=>{active=false;};
  },[loadTickets,loadNotifications]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(()=>{void loadMessages(selected);void loadAttachments(selected);},[selected,loadMessages,loadAttachments]);

  async function createTicket(e:React.FormEvent){
    e.preventDefault();setError('');setNotice('');
    try{const r=await fetch('/api/support/tickets',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({subject,message,category,...(category==='refund'?{refundAmount:Number(refundAmount),refundCurrency,refundReason,paymentReference}: {})})});const d=await r.json();if(!r.ok)throw new Error(d.error||'Ticket could not be created.');setSubject('');setMessage('');setRefundAmount('');setRefundReason('');setPaymentReference('');setNotice(d.notification?.confirmed?'Ticket created and email notification confirmed.':'Ticket saved. Email notification status: '+(d.notification?.status||'not confirmed')+'.');await loadTickets();if(d.ticket?.id)setSelected(d.ticket.id);}
    catch(e){setError(e instanceof Error?e.message:'Ticket could not be created.');}
  }
  async function markNotificationsRead(ids?:string[]){try{const r=await fetch('/api/support/notifications',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(ids?{ids}:{})});const d=await r.json();if(!r.ok)throw new Error(d.error||'Could not update notifications.');await loadNotifications();}catch(e){setError(e instanceof Error?e.message:'Could not update notifications.');}}
  async function uploadAttachment(e:React.FormEvent){e.preventDefault();if(!selected||!attachmentFile||!supabase)return;setUploading(true);setError('');try{const init=await fetch('/api/support/attachments',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'create_upload',ticketId:selected,fileName:attachmentFile.name,contentType:attachmentFile.type,sizeBytes:attachmentFile.size})});const uploadData=await init.json();if(!init.ok)throw new Error(uploadData.error||'Could not prepare secure upload.');const uploaded=await supabase.storage.from('support-attachments').uploadToSignedUrl(uploadData.path,uploadData.token,attachmentFile,{contentType:attachmentFile.type});if(uploaded.error)throw new Error(uploaded.error.message||'File upload failed.');const complete=await fetch('/api/support/attachments',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'complete',ticketId:selected,path:uploadData.path,contentType:attachmentFile.type})});const saved=await complete.json();if(!complete.ok)throw new Error(saved.error||'Attachment could not be verified.');setAttachmentFile(null);await loadAttachments(selected);setNotice('Attachment saved securely to this support ticket.');}catch(e){setError(e instanceof Error?e.message:'Attachment upload failed.');}finally{setUploading(false);}}
  async function sendReply(e:React.FormEvent){
    e.preventDefault();if(!selected||!reply.trim())return;setError('');
    try{const r=await fetch('/api/support/messages',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ticketId:selected,message:reply})});const d=await r.json();if(!r.ok)throw new Error(d.error||'Reply could not be saved.');setReply('');await loadMessages(selected);setNotice('Reply saved in Braverton. It was not emailed.');}
    catch(e){setError(e instanceof Error?e.message:'Reply could not be saved.');}
  }

  if(authChecked&&!authenticated)return <LEOAppShell title="Support" subtitle="Create support tickets and follow the conversation through resolution."><Panel className="mx-auto mt-8 max-w-xl text-center"><h2 className="text-xl font-semibold">Sign in to view support</h2><p className="mt-2 text-sm text-zinc-400">Your tickets, replies and refund reviews are private to your account.</p><Link href="/auth?next=%2Fsupport" className="primary-button mt-5 inline-flex">Sign in to continue</Link></Panel></LEOAppShell>;

  return <LEOAppShell title="Support" subtitle="Create support tickets and follow the conversation through resolution.">
    <div className="page-hero"><span className="mini-label">BRAVERTON SUPPORT</span><h2>We track the issue until it is resolved.</h2><p>Submit a reproducible report, follow administrator responses and continue the conversation from your account.</p><div className="hero-actions"><Link href="/docs" className="secondary-button"><BookOpen size={13}/> Documentation</Link><Link href="/app" className="secondary-button"><MessageSquare size={13}/> Ask Bram</Link></div></div>
    {error&&<p role="alert" className="text-sm text-red-500">{error}</p>}{notice&&<p role="status" className="text-sm text-emerald-600">{notice}</p>}
    {notifications.length>0&&<Panel><div className="flex items-center justify-between gap-3"><h3 className="font-bold">Support updates</h3><button onClick={()=>void markNotificationsRead()} className="secondary-button text-xs">Mark all read</button></div><div className="mt-3 space-y-2">{notifications.map(n=><button key={n.id} onClick={()=>{setSelected(n.ticket_id);if(!n.read_at)void markNotificationsRead([n.id]);}} className={'w-full rounded-lg border p-3 text-left '+(n.read_at?'border-[var(--border)] opacity-70':'border-blue-500/50 bg-blue-500/5')}><span className="block text-sm font-semibold">{n.ticket.subject}</span><span className="mt-1 block text-xs text-zinc-500">{n.notification_type.replaceAll('_',' ')} · {n.ticket.ticket_reference} · {new Date(n.created_at).toLocaleString()}</span></button>)}</div></Panel>}
    <div className="two-grid">
      <Panel><div className="flex items-center justify-between"><h3 className="font-bold">Your tickets</h3><button onClick={()=>void loadTickets()} className="secondary-button"><RefreshCw size={13}/> Refresh</button></div>
        {loading?<p className="mt-4 text-sm text-zinc-500">Loading tickets…</p>:tickets.length===0?<p className="mt-4 text-sm text-zinc-500">No support tickets yet.</p>:<div className="mt-3 space-y-2">{tickets.map(t=><button key={t.id} onClick={()=>setSelected(t.id)} className={'w-full rounded-xl border p-3 text-left '+(selected===t.id?'border-blue-500 bg-blue-500/5':'border-[var(--border)]')}><span className="flex justify-between gap-2 text-sm font-semibold"><span>{t.subject}</span><span className="text-xs uppercase text-zinc-500">{t.status}</span></span><span className="mt-1 block text-xs text-zinc-500">{t.ticket_reference||t.id} · {t.category} · {new Date(t.created_at).toLocaleDateString()}</span>{t.refundReview&&<span className="mt-1 block text-xs text-amber-500">Refund review: {t.refundReview.status.replaceAll('_',' ')} · {t.refundReview.currency} {Number(t.refundReview.requested_amount).toLocaleString()}</span>}</button>)}</div>}
      </Panel>
      <Panel><h3 className="font-bold">Open a support ticket</h3><form onSubmit={createTicket} className="mt-3 space-y-3"><label className="block text-xs">Subject<input required minLength={3} maxLength={160} value={subject} onChange={e=>setSubject(e.target.value)} className="mt-1 w-full rounded-lg border border-[var(--border)] bg-transparent p-3 text-sm"/></label><label className="block text-xs">Category<select value={category} onChange={e=>setCategory(e.target.value)} className="mt-1 w-full rounded-lg border border-[var(--border)] bg-transparent p-3 text-sm"><option value="general">General</option><option value="bug">Bug / technical issue</option><option value="account">Account</option><option value="billing">Billing / payment</option><option value="refund">Refund review</option><option value="feature_request">Feature request</option><option value="security">Security</option></select></label>{category==='refund'&&<><label className="block text-xs">Requested refund amount<input required type="number" min="0.01" step="0.01" value={refundAmount} onChange={e=>setRefundAmount(e.target.value)} className="mt-1 w-full rounded-lg border border-[var(--border)] bg-transparent p-3 text-sm"/></label><label className="block text-xs">Currency<select value={refundCurrency} onChange={e=>setRefundCurrency(e.target.value)} className="mt-1 w-full rounded-lg border border-[var(--border)] bg-transparent p-3 text-sm">{['NGN','USD','EUR','GBP'].map(v=><option key={v}>{v}</option>)}</select></label><label className="block text-xs">Payment reference (optional)<input value={paymentReference} onChange={e=>setPaymentReference(e.target.value)} maxLength={160} className="mt-1 w-full rounded-lg border border-[var(--border)] bg-transparent p-3 text-sm"/></label><label className="block text-xs">Why are you requesting a refund?<textarea required minLength={10} maxLength={3000} value={refundReason} onChange={e=>setRefundReason(e.target.value)} rows={3} className="mt-1 w-full rounded-lg border border-[var(--border)] bg-transparent p-3 text-sm"/></label></>}<label className="block text-xs">Describe the issue<textarea required minLength={10} maxLength={10000} value={message} onChange={e=>setMessage(e.target.value)} rows={5} className="mt-1 w-full rounded-lg border border-[var(--border)] bg-transparent p-3 text-sm"/></label><button className="primary-button" type="submit"><Plus size={14}/> Submit ticket</button></form></Panel>
    </div>
    {selected&&<Panel><div className="flex items-center justify-between"><h3 className="font-bold">Conversation</h3><span className="text-xs text-zinc-500">{tickets.find(t=>t.id===selected)?.ticket_reference||selected}</span></div><div className="mt-4 space-y-3">{messages.map(m=><div key={m.id} className="rounded-xl border border-[var(--border)] p-3"><div className="mb-2 flex justify-between text-xs text-zinc-500"><strong>{m.author_role==='support_admin'?'Braverton Support':'You'}</strong><span>{new Date(m.created_at).toLocaleString()}</span></div><p className="whitespace-pre-wrap text-sm">{m.body}</p></div>)}</div><div className="mt-5 border-t border-[var(--border)] pt-4"><h4 className="text-sm font-semibold">Ticket attachments</h4><div className="mt-2 space-y-2">{attachments.map(file=><div key={file.id} className="flex items-center justify-between gap-2 text-xs"><span>{file.file_name} · {(file.size_bytes/1024).toFixed(0)} KB</span><a className="text-blue-500 underline" href={'/api/support/attachments?attachmentId='+encodeURIComponent(file.id)}>Download</a></div>)}</div><form onSubmit={uploadAttachment} className="mt-3 flex flex-wrap items-center gap-2"><input type="file" accept="image/png,image/jpeg,image/webp,application/pdf,text/plain" onChange={e=>setAttachmentFile(e.target.files?.[0]||null)} className="max-w-full text-xs"/><button disabled={!attachmentFile||uploading} className="secondary-button" type="submit">{uploading?'Uploading…':'Attach file'}</button></form><p className="mt-1 text-xs text-zinc-500">Private files only: PNG, JPEG, WEBP, PDF or plain text, maximum 8 MB each and 10 per ticket.</p></div><form onSubmit={sendReply} className="mt-4 flex flex-col gap-2"><textarea value={reply} onChange={e=>setReply(e.target.value)} rows={3} maxLength={10000} required placeholder="Write a reply…" className="w-full rounded-lg border border-[var(--border)] bg-transparent p-3 text-sm"/><button className="primary-button self-start" type="submit"><Send size={14}/> Send reply</button><p className="text-xs text-zinc-500">Replies are saved to your Braverton support conversation; they are not sent as email replies.</p></form></Panel>}
    <div className="flex items-center gap-2 text-xs text-zinc-500"><LifeBuoy size={14}/> Tickets remain saved even if an email notification cannot be delivered.</div>
  </LEOAppShell>;
}
