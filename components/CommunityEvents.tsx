'use client';
import { useEffect, useState } from 'react';

type EventRecord = {
  id: string; title: string; description: string; starts_at: string; ends_at: string;
  location: string | null; virtual_url: string | null; capacity: number | null; registered_count: number;
};
export default function CommunityEvents() {
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [registered, setRegistered] = useState<string[]>([]);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    fetch('/api/community/events', { cache: 'no-store' }).then(async response => {
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Events are unavailable.');
      if (active) { setEvents(body.events || []); setRegistered(body.registered_event_ids || []); }
    }).catch(error => { if (active) setMessage(error instanceof Error ? error.message : 'Events are unavailable.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  async function updateRegistration(event: EventRecord) {
    setBusy(event.id); setMessage('');
    const isRegistered = registered.includes(event.id);
    try {
      const response = await fetch('/api/community/events/rsvp', {
        method: isRegistered ? 'DELETE' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event_id: event.id }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Registration could not be updated.');
      setRegistered(current => isRegistered ? current.filter(id => id !== event.id) : [...current, event.id]);
      setEvents(current => current.map(item => item.id === event.id ? { ...item, registered_count: Math.max(0, item.registered_count + (isRegistered ? -1 : 1)) } : item));
      setMessage(isRegistered ? 'Your registration has been cancelled.' : 'You are registered for this event.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Registration could not be updated.'); }
    finally { setBusy(''); }
  }
  return <section className="mt-14">
    <div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-cyan-200">Events and gatherings</p><h2 className="mt-3 text-2xl font-semibold">Meet, learn and build together</h2><p className="mt-2 text-sm text-slate-400">Workshops, community sessions and technology events published by Braverton.</p></div>
    {message && <p role="status" className="mt-4 rounded-xl border border-white/10 bg-white/[.04] p-3 text-xs text-slate-300">{message}</p>}
    {loading && <p className="mt-5 text-sm text-slate-500">Loading events…</p>}
    {!loading && events.length === 0 && <p className="mt-5 rounded-xl border border-dashed border-white/10 p-6 text-sm text-slate-500">No upcoming events have been published yet.</p>}
    <div className="mt-6 grid gap-4 md:grid-cols-2">
      {events.map(event => {
        const full = event.capacity !== null && event.registered_count >= event.capacity;
        const isRegistered = registered.includes(event.id);
        return <article key={event.id} className="rounded-2xl border border-white/10 bg-white/[.035] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-[10px] font-bold uppercase tracking-[.16em] text-cyan-200">{new Date(event.starts_at).toLocaleDateString(undefined, { dateStyle: 'medium' })}</span><span className="text-[10px] text-slate-500">{event.registered_count}{event.capacity === null ? ' registered' : ` / ${event.capacity} places`}</span></div>
          <h3 className="mt-3 text-lg font-semibold">{event.title}</h3><p className="mt-2 text-sm leading-6 text-slate-400">{event.description}</p>
          <p className="mt-4 text-xs text-slate-300">{new Date(event.starts_at).toLocaleString()} – {new Date(event.ends_at).toLocaleTimeString()}</p>
          {event.location && <p className="mt-2 text-xs text-slate-400">Venue: {event.location}</p>}
          {event.virtual_url && <a href={event.virtual_url} target="_blank" rel="noreferrer" className="mt-2 inline-block text-xs font-semibold text-cyan-200">Virtual event link ↗</a>}
          <button type="button" disabled={busy === event.id || (full && !isRegistered)} onClick={() => updateRegistration(event)} className="mt-5 rounded-lg bg-cyan-200 px-4 py-2.5 text-xs font-bold text-slate-950 disabled:opacity-50">{busy === event.id ? 'Updating…' : isRegistered ? 'Cancel registration' : full ? 'Event full' : 'Register for event'}</button>
        </article>;
      })}
    </div>
  </section>;
}
