import Link from 'next/link';
import { createPublicMetadata } from '@/lib/seo';
import { getUserAccess, adminSupabase } from '@/lib/auth';
import ProjectFilter from '@/components/ProjectFilter';
import { projects as demoProjects } from '@/data/site';

export const metadata = createPublicMetadata({
  title: 'Projects built with Braverton',
  description: 'Explore project previews built with Braverton. Live links are shown only when a real deployed URL is configured.',
  path: '/projects',
  type: 'website',
});

type ProjectRow = { id: string; project_name: string; type: string | null; status: string | null; created_at: string };

export default async function Projects() {
  const access = await getUserAccess();
  if (access) {
    const { data, error } = await adminSupabase()
      .from('projects')
      .select('id,project_name,type,status,created_at')
      .eq('user_id', access.user.id)
      .order('created_at', { ascending: false })
      .limit(100);
    const ownedProjects = (data || []) as ProjectRow[];

    return <main className="mx-auto min-h-[70vh] max-w-7xl px-5 py-16 text-zinc-950 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><p className="text-xs font-bold uppercase tracking-[.18em] text-zinc-500">YOUR WORKSPACE</p><h1 className="mt-3 text-4xl font-black">Your projects</h1><p className="mt-3 text-sm text-zinc-600">Projects saved to your Braverton account.</p></div>
        <Link href="/app?intent=create" className="inline-flex rounded-xl bg-zinc-950 px-5 py-3 text-sm font-bold text-white">Create a project</Link>
      </div>
      {error ? <div role="alert" className="mt-8 rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">Your projects could not be loaded. Refresh the page to try again.</div>
        : ownedProjects.length === 0 ? <div className="mt-10 rounded-3xl border border-zinc-200 bg-white p-9 text-center"><h2 className="text-2xl font-bold">No projects yet</h2><p className="mx-auto mt-3 max-w-lg text-sm leading-7 text-zinc-600">Start with an idea and Bram can help you plan and create your first project. Your saved work will appear here.</p><Link href="/app?intent=create" className="mt-6 inline-flex rounded-xl bg-zinc-950 px-5 py-3 text-sm font-bold text-white">Create your first project</Link></div>
        : <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{ownedProjects.map(project => <article key={project.id} className="rounded-2xl border border-zinc-200 bg-white p-5"><p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">{project.type?.replaceAll('_',' ') || 'Project'}</p><h2 className="mt-2 text-lg font-bold">{project.project_name}</h2><p className="mt-2 text-xs text-zinc-500">Status: {project.status || 'draft'}</p><p className="mt-1 text-xs text-zinc-500">Created {new Date(project.created_at).toLocaleDateString()}</p><Link href={`/app?projectId=${encodeURIComponent(project.id)}`} className="mt-5 inline-flex text-sm font-semibold text-zinc-900 underline underline-offset-4">Open in Bram</Link></article>)}</div>}
    </main>;
  }

  return <main><section className="section-grid border-b border-black/10"><div className="mx-auto max-w-7xl px-5 py-20 lg:px-8 lg:py-28"><p className="text-sm font-bold uppercase tracking-[.18em] text-[#D4AF37]">BRAVERTON DEMO WORK</p><h1 className="mt-3 font-[var(--font-poppins)] text-5xl font-bold tracking-tight sm:text-6xl">Projects built with Braverton</h1><p className="mt-5 max-w-2xl text-lg leading-8 text-black/60">Explore demo work created with Braverton. Live project links appear only when their real deployed URLs are configured; other entries are clearly marked as demos or awaiting a live URL.</p></div></section><section className="mx-auto max-w-7xl px-5 py-16 lg:px-8"><ProjectFilter projects={demoProjects}/></section></main>;
}
