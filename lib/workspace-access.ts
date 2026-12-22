import { adminSupabase } from '@/lib/auth';
import { getEffectiveUserPlan } from '@/lib/plan-access';

export class WorkspaceAccessError extends Error {
  constructor(message: string, readonly status: number) { super(message); this.name = 'WorkspaceAccessError'; }
}

export async function requireWorkspaceAccess(userId: string, projectId: string, write = false) {
  const db = adminSupabase();
  let { data: project, error } = await db.from('projects')
    .select('id,project_name,type,user_id,organization_id')
    .eq('id', projectId).maybeSingle();
  if (error) throw new WorkspaceAccessError('Project access could not be verified.', 503);
  if (!project) {
    const { data: websiteProject, error: websiteError } = await db.from('website_projects')
      .select('source_project_id').eq('id', projectId).maybeSingle();
    if (websiteError) throw new WorkspaceAccessError('Linked website workspace could not be verified.', 503);
    const sourceProjectId = typeof websiteProject?.source_project_id === 'string' ? websiteProject.source_project_id : '';
    if (!sourceProjectId) throw new WorkspaceAccessError('Project not found.', 404);
    const resolved = await db.from('projects')
      .select('id,project_name,type,user_id,organization_id')
      .eq('id', sourceProjectId).maybeSingle();
    if (resolved.error) throw new WorkspaceAccessError('Linked source project could not be verified.', 503);
    project = resolved.data;
  }
  if (!project) throw new WorkspaceAccessError('Project not found.', 404);
  if (!project.organization_id) {
    if (project.user_id === userId) return { ...project, role: 'OWNER' as const };
    throw new WorkspaceAccessError('Project not found.', 404);
  }

  const [{ data: organization, error: organizationError }, { data: membership, error: membershipError }] = await Promise.all([
    db.from('organizations').select('id,owner_user_id').eq('id', project.organization_id).maybeSingle(),
    db.from('organization_members').select('role').eq('organization_id', project.organization_id).eq('user_id', userId).maybeSingle(),
  ]);
  if (organizationError || membershipError) throw new WorkspaceAccessError('Team project permissions could not be checked.', 503);
  if (!organization) throw new WorkspaceAccessError('Project not found.', 404);
  if (organization.owner_user_id === userId) return { ...project, role: 'OWNER' as const };
  if (!membership) throw new WorkspaceAccessError('Project not found.', 404);

  const ownerPlan = await getEffectiveUserPlan(organization.owner_user_id, false, false);
  if (ownerPlan.key !== 'team') throw new WorkspaceAccessError('This shared project requires the organization owner to have an active Team plan.', 403);
  const role = String(membership.role || 'VIEWER').toUpperCase();
  const canEdit = role === 'OWNER' || role === 'ADMIN' || role === 'DEVELOPER';
  if (write && !canEdit) throw new WorkspaceAccessError('Your team role is read-only for this project.', 403);
  return { ...project, role };
}
