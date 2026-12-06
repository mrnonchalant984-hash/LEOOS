import { redirect } from 'next/navigation';

export default function IdeGuidePage() {
  redirect('/app?intent=ide');
}
