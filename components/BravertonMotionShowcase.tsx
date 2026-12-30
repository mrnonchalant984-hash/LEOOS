"use client";

import { useEffect, useRef, useState } from "react";
import BravertonGoldField from "@/components/BravertonGoldField";
import Link from "next/link";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { ArrowDownRight, ArrowUpRight, Blocks, Braces, Check, Code2, Database, Layers3, Sparkles } from "lucide-react";

const layers = [
  { label: "Product brief", detail: "The idea and the outcome", icon: Sparkles, tone: "violet" },
  { label: "Experience layer", detail: "Pages, components and motion", icon: Blocks, tone: "blue" },
  { label: "Application logic", detail: "Data, actions and connections", icon: Braces, tone: "cyan" },
];

function ScrambleHeading({ text, delay = 0 }: { text: string; delay?: number }) {
  const [value, setValue] = useState(text);
  useEffect(() => {
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789";
    let frame = 0;
    let interval: ReturnType<typeof setInterval> | undefined;
    const timeout = setTimeout(() => {
      interval = setInterval(() => {
        frame += 1;
        const settled = Math.floor((frame / 16) * text.length);
        setValue(Array.from(text).map((character, index) => {
          if (character === " " || index < settled) return character;
          return alphabet[Math.floor(Math.random() * alphabet.length)];
        }).join(""));
        if (frame >= 16) { if (interval) clearInterval(interval); setValue(text); }
      }, 38);
    }, delay);
    return () => { clearTimeout(timeout); if (interval) clearInterval(interval); };
  }, [text, delay]);
  return <span aria-label={text}>{value}</span>;
}

export default function BravertonMotionShowcase() {
  const sceneRef = useRef<HTMLElement>(null);
  const reduced = useReducedMotion() ?? false;
  const { scrollYProgress } = useScroll({ target: sceneRef, offset: ["start end", "end start"] });
  const drift = useTransform(scrollYProgress, [0, 0.5, 1], reduced ? [0, 0, 0] : [34, 0, -34]);
  const rotate = useTransform(scrollYProgress, [0, 0.5, 1], reduced ? [0, 0, 0] : [-3, 0, 3]);
  const progress = useTransform(scrollYProgress, [0.12, 0.78], [0, 1]);
  const previewRotate = useTransform(scrollYProgress, [0.08, 0.62], reduced ? [0, 0] : [48, 0]);
  const previewY = useTransform(scrollYProgress, [0.08, 0.62], reduced ? [0, 0] : [100, 0]);
  const previewOpacity = useTransform(scrollYProgress, [0.08, 0.32], [0.25, 1]);

  return (
    <section ref={sceneRef} className="braverton-motion-showcase relative isolate overflow-hidden border-y border-white/10 px-5 py-24 sm:px-8 lg:px-12 lg:py-32">
      <BravertonGoldField />
      <div className="braverton-motion-grid" aria-hidden="true" />
      <div className="braverton-motion-aura braverton-motion-aura-one" aria-hidden="true" />
      <div className="braverton-motion-aura braverton-motion-aura-two" aria-hidden="true" />
      <div className="relative mx-auto grid max-w-[1440px] gap-14 lg:grid-cols-[.82fr_1.18fr] lg:items-center">
        <motion.div style={{ y: drift }} className="relative z-10">
          <p className="braverton-motion-eyebrow"><span /> A workspace that takes shape as you think</p>
          <h2 className="mt-6 max-w-xl text-4xl font-semibold leading-[1.04] tracking-[-.055em] text-white sm:text-5xl lg:text-6xl">
            <ScrambleHeading text="Ideas don’t just appear." /> <span className="braverton-motion-gradient-text"><ScrambleHeading text="They assemble." delay={180} /></span>
          </h2>
          <p className="mt-6 max-w-lg text-sm leading-7 text-slate-300 sm:text-base">
            Bram connects the brief, interface, application logic and review into one continuous workspace. Each layer has a purpose, and every action stays connected to the project.
          </p>
          <div className="braverton-gold-second mt-8 max-w-lg">
            <p className="text-[9px] font-bold uppercase tracking-[.2em] text-amber-300">Proof, not progress theatre</p>
            <h3 className="mt-3 text-2xl font-medium leading-tight tracking-[-.045em] text-white"><ScrambleHeading text="Every step stays accountable." delay={260} /></h3>
            <p className="mt-3 text-sm leading-7 text-slate-400">Keep project files, previews, browser checks and publishing decisions connected to the work they describe.</p>
          </div>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link href="/app" className="braverton-motion-primary"><span className="braverton-gold-plus">+</span> Build with Bram <ArrowUpRight size={15} /></Link>
            <Link href="/pricing" className="braverton-gold-secondary">Explore plans</Link>
          </div>
          <div className="mt-12 grid max-w-lg grid-cols-3 gap-3">
            <div><strong className="block text-lg text-white">01</strong><span className="text-[10px] text-slate-500">Shape</span></div>
            <div><strong className="block text-lg text-white">02</strong><span className="text-[10px] text-slate-500">Assemble</span></div>
            <div><strong className="block text-lg text-white">03</strong><span className="text-[10px] text-slate-500">Review</span></div>
          </div>
        </motion.div>

        <motion.div style={{ y: drift, rotate }} className="relative mx-auto w-full max-w-[720px]">
          <div className="braverton-motion-stage">
            <div className="braverton-motion-stage-top">
              <div className="flex items-center gap-2"><span className="braverton-motion-status-dot" /><span>BRAM / PROJECT CANVAS</span></div>
              <span className="braverton-motion-stage-caption">LIVE CONCEPT</span>
            </div>
            <div className="braverton-motion-stage-body">
              <div className="braverton-motion-assembly-rail" aria-hidden="true"><motion.span style={{ scaleY: progress }} /></div>
              <div className="braverton-motion-layer-list">
                {layers.map((layer, index) => {
                  const Icon = layer.icon;
                  return (
                    <motion.article
                      key={layer.label}
                      initial={reduced ? false : { opacity: 0, x: 42, y: 18 }}
                      whileInView={{ opacity: 1, x: 0, y: 0 }}
                      viewport={{ once: true, amount: 0.35 }}
                      transition={{ duration: reduced ? 0 : 0.65, delay: reduced ? 0 : index * 0.13, ease: [0.22, 1, 0.36, 1] }}
                      className={"braverton-motion-layer layer-" + layer.tone}
                    >
                      <span className="braverton-motion-layer-icon"><Icon size={17} /></span>
                      <span className="min-w-0 flex-1"><strong>{layer.label}</strong><small>{layer.detail}</small></span>
                      <span className="braverton-motion-layer-check"><Check size={13} /></span>
                    </motion.article>
                  );
                })}
              </div>
              <motion.div
                style={{ y: previewY, rotateX: previewRotate, opacity: previewOpacity }}
                className="braverton-motion-preview-card"
                aria-label="Braverton product preview concept"
              >
                <div className="braverton-motion-preview-head"><span><span className="braverton-motion-preview-dot" /> braverton / preview</span><span>PRODUCT PREVIEW</span></div>
                <div className="braverton-motion-preview-content braverton-gold-dashboard">
                  <div className="braverton-gold-dashboard-rail"><b>B</b><i/><i/><i/><i/><i/></div>
                  <div className="braverton-gold-dashboard-main">
                    <div className="braverton-gold-dashboard-top"><span>Workspace overview</span><small>BRAVERTON</small></div>
                    <div className="braverton-gold-dashboard-stats"><i/><i/><i/><i/></div>
                    <div className="braverton-gold-dashboard-lower"><div className="braverton-gold-dashboard-chart"><b>Project activity</b><span/><span/><span/><span/><span/><span/><span/></div><div className="braverton-gold-dashboard-updates"><b>Recent updates</b><i/><i/><i/></div></div>
                    <div className="braverton-gold-dashboard-cards"><i/><i/><i/><i/></div>
                  </div>
                </div>
              </motion.div>
              <div className="braverton-motion-stage-footer"><span><Database size={13} /> Connected project context</span><span><Code2 size={13} /> Real source files</span><span><Check size={13} /> Review before publish</span></div>
            </div>
          </div>
          <div className="braverton-motion-float-label float-label-one"><span className="label-pulse" /> Components connected</div>
          <div className="braverton-motion-float-label float-label-two"><ArrowDownRight size={13} /> Scroll to assemble</div>
        </motion.div>
      </div>
      <motion.div initial={reduced?false:{opacity:0,y:34}} whileInView={{opacity:1,y:0}} viewport={{once:true,amount:.4}} transition={{duration:reduced?0:.75,ease:[.22,1,.36,1]}} className="braverton-gold-final"><p className="text-[9px] font-bold uppercase tracking-[.22em] text-amber-300">Braverton</p><h3><ScrambleHeading text="Build what you imagine." delay={160} /></h3><p>One connected workspace for shaping, building, reviewing and improving your digital products.</p><Link href="/app" className="braverton-gold-secondary">Start with Bram <ArrowUpRight size={14}/></Link></motion.div>
    </section>
  );
}
