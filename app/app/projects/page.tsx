import { redirect } from 'next/navigation';

export default function WorkspaceProjectsPage() {
  redirect('/app?intent=projects');
}
