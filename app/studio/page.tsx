import { redirect } from 'next/navigation';

export default function StudioPage() {
  redirect('/app?intent=media');
}
