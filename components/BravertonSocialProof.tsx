"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, ExternalLink, Star } from "lucide-react";
import { big12Projects } from "@/data/site";

export function BravertonSocialProof() {
  const [registeredUsers, setRegisteredUsers] = useState<number | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/public/metrics", { cache: "no-store", signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error("Metrics unavailable");
        return response.json();
      })
      .then(data => {
        if (Number.isSafeInteger(data.registeredUsers) && data.registeredUsers >= 0) {
          setRegisteredUsers(data.registeredUsers);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setRegisteredUsers(null);
      });
    return () => controller.abort();
  }, []);

  return (
    <>
      <section aria-label="Braverton at a glance" className="border-y border-white/10 bg-[#0b1222] px-5 py-12 sm:px-8 lg:px-12">
        <div className="mx-auto grid max-w-[1200px] gap-6 sm:grid-cols-3">
          <div className="rounded-2xl border border-white/10 bg-white/[.035] p-6">
            <p className="text-xs font-semibold uppercase tracking-[.16em] text-slate-400">Trustpilot</p>
            <div className="mt-3 flex items-center gap-2 text-amber-300" aria-label="4.5 out of 5 stars">
              <strong className="text-4xl font-bold tracking-tight text-white">4.5<span className="text-lg text-slate-400">/5</span></strong>
              <span className="flex gap-0.5" aria-hidden="true">{Array.from({ length: 5 }, (_, i) => <Star key={i} size={17} fill="currentColor" />)}</span>
            </div>
            <p className="mt-2 text-xs text-slate-400">Trustpilot rating</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[.035] p-6">
            <p className="text-xs font-semibold uppercase tracking-[.16em] text-slate-400">Registered users</p>
            <p className="mt-3 text-4xl font-bold tracking-tight text-white tabular-nums">{registeredUsers === null ? "—" : registeredUsers.toLocaleString()}</p>
            <p className="mt-2 text-xs text-slate-400">Registered Braverton accounts</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[.035] p-6">
            <p className="text-xs font-semibold uppercase tracking-[.16em] text-slate-400">Made with Bram</p>
            <p className="mt-3 text-4xl font-bold tracking-tight text-white tabular-nums">12</p>
            <p className="mt-2 text-xs text-slate-400">Websites created with Bram and Claude</p>
          </div>
        </div>
      </section>

      <section aria-labelledby="braverton-projects-heading" className="bg-[#080b18] px-5 py-20 sm:px-8 lg:px-12">
        <div className="mx-auto max-w-[1200px]">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[.22em] text-cyan-200">Made with Braverton</p>
              <h2 id="braverton-projects-heading" className="mt-3 text-3xl font-semibold tracking-tight text-white sm:text-4xl">12 websites. Built from ideas into real projects.</h2>
              <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-400">A selection of websites created with Bram and Claude, showing the range of work you can bring to life with Braverton.</p>
            </div>
            <Link href="/wall-of-love" className="inline-flex w-fit items-center gap-2 text-sm font-semibold text-cyan-200 hover:text-white">Read customer experiences <ArrowUpRight size={15} /></Link>
          </div>
          <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {big12Projects.map(project => (
              <article key={project.id} className="overflow-hidden rounded-2xl border border-white/10 bg-white/[.035]">
                <div className="aspect-[16/9] overflow-hidden bg-white/5">
                  <img src={project.image} alt="" loading="lazy" className="h-full w-full object-cover transition duration-500 hover:scale-[1.03]" />
                </div>
                <div className="p-5">
                  <p className="text-[10px] font-semibold uppercase tracking-[.16em] text-cyan-200">{project.type}</p>
                  <h3 className="mt-2 text-lg font-semibold text-white">{project.name}</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-400">{project.description}</p>
                  {project.url ? <a href={project.url} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-2 text-xs font-semibold text-cyan-200 hover:text-white">View website <ExternalLink size={13} /></a> : <p className="mt-4 text-xs text-slate-500">Website showcase</p>}
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
