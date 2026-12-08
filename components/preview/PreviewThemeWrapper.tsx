"use client";

import { createContext, useContext, type CSSProperties, type ReactNode } from "react";
import { motion, useReducedMotion, type Variants } from "framer-motion";
import { getDesignPreset, type DesignPresetId } from "@/lib/design-presets";

const PreviewDesignContext = createContext<DesignPresetId>("dark-obsidian");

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
  const isLight = preset === "editorial-light";
  const style = {
    backgroundColor: theme.tokens.background,
    color: theme.tokens.foreground,
    fontFamily: `"${theme.tokens.font}", Inter, "Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif`,
    "--braverton-accent": theme.tokens.accent,
    "--braverton-border": theme.tokens.border,
    "--braverton-muted": theme.tokens.muted,
    "--braverton-mono": '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace',
  } as CSSProperties;

  return (
    <PreviewDesignContext.Provider value={preset}>
    <div
      data-braverton-theme={preset}
      style={style}
      className={`relative isolate min-h-screen overflow-hidden antialiased selection:bg-violet-500/30 ${className}`}
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div
          className="absolute -top-64 left-1/2 h-[36rem] w-[60rem] -translate-x-1/2 rounded-full blur-[120px]"
          style={{
            background: `radial-gradient(circle, color-mix(in srgb, ${theme.tokens.accent} 18%, transparent), transparent 66%)`,
          }}
        />
        <div
          className="absolute right-[-10rem] top-[35rem] h-[30rem] w-[30rem] rounded-full blur-[110px]"
          style={{
            background: isLight
              ? "radial-gradient(circle, rgba(14,165,233,.07), transparent 70%)"
              : "radial-gradient(circle, rgba(59,130,246,.09), transparent 70%)",
          }}
        />
      </div>
      <div className="relative mx-auto w-full max-w-[1440px]">{children}</div>
    </div>
    </PreviewDesignContext.Provider>
  );
}

export function PreviewSection({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`px-5 py-20 sm:px-8 sm:py-28 lg:px-12 ${className}`}>{children}</section>;
}

export function BentoGrid({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`grid grid-cols-1 gap-4 md:grid-cols-3 ${className}`}>{children}</div>;
}

export function GlassSurface({ children, className = "" }: { children: ReactNode; className?: string }) {
  const preset = useContext(PreviewDesignContext);
  const isLight = preset === "editorial-light";
  return (
    <div
      className={`rounded-2xl border backdrop-blur-md transition-all duration-300 hover:-translate-y-0.5 hover:shadow-xl ${isLight ? "border-zinc-200 bg-white/80 text-zinc-900" : "border-white/10 bg-white/[0.03]"} ${className}`}
      style={{ borderColor: isLight ? "#E4E4E7" : "var(--braverton-border)" }}
    >
      {children}
    </div>
  );
}

export function Reveal({
  children,
  delay = 0,
  className = "",
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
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

const staggerVariants: Variants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.1,
      delayChildren: 0.04,
    },
  },
};

const staggerItemVariants: Variants = {
  hidden: { opacity: 0, y: 18 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] },
  },
};

export function StaggerGroup({
  items,
  className = "",
}: {
  items: ReactNode[];
  className?: string;
}) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.div
      className={className}
      variants={staggerVariants}
      initial={reduceMotion ? false : "hidden"}
      whileInView={reduceMotion ? undefined : "visible"}
      viewport={{ once: true, amount: 0.12 }}
    >
      {items.map((item, index) => (
        <motion.div
          key={index}
          variants={staggerItemVariants}
          initial={reduceMotion ? false : undefined}
        >
          {item}
        </motion.div>
      ))}
    </motion.div>
  );
}
