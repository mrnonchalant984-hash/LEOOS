"use client";

import Image from "next/image";
import { useState } from "react";

export type AvatarStackItem = { src: string; alt: string };

// These are AI-generated placeholder avatars; replace them with real, consented user photos later.
function AvatarCircle({ item, index, mobileCount }: { item: AvatarStackItem; index: number; mobileCount: number }) {
  const [failed, setFailed] = useState(false);
  const fallbackTones = [
    "from-cyan-500 to-blue-600",
    "from-violet-500 to-indigo-600",
    "from-fuchsia-500 to-purple-600",
    "from-emerald-500 to-teal-600",
    "from-amber-500 to-orange-600",
  ];
  return (
    <span className={"relative inline-grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-full border-2 border-[#080b18] bg-gradient-to-br " + fallbackTones[index % fallbackTones.length] + " ring-1 ring-white/10 " + (index >= mobileCount ? "hidden sm:inline-grid" : "")}>
      {failed ? <span aria-hidden="true" className="text-[9px] font-bold tracking-[-.08em] text-white">BB</span> : <Image src={item.src} alt={item.alt} width={32} height={32} loading="lazy" onError={() => setFailed(true)} className="h-full w-full object-cover" />}
    </span>
  );
}

export function AvatarStack({ items, mobileCount = 3, desktopCount = 4 }: { items: AvatarStackItem[]; mobileCount?: number; desktopCount?: number }) {
  return (
    <span role="group" className="inline-flex shrink-0 items-center" aria-label={String(Math.min(items.length, desktopCount)) + " builder avatars"}>
      {items.slice(0, desktopCount).map((item, index) => <span key={item.src} className={index === 0 ? "" : "-ml-2.5"}><AvatarCircle item={item} index={index} mobileCount={mobileCount} /></span>)}
      <span aria-hidden="true" className="-ml-2.5 inline-grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 border-[#080b18] bg-[#17223a] text-[11px] font-semibold text-slate-200 ring-1 ring-white/10">+</span>
    </span>
  );
}
