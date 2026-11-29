import { NextRequest, NextResponse } from 'next/server';
import { requireOwner } from '@/lib/auth';
import { defs } from '@/lib/agents/registry';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const owner = await requireOwner(req);
  if (!owner) return NextResponse.json({ error: 'Owner authorization required.' }, { status: 403 });
  const engineers = defs.map(agent => ({
    id: agent.id,
    name: agent.name,
    description: agent.description,
    category: agent.category,
    requiresApproval: agent.requiresApproval,
    permissionLevels: agent.permissionLevels,
    declaredCapabilities: agent.allowedTools,
    connectivity: 'not_verified' as const,
    verificationNote: 'Registry declarations are not proof of a live provider, repository, database or runtime connection. A safe integration probe is still required.',
  }));
  return NextResponse.json({
    totalRegistered: engineers.length,
    verifiedConnected: 0,
    notYetVerified: engineers.length,
    engineers,
  }, { headers: { 'Cache-Control': 'no-store' } });
}
