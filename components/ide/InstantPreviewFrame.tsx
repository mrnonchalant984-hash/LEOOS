'use client';

import { useEffect, useRef } from 'react';

export function InstantPreviewFrame({ document, title, onError }: {
  document: string;
  title: string;
  onError?: (message: string) => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow || !event.data || event.data.type !== 'braverton-preview-error') return;
      if (typeof event.data.message === 'string') onError?.(event.data.message.slice(0, 240));
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [onError]);

  return (
    <iframe
      ref={frame}
      title={title}
      srcDoc={document}
      sandbox="allow-scripts"
      referrerPolicy="no-referrer"
      className="h-full min-h-[460px] w-full bg-white"
    />
  );
}
