import { SeverityNumber, type AnyValueMap, type Logger } from '@opentelemetry/api-logs';
import { OTLPLogExporter } from '@opentelemetry/exporter-logs-otlp-http';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { BatchLogRecordProcessor, LoggerProvider } from '@opentelemetry/sdk-logs';

// PostHog Logs over OTLP (server only, Node runtime).
//
// This is a dedicated logger: only lines emitted through `postHogLog` below are exported.
// The app's existing loggers and console output are not attached to it. To route more of the
// app's logs to PostHog, call `postHogLog(...)` where the app already logs, or wire another
// logger's output into it.
//
// The provider is built lazily on first use, so booting the app never waits on PostHog, and the
// logger is taken from this provider rather than the global `logs` API.

let provider: LoggerProvider | null | undefined;
let logger: Logger | null = null;

function getLogger(): Logger | null {
  if (provider !== undefined) return logger;
  const token = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;
  const host = process.env.NEXT_PUBLIC_POSTHOG_HOST;
  if (!token || !host) {
    provider = null;
    if (process.env.NODE_ENV !== 'production') {
      const missing = !token ? 'NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN' : 'NEXT_PUBLIC_POSTHOG_HOST';
      console.warn(`${missing} variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once ${missing} is configured`);
    }
    return null;
  }
  try {
    provider = new LoggerProvider({
      resource: resourceFromAttributes({
        'service.name': process.env.POSTHOG_LOGS_SERVICE_NAME || 'braverton-platform',
      }),
      processors: [
        new BatchLogRecordProcessor({
          exporter: new OTLPLogExporter({
            url: `${host.replace(/\/+$/, '')}/i/v1/logs`,
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            timeoutMillis: 3000,
          }),
        }),
      ],
    });
    logger = provider.getLogger('braverton-platform');
    // Flush only at shutdown, with a bounded wait.
    process.once('SIGTERM', () => {
      void Promise.race([
        provider?.shutdown(),
        new Promise((resolve) => setTimeout(resolve, 3000)),
      ]).catch(() => {});
    });
  } catch {
    provider = null;
    logger = null;
  }
  return logger;
}

function scheduleLogFlush(): void {
  const p = provider;
  if (!p) return;
  const flush = () => p.forceFlush().catch(() => {});
  // Route handlers are torn down per invocation, so send after the response without waiting.
  import('next/server')
    .then(({ after }) => {
      try { after(flush); } catch { void flush(); }
    })
    .catch(() => { void flush(); });
}

type Level = 'info' | 'warn' | 'error';
const SEVERITY: Record<Level, SeverityNumber> = {
  info: SeverityNumber.INFO,
  warn: SeverityNumber.WARN,
  error: SeverityNumber.ERROR,
};

/**
 * Emit one structured log line to PostHog Logs. Never throws and never waits on delivery.
 * Pass the authenticated user's id as `posthogDistinctId` to link the line to their person.
 * Do not pass secrets, request bodies or personal data in `attributes`.
 */
export function postHogLog(level: Level, body: string, attributes: Record<string, string | number | boolean | null | undefined> = {}): void {
  try {
    const l = getLogger();
    if (!l) return;
    const clean: AnyValueMap = {};
    for (const [key, value] of Object.entries(attributes)) {
      if (value !== undefined && value !== null) clean[key] = value;
    }
    l.emit({ body, severityNumber: SEVERITY[level], severityText: level.toUpperCase(), attributes: clean });
    scheduleLogFlush();
  } catch {
    // Logging must never break the request.
  }
}
