import 'server-only';

import { adminSupabase, isPlatformOwner } from '@/lib/auth';
import { canReadOrganizationRole, canWriteOrganization, getOrganizationRole } from '@/lib/organization-access';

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
  const { data: project, error } = await adminSupabase().from('projects')
    .select('id,project_name,user_id,organization_id')
    .eq('id', projectId).maybeSingle();
  if (error || !project) return null;
  if (isPlatformOwner(profile)) return { ...project, role: 'PLATFORM_OWNER' };
  if (project.user_id === userId) return { ...project, role: 'OWNER' };
  if (!project.organization_id) return null;
  const role = await getOrganizationRole(userId, project.organization_id);
  if (!canReadOrganizationRole(role)) return null;
  if (mode === 'write' && !canWriteOrganization(role)) return null;
  return { ...project, role };
}
