import { redirect } from 'next/navigation';

type SetupPageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function Setup({ searchParams }: SetupPageProps) {
  const params = await searchParams;
  const target = new URLSearchParams({ intent: 'create-project' });
  for (const key of ['project_type', 'template']) {
    const value = params[key];
    if (typeof value === 'string' && value) target.set(key, value);
  }
  redirect('/app?' + target.toString());
}
