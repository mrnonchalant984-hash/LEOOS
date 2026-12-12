"use client";

import Link from "next/link";
import { ArrowRight, Play, Sparkles } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import DesignWorldScene from "@/components/DesignWorldScene";

const ABOUT_VIDEO = "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260823_063501_2e2c8971-de1e-473a-8611-a0c9ae7ee186.mp4";

function ResilientVideo({ src, className, preload = "metadata" }: { src: string; className?: string; preload?: "none" | "metadata" }) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const play = () => {
      video.muted = true;
      void video.play().catch(() => undefined);
    };
    let attempts = 0;
    let retry: number | undefined;
    const retryPlay = () => {
      if (attempts >= 3 || !video.paused) return;
      attempts += 1;
      play();
      if (video.paused) retry = window.setTimeout(retryPlay, 1500);
    };
    document.addEventListener("pointerdown", play, { once: true, passive: true });
    retryPlay();
    return () => {
      if (retry) window.clearTimeout(retry);
      document.removeEventListener("pointerdown", play);
    };
  }, []);

  return <video ref={ref} className={className} src={src} autoPlay muted loop playsInline preload={preload} aria-hidden="true" />;
}

export default function LeonardXEditorialHero() {
  const [prompt, setPrompt] = useState("");
  const [handoffError, setHandoffError] = useState("");
  function startBuilding(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = prompt.trim();
    setHandoffError("");
    if (value) {
      try { window.sessionStorage.setItem("braverton:initial-prompt", value); }
      catch {
        if (value.length <= 4000) { window.location.assign("/app?prompt=" + encodeURIComponent(value)); return; }
        setHandoffError("Your browser blocked temporary storage. Your brief is still here; allow site storage and try again.");
        return;
      }
    }
    window.location.assign("/app");
  }
  return (
    <>
      <section className="lx-editorial-hero" aria-labelledby="lx-hero-title">
        <DesignWorldScene />
        <div className="lx-editorial-hero-scrim" aria-hidden="true" />
        <div className="lx-editorial-hero-content">
          <p className="lx-editorial-kicker">YOUR IDEA, MADE REAL WITH AI</p>
          <h1 id="lx-hero-title"><span>BUILD WHAT YOU</span><span>IMAGINE.</span></h1>
          <p className="lx-editorial-lead">Tell Bram what you want to make. Get help shaping the idea, creating a project and reviewing what you build.</p>
          <form onSubmit={startBuilding} className="mx-auto mt-7 w-full max-w-2xl rounded-2xl border border-white/20 bg-black/55 p-2 text-left shadow-2xl shadow-black/30 backdrop-blur-xl">
            <label htmlFor="lx-home-prompt" className="sr-only">Describe what you want to build</label>
            <textarea id="lx-home-prompt" value={prompt} onChange={event => setPrompt(event.target.value)} rows={3} maxLength={80000} onChange={event => { setPrompt(event.target.value); setHandoffError(""); }} placeholder="Describe the website, app or digital product you want to create…" className="min-h-20 w-full resize-y bg-transparent px-4 py-3 text-sm leading-6 text-white outline-none placeholder:text-white/45" />
            <div className="flex flex-wrap items-center justify-between gap-3 px-2 pb-1">
              <span className="text-[11px] text-white/45">Start with an idea. Add the details that matter.</span>
              <button type="submit" className="inline-flex items-center gap-2 rounded-xl bg-cyan-300 px-5 py-3 text-xs font-bold tracking-wide text-slate-950 transition hover:bg-cyan-200 focus:outline-none focus:ring-2 focus:ring-cyan-100"><Sparkles size={15} /> BUILD WITH BRAM <ArrowRight size={15} /></button>
            </div>
          </form>
          {handoffError && <p role="alert" className="mx-auto mt-3 max-w-2xl text-xs text-amber-200">{handoffError}</p>}
          <div className="lx-editorial-actions">
            <Link href="/app" className="lx-cyan-button">START BUILDING <ArrowRight size={16} /></Link>
            <Link href="#story" className="lx-editorial-outline"><Play size={14} /> EXPLORE THE PLATFORM</Link>
          </div>
          <div className="lx-editorial-proof"><span>NO CREDIT CARD REQUIRED</span><span>FREE TEMPLATES</span><span>FOR BEGINNERS AND BUILDERS</span></div>
        </div>
        <div className="lx-editorial-telemetry" aria-hidden="true"><div className="lx-editorial-telemetry-heading"><span>PROJECT DEPLOYED</span><b>LIVE</b></div><small>Build <span>→</span> Test <span>→</span> Deploy</small></div>
      </section>

      <section id="story" className="lx-editorial-about" aria-labelledby="lx-about-title">
        <div className="lx-editorial-about-copy">
          <p className="lx-editorial-kicker">THE BRAVERTON WORKSPACE</p>
          <h2 id="lx-about-title"><span>FROM IDEA</span><span>TO PRODUCT.</span></h2>
          <p>Braverton gives modern builders a clear place to plan, build, test and improve software. Bram helps structure the work while the platform keeps project context, files, integrations and delivery state connected.</p>
          <Link href="/about" className="lx-cyan-button">MEET BRAVERTON <ArrowRight size={16} /></Link>
        </div>
        <div className="lx-editorial-about-media">
          <ResilientVideo src={ABOUT_VIDEO} className="lx-editorial-about-video" preload="none" />
          <div className="lx-editorial-about-tint" aria-hidden="true" />
        </div>
      </section>
    </>
  );
}
