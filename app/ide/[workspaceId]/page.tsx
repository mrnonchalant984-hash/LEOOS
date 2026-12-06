import { redirect } from 'next/navigation';

type WorkspaceIdePageProps = {
  params: Promise<{ workspaceId: string }>;
  searchParams: Promise<{ session_id?: string }>;
};

export default async function WorkspaceIdePage({ params, searchParams }: WorkspaceIdePageProps) {
  const [{ workspaceId }, query] = await Promise.all([params, searchParams]);
  const target = new URLSearchParams({ project_id: workspaceId, intent: 'ide' });
  if (query.session_id) target.set('session_id', query.session_id);
  redirect('/app?' + target.toString());
}
