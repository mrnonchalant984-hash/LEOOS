import { NextRequest, NextResponse } from 'next/server';
import { adminSupabase, requireOwner } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });

export async function GET(req: NextRequest) {
  const owner = await requireOwner(req);
  if (!owner) return json({ error: 'Owner access and trusted-device verification are required.' }, 403);
  const db = adminSupabase();
  const since = new Date(Date.now() - 30 * 864e5).toISOString();
  try {
    const [apiLogs, keys, integrations, publications, collaborations, contributions, projects, ventures, events, payments, apiPlanPayments, subscriptions, academyEnrollments, lessonProgress, assessmentAttempts, certificates, aiUsage, errorEvents] = await Promise.all([
      db.from('api_request_logs').select('user_id,created_at,latency_ms,status_code', { count: 'exact' }).gte('created_at', since).limit(10000),
      db.from('api_keys').select('id,last_used_at,expires_at,revoked').eq('revoked', false),
      db.from('user_integrations').select('id,status'),
      db.from('research_publications').select('id,artifact_url,methodology_url', { count: 'exact' }).eq('status', 'published'),
      db.from('research_collaborations').select('id,status', { count: 'exact' }).in('status', ['active', 'completed']),
      db.from('community_contributions').select('id,contributor_id,status,created_at').eq('status', 'accepted').gte('created_at', since),
      db.from('community_projects').select('id', { count: 'exact' }).eq('status', 'published'),
      db.from('venture_relationships').select('id,status,relationship_type').in('status', ['active', 'completed']),
      db.from('business_kpi_events').select('metric,value,occurred_at').gte('occurred_at', since).limit(20000),
      db.from('payments').select('amount,amount_kobo,currency,status,paid_at').eq('status', 'success').gte('paid_at', since).limit(20000),
      db.from('api_plan_payments').select('amount_minor,currency,status,verified_at').eq('status', 'succeeded').gte('verified_at', since).limit(20000),
      db.from('subscriptions').select('id,status,created_at,current_period_end,canceled_at').limit(20000),
      db.from('academy_enrollments').select('user_id,course_slug,enrolled_at').gte('enrolled_at', since).limit(20000),
      db.from('academy_lesson_progress').select('user_id,status,completed_at').eq('status', 'completed').gte('completed_at', since).limit(20000),
      db.from('academy_assessment_attempts').select('score,passed,submitted_at').gte('submitted_at', since).limit(20000),
      db.from('academy_certificates').select('id,issued_at').is('revoked_at', null).gte('issued_at', since).limit(20000),
      db.from('ai_usage').select('user_id,total_tokens,credits_used,feature,model,created_at').gte('created_at', since).limit(20000),
      db.from('error_events').select('severity,created_at').gte('created_at', since).limit(20000),
    ]);
    const failed = [apiLogs, keys, integrations, publications, collaborations, contributions, projects, ventures, events, payments, apiPlanPayments, subscriptions, academyEnrollments, lessonProgress, assessmentAttempts, certificates, aiUsage, errorEvents].find(result => result.error);
    if (failed?.error) return json({ error: 'Ecosystem metrics are unavailable until all required data migrations are applied.', code: 'METRICS_SCHEMA_UNAVAILABLE' }, 503);

    const apiLogRows = apiLogs.data ?? [];
    const activeDevelopers = new Set(apiLogRows.map(row => row.user_id).filter(Boolean)).size;
    const apiErrorCount = apiLogRows.filter(row => Number(row.status_code) >= 400).length;
    const averageApiLatency = apiLogRows.length ? Math.round(apiLogRows.reduce((sum, row) => sum + Number(row.latency_ms || 0), 0) / apiLogRows.length) : null;
    const academyAttempts = assessmentAttempts.data ?? [];
    const aiRows = aiUsage.data ?? [];
    const activeKeys = (keys.data ?? []).filter(row => row.last_used_at && new Date(row.last_used_at) >= new Date(since) && (!row.expires_at || new Date(row.expires_at) > new Date())).length;
    const verifiedIntegrations = (integrations.data ?? []).filter(row => row.status === 'verified').length;
    const revenueByCurrency: Record<string, number> = {};
    for (const payment of payments.data ?? []) {
      const currency = String(payment.currency || 'UNKNOWN').toUpperCase();
      const amount = currency === 'NGN' ? Number(payment.amount_kobo || 0) / 100 : Number(payment.amount || 0);
      revenueByCurrency[currency] = (revenueByCurrency[currency] ?? 0) + amount;
    }
    for (const payment of apiPlanPayments.data ?? []) {
      const currency = String(payment.currency || 'NGN').toUpperCase();
      const amount = Number(payment.amount_minor || 0) / 100;
      revenueByCurrency[currency] = (revenueByCurrency[currency] ?? 0) + amount;
    }
    const subscriptionRows = subscriptions.data ?? [];
    const retainedSubscriptions = subscriptionRows.filter(row => row.status === 'active' && new Date(row.created_at) < new Date(since) && (!row.current_period_end || new Date(row.current_period_end) > new Date())).length;
    const cancellations30d = subscriptionRows.filter(row => row.canceled_at && new Date(row.canceled_at) >= new Date(since)).length;
    let satisfactionTotal = 0;
    let satisfactionCount = 0;
    const businessEvents: Record<string, number> = {};
    for (const event of events.data ?? []) {
      businessEvents[event.metric] = (businessEvents[event.metric] ?? 0) + 1;
      if (event.metric === 'customer_satisfaction') { satisfactionTotal += Number(event.value || 0); satisfactionCount++; }
    }
    const accepted = contributions.data ?? [];
    const ventureRows = ventures.data ?? [];
    const publicationRows = publications.data ?? [];

    return json({
      period: { days: 30, since },
      academy: {
        activeLearners30d: new Set((academyEnrollments.data ?? []).map(row => row.user_id)).size,
        enrollments30d: academyEnrollments.data?.length ?? 0,
        completedLessons30d: lessonProgress.data?.length ?? 0,
        assessmentAttempts30d: academyAttempts.length,
        assessmentPassRate30d: academyAttempts.length ? Number((academyAttempts.filter(row => row.passed).length / academyAttempts.length * 100).toFixed(1)) : null,
        certificatesIssued30d: certificates.data?.length ?? 0,
      },
      ai: {
        requests30d: aiRows.length,
        activeUsers30d: new Set(aiRows.map(row => row.user_id).filter(Boolean)).size,
        tokens30d: aiRows.reduce((sum, row) => sum + Number(row.total_tokens || 0), 0),
        creditsConsumed30d: aiRows.reduce((sum, row) => sum + Number(row.credits_used || 0), 0),
      },
      reliability: {
        apiErrorRate30d: apiLogRows.length ? Number((apiErrorCount / apiLogRows.length * 100).toFixed(2)) : null,
        averageApiLatencyMs30d: averageApiLatency,
        applicationErrors30d: errorEvents.data?.length ?? 0,
      },
      developers: {
        activeDevelopers30d: activeDevelopers,
        activeApiKeys30d: activeKeys,
        verifiedIntegrations,
        apiRequests30d: apiLogs.count ?? apiLogs.data?.length ?? 0,
      },
      research: {
        publishedWorks: publications.count ?? publicationRows.length,
        reproducibleWorks: publicationRows.filter(row => Boolean(row.artifact_url && row.methodology_url)).length,
        collaborationsActiveOrCompleted: collaborations.count ?? 0,
      },
      community: {
        publishedProjects: projects.count ?? 0,
        acceptedContributions30d: accepted.length,
        activeContributors30d: new Set(accepted.map(row => row.contributor_id)).size,
      },
      ventures: {
        supportedOrPartnered: ventureRows.length,
        supportedStartups: ventureRows.filter(row => row.relationship_type === 'startup_support').length,
        successfulPartnerships: ventureRows.filter(row => row.relationship_type === 'partnership' && row.status === 'completed').length,
        active: ventureRows.filter(row => row.status === 'active').length,
        completed: ventureRows.filter(row => row.status === 'completed').length,
      },
      business: {
        revenueByCurrency30d: revenueByCurrency,
        retainedSubscriptions30d: retainedSubscriptions,
        cancellations30d,
        customerSatisfactionAverage30d: satisfactionCount ? Number((satisfactionTotal / satisfactionCount).toFixed(2)) : null,
        customerSatisfactionResponses30d: satisfactionCount,
        supportResolutionEvents30d: businessEvents.support_resolution ?? 0,
      },
      eventCounts30d: businessEvents,
      dataNote: 'Values are computed from recorded platform data. Missing event instrumentation is not treated as zero customer activity; it appears as no recorded responses.',
    });
  } catch {
    return json({ error: 'Ecosystem metrics could not be loaded.', code: 'METRICS_LOAD_FAILED' }, 503);
  }
}
