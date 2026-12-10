const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isVerifiedWorkspacePersistence(toolName: string, rawResult: string): boolean {
  if (!['save_project_files', 'write_workspace_source_file'].includes(toolName)) return false;
  let result: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(rawResult);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false;
    result = parsed as Record<string, unknown>;
  } catch {
    return false;
  }

  if (result.persisted !== true || result.readback_verified !== true) return false;

  if (toolName === 'save_project_files') {
    const projectId = typeof result.projectId === 'string' ? result.projectId : result.project_id;
    return result.success === true
      && typeof projectId === 'string'
      && UUID_PATTERN.test(projectId)
      && Number.isInteger(result.files_saved)
      && Number(result.files_saved) > 0
      && Array.isArray(result.verified_files)
      && result.verified_files.length > 0;
  }

  return typeof result.verified_path === 'string'
    && result.verified_path.length > 0
    && Number.isInteger(result.revision)
    && Number(result.revision) >= 0;
}
