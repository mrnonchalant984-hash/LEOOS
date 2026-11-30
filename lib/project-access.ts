import 'server-only';

import { adminSupabase, isPlatformOwner } from '@/lib/auth';
import { requireWorkspaceAccess } from '@/lib/workspace-access';

export type ProjectAccess = {
  id: string;
  project_name: string;
  user_id: string;
  organization_id: string | null;
  role: 'OWNER' | 'ADMIN' | 'DEVELOPER' | 'VIEWER' | 'PLATFORM_OWNER';
};

export async function getProjectAccess(
  userId: string,
  profile: { role?: string | null; email?: string | null } | null,
  projectId: string,
  mode: 'read' | 'write' = 'read',
): Promise<ProjectAccess | null> {
  if (!/^[0-9a-f-]{36}$/i.test(projectId)) return null;
  if (isPlatformOwner(profile)) {
    const { data } = await adminSupabase().from('projects')
      .select('id,project_name,user_id,organization_id').eq('id', projectId).maybeSingle();
    return data ? { ...data, role: 'PLATFORM_OWNER' } : null;
  }
  try {
    return await requireWorkspaceAccess(userId, projectId, mode === 'write') as ProjectAccess;
  } catch {
    return null;
  }
}
