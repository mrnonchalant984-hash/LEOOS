"use client";

import type { CSSProperties, ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { getDesignPreset, type DesignPresetId } from "@/lib/design-presets";

type ChildrenProps = { children: ReactNode; className?: string };

export function PreviewThemeWrapper({
  children,
  preset = "dark-obsidian",
  className = "",
}: ChildrenProps & { preset?: DesignPresetId }) {
  const theme = getDesignPreset(preset);
  const light = preset === "editorial-light";
  const style = {
    backgroundColor: theme.tokens.background,
    color: theme.tokens.foreground,
    fontFamily: `"${theme.tokens.font}", Inter, "Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif`,
    "--braverton-accent": theme.tokens.accent,
    "--braverton-border": theme.tokens.border,
    "--braverton-muted": theme.tokens.muted,
    "--braverton-surface": theme.tokens.surface,
    "--braverton-glass-bg": light ? "rgba(255,255,255,.82)" : "rgba(255,255,255,.03)",
    "--braverton-glass-border": light ? "rgba(24,24,27,.10)" : "rgba(255,255,255,.10)",
  } as CSSProperties;

  return (
    <div
      data-braverton-theme={preset}
      style={style}
      className={`relative isolate min-h-screen overflow-hidden antialiased selection:bg-violet-500/30 ${className}`}
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div
          className="absolute -top-64 left-1/2 h-[36rem] w-[60rem] -translate-x-1/2 rounded-full blur-[120px]"
          style={{
            background: light
              ? "radial-gradient(circle, rgba(37,99,235,.10), transparent 65%)"
              : "radial-gradient(circle, rgba(139,92,246,.15), transparent 65%)",
          }}
        />
        <div
          className="absolute right-[-10rem] top-[35rem] h-[30rem] w-[30rem] rounded-full blur-[110px]"
          style={{
            background: light
              ? "radial-gradient(circle, rgba(14,165,233,.06), transparent 70%)"
              : "radial-gradient(circle, rgba(59,130,246,.08), transparent 70%)",
          }}
        />
      </div>
      <div className="relative mx-auto w-full max-w-[1440px]">{children}</div>
    </div>
  );
}

export function PreviewSection({ children, className = "" }: ChildrenProps) {
  return <section className={`px-5 py-20 sm:px-8 sm:py-28 lg:px-12 ${className}`}>{children}</section>;
}

export function BentoGrid({ children, className = "" }: ChildrenProps) {
  return <div className={`grid grid-cols-1 gap-4 md:grid-cols-3 ${className}`}>{children}</div>;
}

export function GlassSurface({ children, className = "" }: ChildrenProps) {
  return (
    <div
      className={`rounded-2xl border backdrop-blur-md transition-all duration-300 hover:-translate-y-0.5 ${className}`}
      style={{
        borderColor: "var(--braverton-glass-border)",
        backgroundColor: "var(--braverton-glass-bg)",
      }}
    >
      {children}
    </div>
  );
}

export function Reveal({
  children,
  delay = 0,
  className = "",
}: ChildrenProps & { delay?: number }) {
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

export function RevealGroup({
  children,
  className = "",
  stagger = 0.08,
}: ChildrenProps & { stagger?: number }) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduceMotion ? false : "hidden"}
      whileInView={reduceMotion ? undefined : "visible"}
      viewport={{ once: true, amount: 0.12 }}
      variants={{
        hidden: {},
        visible: { transition: { staggerChildren: stagger } },
      }}
    >
      {children}
    </motion.div>
  );
}

export function MonoText({ children, className = "" }: ChildrenProps) {
  return (
    <span className={`font-mono [font-family:var(--braverton-mono,JetBrains_Mono,monospace)] ${className}`}>
      {children}
    </span>
  );
}
