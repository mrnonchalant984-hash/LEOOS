import { PostHog } from 'posthog-node';

// Server-side PostHog client, created once per process and used by the MCP server
// (lib/mcp/server.ts). It is null when no project token is configured, so a missing
// PostHog configuration never stops the app from booting or an MCP request from running.
function createPostHogServer(warn = true): PostHog | null {
  const token = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;
  const host = process.env.NEXT_PUBLIC_POSTHOG_HOST;
  if (!token) {
    if (warn && process.env.NODE_ENV !== 'production') {
      console.warn('NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN is configured');
    }
    return null;
  }
  return new PostHog(token, {
    host,
    // Request handlers are short-lived: send each event right away and keep failures cheap.
    flushAt: 1,
    flushInterval: 0,
    requestTimeout: 2000,
    fetchRetryCount: 0,
    enableExceptionAutocapture: true,
  });
}

export const posthogServer = createPostHogServer();

// The MCP instrumentation labels `posthogServer` as an MCP client, so the app's own
// server-side business events go through this separate client.
export const posthogApp = createPostHogServer(false);

/**
 * Flush buffered AI Observability events without making the LLM call wait on PostHog.
 * Inside a Next.js request the flush runs after the response via `after()`; anywhere else
 * it is a background flush. Errors are always swallowed.
 */
export function scheduleAiFlush(): void {
  if (!posthogApp) return;
  const flush = () => posthogApp.flush().catch(() => {});
  import('next/server')
    .then(({ after }) => {
      try { after(flush); } catch { void flush(); }
    })
    .catch(() => { void flush(); });
}

/**
 * Capture a server-side event for an authenticated user. Never throws and never waits long:
 * the flush is bounded by requestTimeout and its errors are swallowed.
 */
export async function captureServerEvent(
  distinctId: string,
  event: string,
  properties?: Record<string, unknown>,
): Promise<void> {
  if (!posthogApp || !distinctId) return;
  try {
    posthogApp.capture({ distinctId, event, properties });
    await posthogApp.flush().catch(() => {});
  } catch {
    // Analytics must never break the request.
  }
}
