"use client";

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Building2, Users, ShieldCheck, UserPlus, Trash2, RefreshCw, Crown, FolderKanban } from 'lucide-react';
import { LEOAppShell, Panel } from '@/components/LEOAppShell';

type TeamRole = 'OWNER' | 'ADMIN' | 'DEVELOPER' | 'VIEWER';
type OrganizationMember = {
  user_id: string;
  role: TeamRole;
  profile?: { email?: string | null; full_name?: string | null } | null;
};
type OrganizationInvitation = { id: string; email: string; role: TeamRole; expires_at: string };
type Organization = {
  id: string;
  name: string;
  slug: string;
  owner_user_id: string;
  is_owner: boolean;
  team_active: boolean;
  seat_limit: number;
  organization_members: OrganizationMember[];
  organization_invitations?: OrganizationInvitation[];
};

const roles: TeamRole[] = ['ADMIN', 'DEVELOPER', 'VIEWER'];
const slugify = (value: string) => value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);

export default function OrganizationsPage() {
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<TeamRole>('DEVELOPER');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<TeamRole>('DEVELOPER');
  const [inviteUrl, setInviteUrl] = useState('');
  const [inviteEmailSent, setInviteEmailSent] = useState(false);
  const [roleEdits, setRoleEdits] = useState<Record<string, TeamRole>>({});
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [authChecked, setAuthChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async (preferredId?: string) => {
    try {
      const response = await fetch('/api/organizations', { cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Organizations could not be loaded.');
      const rows = Array.isArray(data.organizations) ? data.organizations as Organization[] : [];
      setOrganizations(rows);
      setSelectedId(current => {
        const desired = preferredId || current;
        return rows.some(row => row.id === desired) ? desired : rows[0]?.id || '';
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Organizations could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const authResponse = await fetch('/api/auth/me', { cache: 'no-store' });
        const auth = await authResponse.json().catch(() => ({}));
        if (!active) return;
        if (!authResponse.ok || auth.authenticated !== true) {
          setAuthenticated(false);
          setAuthChecked(true);
          setLoading(false);
          return;
        }
        setAuthenticated(true);
        setAuthChecked(true);
        const response = await fetch('/api/organizations', { cache: 'no-store' });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || 'Organizations could not be loaded.');
        const rows = Array.isArray(data.organizations) ? data.organizations as Organization[] : [];
        setOrganizations(rows);
        setSelectedId(rows[0]?.id || '');
      } catch (cause) {
        if (active) { setError(cause instanceof Error ? cause.message : 'Organizations could not be loaded.'); setAuthenticated(false); setAuthChecked(true); }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);

  const selected = useMemo(() => organizations.find(item => item.id === selectedId) || null, [organizations, selectedId]);
  const members = selected?.organization_members || [];
  const isOwner = Boolean(selected?.is_owner);
  const seatLimit = selected?.seat_limit || 5;
  const seatsUsed = Math.max(members.length + (selected?.organization_invitations?.length || 0), selected ? 1 : 0);

  async function createOrganization(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setError(''); setNotice('');
    try {
      const response = await fetch('/api/organizations', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, slug: slug || slugify(name) }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Organization could not be created.');
      setName(''); setSlug('');
      setNotice('Organization created. Add your existing Braverton teammates below.');
      await load(data.organization?.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Organization could not be created.');
    } finally { setBusy(false); }
  }

  async function addMember(event: React.FormEvent) {
    event.preventDefault();
    if (!selected) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const response = await fetch(`/api/organizations/${encodeURIComponent(selected.id)}/members`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), role }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Team member could not be added.');
      setEmail('');
      setNotice('Team membership saved.');
      await load(selected.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Team member could not be added.');
    } finally { setBusy(false); }
  }

  async function inviteMember(event: React.FormEvent) {
    event.preventDefault();
    if (!selected) return;
    setBusy(true); setError(''); setNotice(''); setInviteUrl('');
    try {
      const response = await fetch(`/api/organizations/${encodeURIComponent(selected.id)}/invitations`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: inviteEmail.trim(), role: inviteRole }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Invitation could not be created.');
      setInviteEmail('');
      setInviteUrl(data.invite_url || '');
      setInviteEmailSent(data.email_sent === true);
      setNotice(data.message || 'Invitation created.');
      await load(selected.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Invitation could not be created.');
    } finally { setBusy(false); }
  }

  async function copyInviteLink() {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setNotice('Secure invitation link copied.');
    } catch {
      setError('Copy was blocked by this browser. Select and copy the invitation link manually.');
    }
  }

  async function revokeInvitation(invitationId: string) {
    if (!selected || !window.confirm('Revoke this pending invitation and release its reserved seat?')) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const response = await fetch(`/api/organizations/${encodeURIComponent(selected.id)}/invitations?invitation_id=${encodeURIComponent(invitationId)}`, { method: 'DELETE' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Invitation could not be revoked.');
      setNotice('Invitation revoked and seat released.');
      await load(selected.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Invitation could not be revoked.');
    } finally { setBusy(false); }
  }

  async function removeMember(userId: string) {
    if (!selected || !window.confirm('Remove this member from the organization? They will lose access to its shared projects.')) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const response = await fetch(`/api/organizations/${encodeURIComponent(selected.id)}/members?user_id=${encodeURIComponent(userId)}`, { method: 'DELETE' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Member could not be removed.');
      setNotice('Member removed. Their access to shared projects has ended.');
      await load(selected.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Member could not be removed.');
    } finally { setBusy(false); }
  }

  async function saveRole(member: OrganizationMember) {
    if (!selected || !member.profile?.email) return;
    const nextRole = roleEdits[member.user_id] || member.role;
    setBusy(true); setError(''); setNotice('');
    try {
      const response = await fetch(`/api/organizations/${encodeURIComponent(selected.id)}/members`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: member.profile.email, role: nextRole }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Member role could not be updated.');
      setNotice('Member role updated.');
      await load(selected.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Member role could not be updated.');
    } finally { setBusy(false); }
  }

  if (authChecked && !authenticated) return <LEOAppShell title="Organizations" subtitle="Manage your team and shared project access."><Panel className="mx-auto mt-8 max-w-xl text-center"><h2 className="text-xl font-semibold text-white">Sign in to manage organizations</h2><p className="mt-2 text-sm text-zinc-400">Your organizations, invitations and shared projects are available after you sign in.</p><Link href="/auth?next=%2Forganizations" className="primary-button mt-5 inline-flex">Sign in to continue</Link></Panel></LEOAppShell>;

  return (
    <LEOAppShell title="Organizations" subtitle="Manage your customer team, seats, roles and shared project access.">
      <div className="page-hero">
        <span className="mini-label">TEAM COLLABORATION</span>
        <h2>Bring your team into the same project workspace.</h2>
        <p>Team plans include five seats in total, including the organization owner. Owners, admins and developers can edit shared projects; viewers have read-only access.</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link href="/pricing" className="primary-button">View Team plan · ₦49,000/month</Link>
          <Link href="/team" className="secondary-button">Understand team roles</Link>
        </div>
      </div>

      {error && <p role="alert" className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
      {notice && <p role="status" className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-300">{notice}</p>}

      <div className="mt-4 grid gap-4 lg:grid-cols-[0.85fr_1.15fr]">
        <Panel>
          <div className="flex items-center gap-2"><Building2 size={17}/><div className="panel-title">Create an organization</div></div>
          <form onSubmit={createOrganization} className="mt-4 space-y-3">
            <label className="block text-xs text-zinc-400">Organization name
              <input value={name} onChange={event => { setName(event.target.value); if (!slug) setSlug(slugify(event.target.value)); }} required maxLength={100} minLength={2} placeholder="e.g. Braverton Studio" className="mt-1 w-full rounded-xl border border-white/10 bg-transparent p-3 text-sm"/>
            </label>
            <label className="block text-xs text-zinc-400">Organization URL slug
              <input value={slug} onChange={event => setSlug(slugify(event.target.value))} required maxLength={60} placeholder="braverton-studio" className="mt-1 w-full rounded-xl border border-white/10 bg-transparent p-3 text-sm"/>
            </label>
            <button disabled={busy || !name.trim() || !slug.trim()} className="w-full rounded-xl bg-orange-400 p-3 text-sm font-bold text-black disabled:opacity-50">{busy ? 'Saving…' : 'Create organization'}</button>
            <p className="text-xs leading-5 text-zinc-500">Creating an organization requires an active Team plan. You can add existing Braverton accounts after it is created.</p>
          </form>
        </Panel>

        <Panel>
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2"><Users size={17}/><div className="panel-title">Your organizations</div></div>
            <button type="button" onClick={() => { setLoading(true); void load(); }} disabled={loading || busy} className="rounded-lg border border-white/10 p-2 text-zinc-400 disabled:opacity-50" aria-label="Refresh organizations"><RefreshCw size={14}/></button>
          </div>
          {loading ? <p className="mt-4 text-sm text-zinc-500">Loading organizations…</p> : organizations.length === 0 ? (
            <div className="mt-5 rounded-xl border border-dashed border-white/15 p-5 text-center">
              <FolderKanban size={24} className="mx-auto text-zinc-500"/>
              <p className="mt-2 text-sm font-semibold">No customer organizations yet</p>
              <p className="mt-1 text-xs leading-5 text-zinc-500">Activate the Team plan, then create an organization to share projects with your five-seat team.</p>
            </div>
          ) : (
            <div className="mt-4 space-y-2">
              {organizations.map(org => <button key={org.id} type="button" onClick={() => setSelectedId(org.id)} className={`w-full rounded-xl border p-3 text-left ${selectedId === org.id ? 'border-orange-400 bg-orange-400/5' : 'border-white/10'}`}>
                <span className="flex items-center justify-between gap-2"><strong className="text-sm">{org.name}</strong><span className="text-[10px] text-zinc-500">{org.team_active ? 'TEAM ACTIVE' : 'TEAM INACTIVE'}</span></span>
                <span className="mt-1 block text-xs text-zinc-500">/{org.slug} · {org.organization_members?.length || 0} seats occupied</span>
              </button>)}
            </div>
          )}
        </Panel>
      </div>

      {selected && <div className="mt-4 grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
        <Panel>
          <div className="flex items-center justify-between gap-3">
            <div><div className="panel-title">{selected.name} · Members</div><p className="mt-1 text-xs text-zinc-500">Five seats maximum, owner included.</p></div>
            <div className="rounded-xl border border-white/10 px-3 py-2 text-right"><strong className="text-lg">{seatsUsed}/{seatLimit || 5}</strong><p className="text-[10px] text-zinc-500">SEATS</p></div>
          </div>
          {!selected.team_active && <p className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">The organization owner does not currently have an active Team entitlement. Shared access and invitations are paused.</p>}
          <div className="mt-4 space-y-2">
            {members.map(member => <div key={member.user_id} className="rounded-xl border border-white/10 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0"><strong className="block truncate text-sm">{member.profile?.full_name || member.profile?.email || member.user_id.slice(0, 8)}</strong><span className="text-xs text-zinc-500">{member.profile?.email || member.user_id}</span></div>
                {member.role === 'OWNER' ? <span className="flex items-center gap-1 text-xs text-orange-300"><Crown size={12}/> OWNER</span> : <button type="button" onClick={() => void removeMember(member.user_id)} disabled={busy || !isOwner} className="rounded-lg p-2 text-xs text-red-300 disabled:opacity-40" aria-label="Remove member"><Trash2 size={14}/></button>}
              </div>
              {member.role !== 'OWNER' && <div className="mt-3 flex flex-wrap items-center gap-2">
                <select value={roleEdits[member.user_id] || member.role} onChange={event => setRoleEdits(current => ({ ...current, [member.user_id]: event.target.value as TeamRole }))} disabled={busy || !isOwner} className="rounded-lg border border-white/10 bg-transparent p-2 text-xs">
                  {roles.map(value => <option key={value} value={value}>{value}</option>)}
                </select>
                <button type="button" onClick={() => void saveRole(member)} disabled={busy || !isOwner || (roleEdits[member.user_id] || member.role) === member.role} className="rounded-lg border border-white/10 px-3 py-2 text-xs disabled:opacity-40">Save role</button>
              </div>}
            </div>)}
          </div>
          {isOwner && (selected.organization_invitations?.length || 0) > 0 && <div className="mt-5 border-t border-white/10 pt-4">
            <p className="text-xs font-semibold text-zinc-300">Pending invitations · seats reserved</p>
            <div className="mt-2 space-y-2">
              {selected.organization_invitations?.map(invitation => <div key={invitation.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 p-2">
                <div><strong className="text-xs">{invitation.email}</strong><p className="text-[10px] text-zinc-500">{invitation.role} · expires {new Date(invitation.expires_at).toLocaleDateString()}</p></div>
                <button type="button" onClick={() => void revokeInvitation(invitation.id)} disabled={busy} className="text-xs text-red-300 disabled:opacity-50">Revoke</button>
              </div>)}
            </div>
          </div>}
        </Panel>

        <Panel>
          <div className="flex items-center gap-2"><UserPlus size={17}/><div className="panel-title">Add a teammate</div></div>
          <form onSubmit={addMember} className="mt-4 space-y-3">
            <label className="block text-xs text-zinc-400">Existing Braverton account email
              <input type="email" required value={email} onChange={event => setEmail(event.target.value)} placeholder="teammate@example.com" className="mt-1 w-full rounded-xl border border-white/10 bg-transparent p-3 text-sm"/>
            </label>
            <label className="block text-xs text-zinc-400">Role
              <select value={role} onChange={event => setRole(event.target.value as TeamRole)} className="mt-1 w-full rounded-xl border border-white/10 bg-transparent p-3 text-sm">
                <option value="ADMIN">Admin</option><option value="DEVELOPER">Developer</option><option value="VIEWER">Viewer</option>
              </select>
            </label>
            <button disabled={busy || !selected.team_active || !isOwner || seatsUsed >= seatLimit} className="w-full rounded-xl bg-orange-400 p-3 text-sm font-bold text-black disabled:opacity-50">{busy ? 'Saving…' : 'Add teammate'}</button>
            {!isOwner && <p className="text-xs text-zinc-500">Only the organization owner can manage membership and roles.</p>}
            {seatsUsed >= seatLimit && <p className="text-xs text-amber-300">All five seats are occupied. Remove a member before adding another.</p>}
            <p className="text-xs leading-5 text-zinc-500">The account must already exist. New-account email invitations are not part of this release yet.</p>
          </form>
          <div className="mt-5 border-t border-white/10 pt-4">
            <div className="flex items-center gap-2"><UserPlus size={15}/><div className="panel-title">Invite a new account</div></div>
            <form onSubmit={inviteMember} className="mt-3 space-y-3">
              <label className="block text-xs text-zinc-400">Teammate email
                <input type="email" required value={inviteEmail} onChange={event => setInviteEmail(event.target.value)} placeholder="new.teammate@example.com" className="mt-1 w-full rounded-xl border border-white/10 bg-transparent p-3 text-sm"/>
              </label>
              <label className="block text-xs text-zinc-400">Role
                <select value={inviteRole} onChange={event => setInviteRole(event.target.value as TeamRole)} className="mt-1 w-full rounded-xl border border-white/10 bg-transparent p-3 text-sm">
                  <option value="ADMIN">Admin</option><option value="DEVELOPER">Developer</option><option value="VIEWER">Viewer</option>
                </select>
              </label>
              <button disabled={busy || !selected.team_active || !isOwner || seatsUsed >= seatLimit} className="w-full rounded-xl border border-orange-400/50 p-3 text-sm font-semibold text-orange-300 disabled:opacity-50">Create secure invitation</button>
            </form>
            {inviteUrl && <div className="mt-3 rounded-xl border border-white/10 p-3">
              <p className="text-xs font-semibold text-zinc-300">{inviteEmailSent ? 'Invitation email sent' : 'Share this invitation link'}</p>
              <p className="mt-1 break-all text-[11px] text-zinc-500">{inviteUrl}</p>
              <button type="button" onClick={() => void copyInviteLink()} className="mt-2 rounded-lg border border-white/10 px-3 py-2 text-xs">Copy invitation link</button>
            </div>}
            <p className="mt-2 text-xs leading-5 text-zinc-500">Invitations reserve one of your five seats for seven days. The recipient must sign in or register with the invited email and verify it before accepting.</p>
          </div>
          <div className="mt-5 border-t border-white/10 pt-4 text-xs leading-5 text-zinc-500">
            <div className="flex items-center gap-2 font-semibold text-zinc-300"><ShieldCheck size={14}/> Role permissions</div>
            <p className="mt-2">Owner, Admin and Developer can edit shared project source. Viewer can inspect and export but cannot modify project files.</p>
          </div>
        </Panel>
      </div>}
    </LEOAppShell>
  );
}
