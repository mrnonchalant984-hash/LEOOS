'use client';

import { useMemo } from 'react';

const palettes = [
  ['#182B4A','#78AFFF','#F0C7A7','#26364D'],
  ['#302044','#C69BFF','#D9A17F','#37263B'],
  ['#173B37','#6DD8B5','#A96F53','#243A35'],
  ['#3A2830','#FF9B9B','#E8B99B','#46303A'],
  ['#26334A','#91C9E8','#C98D6A','#27364B'],
];

export function AgentFaceAvatar({ seed, name, size = 42, className = '' }: { seed: string; name: string; size?: number; className?: string }) {
  const palette = useMemo(() => {
    let hash = 0;
    for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) | 0;
    return palettes[Math.abs(hash) % palettes.length];
  }, [seed]);
  const [background, accent, skin, hair] = palette;
  const initials = name.trim().split(/\\s+/).map(part => part[0]).join('').slice(0, 2).toUpperCase();
  return <div role="img" aria-label={`${name} avatar`} title={name} className={`relative shrink-0 overflow-hidden rounded-full ring-1 ring-white/15 ${className}`} style={{ width: size, height: size, background }}>
    <svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true">
      <circle cx="32" cy="32" r="32" fill={background}/>
      <path d="M7 64c2-14 11-22 25-22s23 8 25 22" fill={accent} opacity=".55"/>
      <path d="M17 64c1-11 6-17 15-17s14 6 15 17" fill={accent}/>
      <path d="M24 43h16v10H24z" fill={skin}/>
      <ellipse cx="32" cy="29" rx="15" ry="18" fill={skin}/>
      <path d="M17 29c-1-14 5-22 16-22 11 0 17 8 15 22-3-5-7-9-12-11-4 5-11 8-19 9z" fill={hair}/>
      <path d="M21 27c3-2 6-2 9 0M35 27c3-2 6-2 9 0" stroke="#392A2A" strokeWidth="1.6" fill="none" strokeLinecap="round"/>
      <ellipse cx="26" cy="31" rx="1.6" ry="2" fill="#20212A"/><ellipse cx="38" cy="31" rx="1.6" ry="2" fill="#20212A"/>
      <path d="M28 39c2 2 6 2 8 0" stroke="#8D4D4D" strokeWidth="1.5" fill="none" strokeLinecap="round"/>
      <path d="M17 25c2-11 8-16 15-16 9 0 14 5 16 16" stroke={accent} strokeWidth="2" fill="none" opacity=".8"/>
      <circle cx="50" cy="14" r="3" fill={accent}/>
    </svg>
    <span className="sr-only">{initials}</span>
  </div>;
}
