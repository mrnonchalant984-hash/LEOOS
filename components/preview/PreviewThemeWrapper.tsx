"use client";

import type { CSSProperties, ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { getDesignPreset, type DesignPresetId } from "@/lib/design-presets";

export function PreviewThemeWrapper({
  children,
  preset = "dark-obsidian",
  className = "",
}: {
  children: ReactNode;
  preset?: DesignPresetId;
  className?: string;
}) {
  const theme = getDesignPreset(preset);
  const style = {
    backgroundColor: theme.tokens.background,
    color: theme.tokens.foreground,
    fontFamily: `"${theme.tokens.font}", Inter, sans-serif`,
    "--braverton-accent": theme.tokens.accent,
    "--braverton-border": theme.tokens.border,
    "--braverton-muted": theme.tokens.muted,
  } as CSSProperties;

  return (
    <div data-braverton-theme={preset} style={style} className={`relative isolate min-h-screen overflow-hidden antialiased selection:bg-violet-500/30 ${className}`}>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute -top-64 left-1/2 h-[36rem] w-[60rem] -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgba(139,92,246,.14),transparent_65%)] blur-[120px]" />
        <div className="absolute right-[-10rem] top-[35rem] h-[30rem] w-[30rem] rounded-full bg-[radial-gradient(circle,rgba(59,130,246,.08),transparent_70%)] blur-[110px]" />
      </div>
      <div className="relative mx-auto w-full max-w-[1440px]">{children}</div>
    </div>
  );
}

export function PreviewSection({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`px-5 py-20 sm:px-8 sm:py-28 lg:px-12 ${className}`}>{children}</section>;
}

export function BentoGrid({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`grid grid-cols-1 gap-4 md:grid-cols-3 ${className}`}>{children}</div>;
}

export function GlassSurface({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-white/10 bg-white/[0.03] backdrop-blur-md transition-all duration-300 hover:-translate-y-0.5 hover:bg-white/[0.05] ${className}`}>{children}</div>;
}

export function Reveal({ children, delay = 0, className = "" }: { children: ReactNode; delay?: number; className?: string }) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduceMotion ? false : { opacity: 0, y: 24 }}
      whileInView={reduceMotion ? undefined : { opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.65, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}
