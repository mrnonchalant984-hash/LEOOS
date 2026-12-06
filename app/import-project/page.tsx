import { redirect } from 'next/navigation';

export default function ImportProjectPage() {
  redirect('/app?intent=import');
}
