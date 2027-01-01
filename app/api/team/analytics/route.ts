import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, getProfile } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type UsageRow = {
  feature: string | null;
  prompt_tokens: number | null;
  completion_tokens: number | null;
  total_tokens: number | null;
  credits_used: number | null;
  created_at: string;
};

export async function GET(req: NextRequest) {
  const ctx = await getProfile(req);
  if (!ctx) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 });
  const db = adminSupabase();
  const { data: membership, error: membershipError } = await db
    .from('braverton_team_members')
    .select('team_id')
    .eq('user_id', ctx.user.id)
    .limit(1)
    .maybeSingle();
  if (membershipError) return NextResponse.json({ error: 'Team access could not be verified.' }, { status: 503 });
  if (!membership) return NextResponse.json({ error: 'Active Braverton team membership is required.' }, { status: 403 });

  // This endpoint intentionally returns aggregate product telemetry only.
  // It never returns customer identifiers, emails, prompts, conversations or raw usage rows.
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const rows: UsageRow[] = [];
  const pageSize = 1000;
  const maxRows = 20000;
  for (let offset = 0; offset < maxRows; offset += pageSize) {
    const result = await db.from('ai_usage')
      .select('feature,prompt_tokens,completion_tokens,total_tokens,credits_used,created_at')
      .gte('created_at', since)
      .order('created_at', { ascending: false })
      .range(offset, offset + pageSize - 1);
    if (result.error) return NextResponse.json({ error: 'Aggregate product analytics are temporarily unavailable.' }, { status: 503 });
    const batch = (result.data || []) as UsageRow[];
    rows.push(...batch);
    if (batch.length < pageSize) break;
  }

  const byFeature = new Map<string, { requests: number; tokens: number; credits: number }>();
  const byDay = new Map<string, { requests: number; tokens: number }>();
  let inputTokens = 0;
  let outputTokens = 0;
  let totalTokens = 0;
  let credits = 0;
  for (const row of rows) {
    const prompt = Number(row.prompt_tokens || 0);
    const completion = Number(row.completion_tokens || 0);
    const tokens = Number(row.total_tokens || 0);
    const usedCredits = Number(row.credits_used || 0);
    inputTokens += prompt;
    outputTokens += completion;
    totalTokens += tokens;
    credits += usedCredits;
    const feature = row.feature || 'unknown';
    const current = byFeature.get(feature) || { requests: 0, tokens: 0, credits: 0 };
    current.requests += 1;
    current.tokens += tokens;
    current.credits += usedCredits;
    byFeature.set(feature, current);
    const day = new Date(row.created_at).toISOString().slice(0, 10);
    const daily = byDay.get(day) || { requests: 0, tokens: 0 };
    daily.requests += 1;
    daily.tokens += tokens;
    byDay.set(day, daily);
  }
  return NextResponse.json({
    period: 'last_30_days',
    aggregateOnly: true,
    requests: rows.length,
    inputTokens,
    outputTokens,
    totalTokens,
    credits,
    byFeature: [...byFeature.entries()].map(([feature, values]) => ({ feature, ...values })).sort((a, b) => b.tokens - a.tokens),
    daily: [...byDay.entries()].map(([date, values]) => ({ date, ...values })).sort((a, b) => a.date.localeCompare(b.date)),
    truncated: rows.length === maxRows,
    asOf: new Date().toISOString(),
  }, { headers: { 'Cache-Control': 'private, no-store' } });
}
