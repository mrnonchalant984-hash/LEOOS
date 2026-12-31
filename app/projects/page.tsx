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

    return <main className="mx-auto min-h-[70vh] max-w-7xl bg-[#0B0E14] px-5 py-16 text-white sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><p className="text-xs font-bold uppercase tracking-[.18em] text-zinc-400">YOUR WORKSPACE</p><h1 className="mt-3 text-4xl font-black text-white">Your projects</h1><p className="mt-3 text-sm text-zinc-400">Projects saved to your Braverton account.</p></div>
        <Link href="/app?intent=create" className="inline-flex rounded-xl bg-white px-5 py-3 text-sm font-bold text-zinc-950 transition hover:bg-zinc-200">Create a project</Link>
      </div>
      {error ? <div role="alert" className="mt-8 rounded-2xl border border-red-400/20 bg-red-400/10 p-6 text-sm text-red-200">Your projects could not be loaded. Refresh the page to try again.</div>
        : ownedProjects.length === 0 ? <div className="mt-10 rounded-3xl border border-white/10 bg-[#12151E] p-9 text-center"><h2 className="text-2xl font-bold text-white">No projects yet</h2><p className="mx-auto mt-3 max-w-lg text-sm leading-7 text-zinc-400">Start with an idea and Bram can help you plan and create your first project. Your saved work will appear here.</p><Link href="/app?intent=create" className="mt-6 inline-flex rounded-xl bg-white px-5 py-3 text-sm font-bold text-zinc-950">Create your first project</Link></div>
        : <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{ownedProjects.map(project => {
          const projectType = (project.type || 'project').replaceAll('_', ' ').toUpperCase();
          const isPublished = project.status?.toLowerCase() === 'published';
          return <article key={project.id} className="group flex min-h-56 flex-col rounded-2xl border border-white/10 bg-[#12151E] p-5 shadow-lg shadow-black/10 transition duration-200 hover:-translate-y-0.5 hover:border-violet-400/50 hover:bg-zinc-900/90">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-full border border-violet-300/20 bg-violet-400/10 px-2.5 py-1 text-[10px] font-bold tracking-[.12em] text-violet-200">{projectType}</span>
              <span className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold ${isPublished ? 'border-emerald-300/20 bg-emerald-400/10 text-emerald-200' : 'border-white/10 bg-white/[.05] text-zinc-300'}`}>{isPublished ? 'Published' : 'Draft'}</span>
            </div>
            <h2 className="mt-5 text-lg font-semibold text-white">{project.project_name}</h2>
            <p className="mt-2 text-xs text-zinc-400">Created {new Date(project.created_at).toLocaleDateString()}</p>
            <div className="mt-auto pt-6"><Link href={`/app?projectId=${encodeURIComponent(project.id)}`} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-bold text-zinc-950 transition hover:bg-violet-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#12151E]">Open in Bram <span aria-hidden="true">→</span></Link></div>
          </article>;
        })}</div>}
    </main>;
  }

  return <main><section className="section-grid border-b border-black/10"><div className="mx-auto max-w-7xl px-5 py-20 lg:px-8 lg:py-28"><p className="text-sm font-bold uppercase tracking-[.18em] text-[#D4AF37]">BRAVERTON DEMO WORK</p><h1 className="mt-3 font-[var(--font-poppins)] text-5xl font-bold tracking-tight sm:text-6xl">Projects built with Braverton</h1><p className="mt-5 max-w-2xl text-lg leading-8 text-black/60">Explore demo work created with Braverton. Live project links appear only when their real deployed URLs are configured; other entries are clearly marked as demos or awaiting a live URL.</p></div></section><section className="mx-auto max-w-7xl px-5 py-16 lg:px-8"><ProjectFilter projects={demoProjects}/></section></main>;
}
