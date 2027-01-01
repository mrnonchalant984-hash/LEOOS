import { randomUUID } from 'node:crypto';
import { estimateInputTokens, estimateOutputTokens, type SpendUsage } from './spend-controls-core.ts';

function isTestRuntime() { return process.env.NODE_ENV === 'test' || Boolean(process.env.NODE_TEST_CONTEXT) || process.argv.includes('--test'); }

export class PlatformSpendLimitError extends Error {
  statusCode: number;
  code: string;
  constructor(code: string, message: string, statusCode = 503) {
    super(message);
    this.name = 'PlatformSpendLimitError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export async function reservePlatformSpend(input: {
  requestId?: string;
  provider: string;
  model: string;
  feature: string;
  inputTokens: number;
  outputTokens: number;
}) {
  // Pre-revenue policy: budget enforcement is opt-in. Provider calls must not fail
  // merely because the founder has not configured a spend-control row yet.
  if (isTestRuntime()) return { id: 'test-reservation', estimatedUsd: 0, warning: false };
  if (process.env.BRAVERTON_SPEND_CONTROLS_ENFORCED !== 'true') {
    return { id: 'spend-controls-disabled', estimatedUsd: 0, warning: false };
  }
  const { adminSupabase } = await import('@/lib/auth');
  const db = adminSupabase();
  const requestId = input.requestId || randomUUID();
  const { data, error } = await db.rpc('reserve_platform_spend', {
    p_request_id: requestId,
    p_provider: input.provider,
    p_model: input.model,
    p_feature: input.feature.slice(0, 80),
    p_input_tokens: Math.max(0, Math.trunc(input.inputTokens)),
    p_output_tokens: Math.max(0, Math.trunc(input.outputTokens)),
  });
  if (error || !data || typeof data !== 'object') {
    throw new PlatformSpendLimitError('spend_control_unavailable', 'Braverton AI is temporarily paused because spending controls could not be verified.');
  }
  const result = data as Record<string, unknown>;
  if (result.allowed !== true || typeof result.reservation_id !== 'string') {
    const code = typeof result.code === 'string' ? result.code : 'spend_limit_blocked';
    const message = code === 'model_pricing_missing'
      ? 'Braverton AI is paused until verified pricing is configured for this model.'
      : code === 'monthly_budget_exceeded' || code === 'daily_budget_exceeded' || code === 'per_request_limit'
        ? 'Braverton AI has reached its configured spending limit. The spending event has been recorded in the Founder Command Centre.'
        : 'Braverton AI spending controls are not configured and enabled yet.';
    throw new PlatformSpendLimitError(code, message, code.includes('budget') || code === 'per_request_limit' ? 429 : 503);
  }
  return { id: result.reservation_id, estimatedUsd: Number(result.estimated_usd || 0), warning: result.warning === true };
}

export async function settlePlatformSpend(reservationId: string, usage: SpendUsage | null, providerSuccess = true) {
  if (isTestRuntime() || reservationId === 'spend-controls-disabled') return true;
  try {
    const { adminSupabase } = await import('@/lib/auth');
    const db = adminSupabase();
    const { error } = await db.rpc('settle_platform_spend', {
      p_reservation_id: reservationId,
      p_input_tokens: usage?.inputTokens == null ? null : Math.max(0, Math.trunc(usage.inputTokens)),
      p_output_tokens: usage?.outputTokens == null ? null : Math.max(0, Math.trunc(usage.outputTokens)),
      p_provider_success: providerSuccess,
    });
    if (error) console.error('Braverton platform spend settlement could not be verified:', error.message);
  } catch (error) {
    console.error('Braverton platform spend settlement could not be verified:', error instanceof Error ? error.name : 'unknown');
  }
}

export async function withPlatformSpendControl<T>(input: {
  provider: string;
  model: string;
  feature: string;
  messages: Array<{ content?: string }>;
  maxOutputTokens?: number;
  turns?: number;
  imageCount?: number;
}, execute: (reservationId: string) => Promise<{ usage?: SpendUsage } & T>): Promise<T> {
  const reservation = await reservePlatformSpend({
    provider: input.provider,
    model: input.model,
    feature: input.feature,
    inputTokens: estimateInputTokens(input.messages, input.imageCount) * Math.max(1, Math.min(5, Math.trunc(input.turns || 1))),
    outputTokens: estimateOutputTokens(input.maxOutputTokens, input.turns),
  });
  try {
    const result = await execute(reservation.id);
    await settlePlatformSpend(reservation.id, result.usage || null, true);
    return result;
  } catch (error) {
    await settlePlatformSpend(reservation.id, null, false);
    throw error;
  }
}
