import { redirect } from 'next/navigation';

export default function EngineeringWorkspacePage() {
  redirect('/app?intent=engineering');
}
