import { redirect } from 'next/navigation';

export default function WorkflowsPage() {
  redirect('/app?intent=automation');
}
