'use client';

import { useEffect, useRef } from 'react';

declare global {
  interface Window {
    adsbygoogle?: Array<Record<string, unknown>>;
  }
}

type AdSenseUnitProps = {
  slot: string;
  format: 'auto' | 'autorelaxed';
};

/**
 * Renders one responsive AdSense unit. The publisher loader is registered
 * once in app/layout.tsx; this component only queues the individual slot.
 */
export function AdSenseUnit({ slot, format }: AdSenseUnitProps) {
  const adRef = useRef<HTMLModElement>(null);

  useEffect(() => {
    const element = adRef.current;
    if (!element || element.dataset.adsbygoogleStatus) return;

    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch (error) {
      // Ad blockers, unavailable networks, and AdSense no-fill responses
      // must never prevent the page itself from rendering.
      console.warn('AdSense ad unit could not be initialized.', error);
    }
  }, [slot]);

  return (
    <div className="mx-auto my-6 w-full max-w-7xl px-4 sm:px-6 lg:px-8" aria-label="Advertisement">
      <ins
        ref={adRef}
        className="adsbygoogle"
        style={{ display: 'block', minHeight: format === 'autorelaxed' ? 160 : 90 }}
        data-ad-client="ca-pub-8872751811502892"
        data-ad-slot={slot}
        data-ad-format={format}
        data-full-width-responsive={format === 'auto' ? 'true' : undefined}
      />
    </div>
  );
}
