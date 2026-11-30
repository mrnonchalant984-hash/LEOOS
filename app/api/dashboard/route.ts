import { NextRequest, NextResponse } from 'next/server';
import { getProfile, adminSupabase, isPlatformOwner } from '@/lib/auth';
import { getPlanDisplayName } from '@/lib/pricing';
import { getEffectiveUserPlan } from '@/lib/plan-access';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const ctx = await getProfile(req);
  if (!ctx) return NextResponse.json({ error: 'Login required' }, { status: 401 });
  const db = adminSupabase();
  const userId = ctx.user.id;
  const isOwner = isPlatformOwner(ctx.profile);
  const entitlement = await getEffectiveUserPlan(userId, isOwner);
  const monthStart = new Date(); monthStart.setUTCDate(1); monthStart.setUTCHours(0, 0, 0, 0);
  const dayStart = new Date(); dayStart.setUTCHours(0, 0, 0, 0);
  const chatBucketPrefix = entitlement.key === 'free' ? 'braverton-free-chat' : `braverton-${entitlement.key}-chat`;
  const [subscriptionResult, creditResult, chatsResult, chatsCountResult, memoriesResult, projectsResult, projectsCountResult, websitesResult, websitesCountResult, notificationsResult, notificationsCountResult, usageResult, monthlyMessagesResult, dailyMessagesResult, monthlyBuildsResult, rateLimitsResult, organizationMembershipsResult, ownedOrganizationsResult] = await Promise.all([
    db.from('subscriptions').select('plan,billing_period,status,ends_at,current_period_end,created_at').eq('user_id', userId).eq('status', 'active').order('created_at', { ascending: false }).limit(1).maybeSingle(),
    db.from('credits').select('credits_remaining,credits_used,feature').eq('user_id', userId),
    db.from('chats_v2').select('id,title,updated_at').eq('user_id', userId).order('updated_at', { ascending: false }).limit(5),
    db.from('chats_v2').select('id', { count: 'exact', head: true }).eq('user_id', userId),
    db.from('leo_memories').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('active', true),
    db.from('projects').select('id,project_name,type,status,progress,created_at,organization_id,user_id').eq('user_id', userId).is('organization_id', null).order('created_at', { ascending: false }).limit(5),
    db.from('projects').select('id', { count: 'exact', head: true }).eq('user_id', userId).is('organization_id', null),
    db.from('website_projects').select('id,business_name,website_type,status,live_url,updated_at,requirements').eq('owner_user_id', userId).order('updated_at', { ascending: false }).limit(5),
    db.from('website_projects').select('id', { count: 'exact', head: true }).eq('owner_user_id', userId),
    db.from('notifications').select('id,title,body,created_at,read').eq('user_id', userId).order('created_at', { ascending: false }).limit(5),
    db.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('read', false),
    db.from('ai_usage').select('feature,model,total_tokens,credits_used,created_at,metadata').eq('user_id', userId).order('created_at', { ascending: false }).limit(90),
    db.from('ai_usage').select('id', { count: 'exact', head: true }).eq('user_id', userId).in('feature', ['chat','deep_reasoning','chat_tools','website_build']).gte('created_at', monthStart.toISOString()),
    db.from('ai_usage').select('id', { count: 'exact', head: true }).eq('user_id', userId).in('feature', ['chat','deep_reasoning','chat_tools','website_build']).gte('created_at', dayStart.toISOString()),
    db.from('project_builds').select('id', { count: 'exact', head: true }).eq('owner_user_id', userId).eq('status', 'live').gte('created_at', monthStart.toISOString()),
    db.from('user_rate_limits').select('bucket,request_count,window_started_at').eq('user_id', userId).in('bucket', [`${chatBucketPrefix}-monthly`, `${chatBucketPrefix}-daily`]),
    db.from('organization_members').select('organization_id').eq('user_id', userId),
    db.from('organizations').select('id,owner_user_id').eq('owner_user_id', userId),
  ]);
  const firstError = [subscriptionResult, creditResult, chatsResult, chatsCountResult, memoriesResult, projectsResult, projectsCountResult, websitesResult, websitesCountResult, notificationsResult, notificationsCountResult, usageResult, monthlyMessagesResult, dailyMessagesResult, monthlyBuildsResult, rateLimitsResult, organizationMembershipsResult, ownedOrganizationsResult].find(r => r.error);
  if (firstError?.error) return NextResponse.json({ error: 'Dashboard data could not be loaded.' }, { status: 500 });
  let sharedProjects: any[] = [];
  let sharedProjectCount = 0;
  if (entitlement.key === 'team') {
    const organizationIds = [...new Set([
      ...(organizationMembershipsResult.data || []).map(row => row.organization_id),
      ...(ownedOrganizationsResult.data || []).map(row => row.id),
    ])];
    if (organizationIds.length) {
      const { data: organizations, error: organizationsError } = await db.from('organizations')
        .select('id,owner_user_id').in('id', organizationIds);
      if (organizationsError) return NextResponse.json({ error: 'Team project access could not be checked.' }, { status: 503 });
      const ownerIds = [...new Set((organizations || []).map(row => row.owner_user_id).filter((id): id is string => typeof id === 'string'))];
      const ownerPlans = await Promise.all(ownerIds.map(async id => ({ id, plan: await getEffectiveUserPlan(id, false, false) })));
      const activeTeamOwners = new Set(ownerPlans.filter(row => row.plan.key === 'team').map(row => row.id));
      const activeTeamOrganizationIds = (organizations || []).filter(row => activeTeamOwners.has(row.owner_user_id)).map(row => row.id);
      if (activeTeamOrganizationIds.length) {
        const [sharedList, sharedCount] = await Promise.all([
          db.from('projects').select('id,project_name,type,status,progress,created_at,organization_id,user_id')
            .in('organization_id', activeTeamOrganizationIds).order('created_at', { ascending: false }).limit(30),
          db.from('projects').select('id', { count: 'exact', head: true }).in('organization_id', activeTeamOrganizationIds),
        ]);
        if (sharedList.error || sharedCount.error) return NextResponse.json({ error: 'Shared team projects could not be loaded.' }, { status: 503 });
        sharedProjects = sharedList.data || [];
        sharedProjectCount = sharedCount.count || 0;
      }
    }
  }
  const dashboardProjects = [...new Map([...(projectsResult.data || []), ...sharedProjects].map(project => [project.id, project])).values()]
    .sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at)).slice(0, 5);
  const dashboardProjectCount = (projectsCountResult.count || 0) + sharedProjectCount;

  const displayName = [ctx.profile?.full_name, ctx.user.user_metadata?.full_name, ctx.user.user_metadata?.name, ctx.user.email?.split('@')[0], 'there']
    .map(v => typeof v === 'string' ? v.trim() : '').find(v => Boolean(v) && !/^user$/i.test(v)) || 'there';
  const accountSubscription = subscriptionResult.data;
  const subscription = entitlement.subscription || accountSubscription;
  const endsAt = subscription?.ends_at || subscription?.current_period_end || null;
  const hasPaidAccess = entitlement.key !== 'free';
  const credits = hasPaidAccess ? (creditResult.data || []).reduce((sum, row) => sum + Number(row.credits_remaining || 0), 0) : 0;
  const now = Date.now();
  const rateBuckets = rateLimitsResult.data || [];
  const monthlyBucket = rateBuckets.find(row => row.bucket === `${chatBucketPrefix}-monthly`);
  const dailyBucket = rateBuckets.find(row => row.bucket === `${chatBucketPrefix}-daily`);
  const monthlyRequestCount = monthlyBucket && now - new Date(monthlyBucket.window_started_at).getTime() < 30 * 24 * 60 * 60 * 1000 ? Number(monthlyBucket.request_count || 0) : 0;
  const dailyRequestCount = dailyBucket && now - new Date(dailyBucket.window_started_at).getTime() < 24 * 60 * 60 * 1000 ? Number(dailyBucket.request_count || 0) : 0;
  const usage = usageResult.data || [];
  const usageByDay = new Map<string, number>();
  for (const row of usage) {
    const day = new Date(row.created_at).toISOString().slice(0, 10);
    usageByDay.set(day, (usageByDay.get(day) || 0) + Number(row.total_tokens || 0));
  }
  const usageTrend = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (6 - i));
    const key = d.toISOString().slice(0, 10);
    return { date: key, tokens: usageByDay.get(key) || 0 };
  });

  const activity = [
    ...(usage.slice(0, 12).map(row => ({ id: `ai-${row.created_at}-${row.feature}`, kind: 'ai', title: row.feature === 'chat' ? 'Used Leo' : `Used ${row.feature.replaceAll('_', ' ')}`, created_at: row.created_at }))),
    ...((projectsResult.data || []).map(p => ({ id: `project-${p.id}`, kind: 'project', title: `${p.status === 'deployed' ? 'Deployed' : 'Updated'} project: ${p.project_name}`, created_at: p.created_at }))),
    ...((websitesResult.data || []).map(w => ({ id: `website-${w.id}`, kind: 'website', title: `${w.status === 'deployed' ? 'Deployed' : 'Updated'} website: ${w.business_name || w.website_type}`, created_at: w.updated_at }))),
    ...((notificationsResult.data || []).map(n => ({ id: `notification-${n.id}`, kind: 'account', title: n.title, created_at: n.created_at }))),
  ].sort((a,b) => +new Date(b.created_at) - +new Date(a.created_at)).slice(0, 8);

  return NextResponse.json({
    user: { name: displayName, email: ctx.user.email },
    owner: isOwner,
    plan: isOwner ? 'OWNER' : hasPaidAccess ? getPlanDisplayName(entitlement.key) : 'FREE',
    status: isOwner ? 'owner' : hasPaidAccess ? 'active' : accountSubscription ? 'expired' : 'free',
    billingPeriod: subscription?.billing_period || null,
    endsAt,
    credits: isOwner ? 'Unlimited' : credits,
    counts: { conversations: chatsCountResult.count || 0, memories: memoriesResult.count || 0, projects: dashboardProjectCount, websites: websitesCountResult.count || 0, unreadNotifications: notificationsCountResult.count || 0 },
    conversations: chatsResult.data || [], projects: dashboardProjects, websites: websitesResult.data || [],
    notifications: notificationsResult.data || [], activity, usageTrend,
    usageLimits: {
      messages: { used: entitlement.key === 'free' ? Math.min(entitlement.limits.monthlyMessages, monthlyRequestCount) : (monthlyMessagesResult.count || 0), limit: entitlement.limits.monthlyMessages },
      dailyMessages: { used: entitlement.key === 'free' ? Math.min(entitlement.limits.dailyMessages, dailyRequestCount) : (dailyMessagesResult.count || 0), limit: entitlement.limits.dailyMessages },
      builds: { used: monthlyBuildsResult.count || 0, limit: entitlement.limits.monthlyBuilds },
      projects: { used: dashboardProjectCount, limit: entitlement.limits.maxProjects },
    },
  }, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
}
